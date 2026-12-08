import type { PrismaClient } from '@prisma/client';
import type { CookieOptions, Request, RequestHandler } from 'express';
import type { Env } from '../config/env.js';
import { ERROR_CODES, type MembershipRole } from '../contracts/index.js';
import { AppError } from '../lib/errors.js';
import { deriveCsrfToken, hashToken, safeEqual } from '../lib/tokens.js';

/** Cookie used when the request does not come from one of the portals (API clients, tests). */
export const SESSION_COOKIE = 'lms_session';
export const CSRF_HEADER = 'x-csrf-token';

export interface AuthMembership {
  id: string;
  academyId: string;
  role: MembershipRole;
}

/** Who is making the request. Built only from the session row, never from request input. */
export interface AuthContext {
  sessionId: string;
  csrfToken: string;
  user: { id: string; email: string; fullName: string; isSystemAdmin: boolean };
  /** The membership this session is acting under, or null (system administrators, or none active). */
  membership: AuthMembership | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

type CookieEnv = Pick<Env, 'COOKIE_SECURE' | 'COOKIE_DOMAIN'>;

/** HttpOnly so scripts cannot read it; SameSite=Lax so other sites cannot send it on POSTs. */
export function sessionCookieOptions(env: CookieEnv): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

type PortalEnv = Pick<Env, 'PORTAL_URL_ADMIN' | 'PORTAL_URL_STUDENT' | 'PORTAL_URL_GUARDIAN'>;

const trimSlash = (url: string) => url.replace(/\/+$/, '');

/**
 * Each portal keeps its own session cookie, so one browser can be signed in to the
 * administration, student and guardian portals at the same time with different accounts.
 * The portal is recognised from the Origin header compared with the configured portal
 * addresses. Choosing a cookie grants nothing: the token inside is verified as before.
 */
/**
 * The portal origin a request came from. Scripted requests carry Origin; embedded files
 * (an image, a video, a link to a PDF) carry only Referer, whose origin is used instead.
 */
function requestOrigin(req: Request): string | undefined {
  if (req.headers.origin !== undefined) return req.headers.origin;
  const referer = req.headers.referer;
  if (referer === undefined) return undefined;
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}

export function sessionCookieName(req: Request, env: PortalEnv): string {
  const origin = requestOrigin(req);
  if (origin !== undefined) {
    if (origin === trimSlash(env.PORTAL_URL_ADMIN)) return `${SESSION_COOKIE}_admin`;
    if (origin === trimSlash(env.PORTAL_URL_STUDENT)) return `${SESSION_COOKIE}_student`;
    if (origin === trimSlash(env.PORTAL_URL_GUARDIAN)) return `${SESSION_COOKIE}_guardian`;
  }
  return SESSION_COOKIE;
}

/** The session cookie of one portal. */
export function portalCookieName(portal: 'admin' | 'student' | 'guardian'): string {
  return `${SESSION_COOKIE}_${portal}`;
}

/** Whether the request was made by the public welcome website (its login page). */
export function isFromWelcomeSite(req: Request, env: Pick<Env, 'PORTAL_URL_WELCOME'>): boolean {
  return req.headers.origin !== undefined && req.headers.origin === trimSlash(env.PORTAL_URL_WELCOME);
}

const ALL_SESSION_COOKIES = [
  SESSION_COOKIE,
  `${SESSION_COOKIE}_admin`,
  `${SESSION_COOKIE}_student`,
  `${SESSION_COOKIE}_guardian`,
];

/** The session token the request presents, with the cookie it came from. */
export function readSessionCookie(req: Request, env: PortalEnv): { name: string; token: string } | null {
  const cookies = (req.cookies as Record<string, unknown> | undefined) ?? {};
  // A request from a portal reads only that portal's cookie. A request that names no origin
  // at all (not a browser calling from a portal) may present any one of them.
  const names = requestOrigin(req) !== undefined ? [sessionCookieName(req, env)] : ALL_SESSION_COOKIES;
  for (const name of names) {
    const token = cookies[name];
    if (typeof token === 'string' && token.length > 0) return { name, token };
  }
  return null;
}

interface AuthenticateDeps {
  prisma: PrismaClient;
  env: Pick<Env, 'SESSION_IDLE_MINUTES'> & CookieEnv & PortalEnv;
}

const TOUCH_INTERVAL_MS = 60_000;

/**
 * Resolves the session cookie to req.auth. A missing, expired or idle session simply leaves the
 * request unauthenticated; routes decide whether that is allowed.
 */
export function authenticate({ prisma, env }: AuthenticateDeps): RequestHandler {
  const idleMs = env.SESSION_IDLE_MINUTES * 60_000;

  return async (req, res, next) => {
    const presented = readSessionCookie(req, env);
    if (!presented) {
      next();
      return;
    }
    const { token } = presented;

    const session = await prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true, activeMembership: { include: { academy: true } } },
    });

    const now = Date.now();
    const usable =
      session !== null &&
      session.user.status === 'ACTIVE' &&
      session.expiresAt.getTime() > now &&
      session.lastSeenAt.getTime() + idleMs > now;

    if (!usable) {
      if (session) await prisma.session.deleteMany({ where: { id: session.id } });
      res.clearCookie(presented.name, sessionCookieOptions(env));
      next();
      return;
    }

    if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await prisma.session.updateMany({
        where: { id: session.id },
        data: { lastSeenAt: new Date(now) },
      });
    }

    // A suspended membership or academy stops granting access immediately.
    const active = session.activeMembership;
    const membership =
      active && active.status === 'ACTIVE' && active.academy.status === 'ACTIVE'
        ? { id: active.id, academyId: active.academyId, role: active.role }
        : null;

    req.auth = {
      sessionId: session.id,
      csrfToken: deriveCsrfToken(token),
      user: {
        id: session.user.id,
        email: session.user.email,
        fullName: session.user.fullName,
        isSystemAdmin: session.user.isSystemAdmin,
      },
      membership,
    };
    next();
  };
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Guards every state-changing request:
 *  - a browser-supplied Origin must be one of the portal origins;
 *  - a request that carries a session must also carry that session's CSRF token.
 */
export function csrfProtection(env: Pick<Env, 'CORS_ORIGINS'>): RequestHandler {
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }

    const origin = req.headers.origin;
    if (origin !== undefined && !env.CORS_ORIGINS.includes(origin)) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Requests from this origin are not allowed');
    }

    if (req.auth) {
      const supplied = req.headers[CSRF_HEADER];
      if (typeof supplied !== 'string' || !safeEqual(supplied, req.auth.csrfToken)) {
        throw new AppError(403, ERROR_CODES.FORBIDDEN, 'CSRF token is missing or invalid');
      }
    }
    next();
  };
}

/** The signed-in user, or 401. */
export function requireAuth(req: Request): AuthContext {
  if (!req.auth) {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Sign in to continue');
  }
  return req.auth;
}

/**
 * The signed-in user acting under one of the allowed roles in their active academy, or 401/403.
 * The returned membership's academyId is the only academy the request may touch.
 */
export function requireRole(
  req: Request,
  ...roles: MembershipRole[]
): AuthContext & { membership: AuthMembership } {
  const auth = requireAuth(req);
  if (!auth.membership || !roles.includes(auth.membership.role)) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'You do not have permission to do this');
  }
  return { ...auth, membership: auth.membership };
}

export function requireSystemAdmin(req: Request): AuthContext {
  const auth = requireAuth(req);
  if (!auth.user.isSystemAdmin) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'You do not have permission to do this');
  }
  return auth;
}

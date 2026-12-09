import type { PrismaClient } from '@prisma/client';
import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Env } from '../../config/env.js';
import {
  ERROR_CODES,
  PORTAL_FOR_ROLE,
  changePasswordRequestSchema,
  forgotPasswordRequestSchema,
  loginRequestSchema,
  resetPasswordRequestSchema,
  switchMembershipRequestSchema,
  type Portal,
  type SessionInfo,
  type SessionMembership,
} from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import type { Logger } from '../../lib/logger.js';
import type { Mailer } from '../../lib/mailer.js';
import { hashPassword, verifyAgainstDummy, verifyPassword } from '../../lib/password.js';
import { deriveCsrfToken, generateToken, hashToken } from '../../lib/tokens.js';
import {
  isFromWelcomeSite,
  portalCookieName,
  readSessionCookie,
  requireAuth,
  sessionCookieName,
  sessionCookieOptions,
} from '../../middleware/auth.js';

export interface AuthDeps {
  prisma: PrismaClient;
  env: Env;
  logger: Logger;
  mailer: Mailer;
}

const RESET_TOKEN_MINUTES = 30;
const WINDOW_MS = 15 * 60_000;

const tooManyAttempts = () =>
  new AppError(429, ERROR_CODES.RATE_LIMITED, 'Too many attempts. Try again in a few minutes.');

/** The user's usable memberships: active, in an active academy. Scoped by user, not by tenant. */
async function usableMemberships(prisma: PrismaClient, userId: string): Promise<SessionMembership[]> {
  const rows = await prisma.academyMembership.findMany({
    where: { userId, status: 'ACTIVE', academy: { status: 'ACTIVE' } },
    include: { academy: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return rows.map((row) => ({
    id: row.id,
    academyId: row.academyId,
    academyName: row.academy.name,
    role: row.role,
  }));
}

export function authRouter({ prisma, env, logger, mailer }: AuthDeps): Router {
  const router = Router();
  const absoluteMs = env.SESSION_ABSOLUTE_HOURS * 3_600_000;

  const limiterBase = {
    windowMs: WINDOW_MS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: () => {
      throw tooManyAttempts();
    },
  } as const;

  // Per address: slows one client trying many accounts.
  const loginByAddress = rateLimit({ ...limiterBase, limit: env.LOGIN_RATE_LIMIT_MAX * 5 });
  // Per account: slows many clients trying one account. Successful sign-ins do not count.
  const loginByAccount = rateLimit({
    ...limiterBase,
    limit: env.LOGIN_RATE_LIMIT_MAX,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => {
      const email: unknown = (req.body as { email?: unknown } | undefined)?.email;
      return `account:${typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : ''}`;
    },
  });
  const passwordResetByAddress = rateLimit({ ...limiterBase, limit: env.LOGIN_RATE_LIMIT_MAX });

  async function startSession(
    req: Request,
    res: Response,
    userId: string,
    activeMembershipId: string | null,
    cookieName: string = sessionCookieName(req, env),
  ): Promise<string> {
    const token = generateToken();
    await prisma.session.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        activeMembershipId,
        expiresAt: new Date(Date.now() + absoluteMs),
        ip: req.ip ?? null,
        userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
      },
    });
    res.cookie(cookieName, token, { ...sessionCookieOptions(env), maxAge: absoluteMs });
    return token;
  }

  router.post('/auth/login', loginByAddress, loginByAccount, async (req, res) => {
    const input = loginRequestSchema.parse(req.body);
    const invalid = () =>
      new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Email or password is incorrect');

    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user) {
      await verifyAgainstDummy(input.password);
      throw invalid();
    }
    const passwordOk = await verifyPassword(user.passwordHash, input.password);
    // A disabled account gets the same answer as a wrong password.
    if (!passwordOk || user.status !== 'ACTIVE') {
      await recordAudit(prisma, {
        academyId: null,
        actorUserId: user.id,
        action: 'auth.login_failed',
        entityType: 'User',
        entityId: user.id,
        ip: req.ip,
      });
      throw invalid();
    }

    const memberships = await usableMemberships(prisma, user.id);
    const preferred = input.portal
      ? memberships.find((m) => PORTAL_FOR_ROLE[m.role] === input.portal)
      : undefined;
    const active = preferred ?? memberships[0] ?? null;

    /*
     * The welcome website's login page signs a student or a guardian in to their own portal.
     * The portal named in the request only chooses which of the user's own memberships to use
     * and which portal's cookie carries the session: the password was verified above, and an
     * account without that kind of membership is turned away rather than sent to a portal it
     * cannot use. Staff (teachers, academy and platform administrators) never sign in from the
     * public website: only on the administration portal's own sign-in page.
     */
    const fromWelcome = isFromWelcomeSite(req, env);
    if (fromWelcome) {
      if (!input.portal) {
        throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Choose Student Login or Parent Login');
      }
      if (input.portal === 'admin') {
        throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Staff sign in on the staff portal, not on the website');
      }
      if (!preferred) {
        const kind = { student: 'a student', guardian: 'a parent' }[input.portal];
        throw new AppError(
          403,
          ERROR_CODES.FORBIDDEN,
          `This is not ${kind} account. Choose the login that matches your account.`,
        );
      }
    }
    const cookieName =
      fromWelcome && input.portal ? portalCookieName(input.portal) : sessionCookieName(req, env);

    // Never reuse a session across a sign-in: drop whatever the browser presented.
    const cookies = (req.cookies as Record<string, unknown> | undefined) ?? {};
    const presented = fromWelcome ? cookies[cookieName] : readSessionCookie(req, env)?.token;
    if (typeof presented === 'string' && presented.length > 0) {
      await prisma.session.deleteMany({ where: { tokenHash: hashToken(presented) } });
    }

    const token = await startSession(req, res, user.id, active?.id ?? null, cookieName);
    await recordAudit(prisma, {
      academyId: active?.academyId ?? null,
      actorUserId: user.id,
      action: 'auth.login',
      entityType: 'User',
      entityId: user.id,
      ip: req.ip,
    });

    const data: SessionInfo = {
      user: { id: user.id, email: user.email, fullName: user.fullName, isSystemAdmin: user.isSystemAdmin },
      memberships,
      activeMembershipId: active?.id ?? null,
      csrfToken: deriveCsrfToken(token),
    };
    res.json({ data });
  });

  router.get('/auth/me', async (req, res) => {
    const auth = requireAuth(req);
    const data: SessionInfo = {
      user: auth.user,
      memberships: await usableMemberships(prisma, auth.user.id),
      activeMembershipId: auth.membership?.id ?? null,
      csrfToken: auth.csrfToken,
    };
    res.json({ data });
  });

  router.post('/auth/logout', async (req, res) => {
    const auth = requireAuth(req);
    await prisma.session.deleteMany({ where: { id: auth.sessionId } });
    res.clearCookie(readSessionCookie(req, env)?.name ?? sessionCookieName(req, env), sessionCookieOptions(env));
    res.status(204).end();
  });

  // The id only selects among the caller's own memberships; anything else is "not found".
  router.post('/auth/active-membership', async (req, res) => {
    const auth = requireAuth(req);
    const { membershipId } = switchMembershipRequestSchema.parse(req.body);
    const memberships = await usableMemberships(prisma, auth.user.id);
    if (!memberships.some((m) => m.id === membershipId)) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Membership not found');
    }
    await prisma.session.updateMany({
      where: { id: auth.sessionId },
      data: { activeMembershipId: membershipId },
    });
    const data: SessionInfo = {
      user: auth.user,
      memberships,
      activeMembershipId: membershipId,
      csrfToken: auth.csrfToken,
    };
    res.json({ data });
  });

  router.post('/auth/password/change', async (req, res) => {
    const auth = requireAuth(req);
    const input = changePasswordRequestSchema.parse(req.body);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: auth.user.id } });
    if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'Current password is incorrect', [
        { path: 'currentPassword', message: 'Current password is incorrect' },
      ]);
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(input.newPassword) },
    });
    // Every other browser is signed out; this one stays.
    await prisma.session.deleteMany({ where: { userId: user.id, id: { not: auth.sessionId } } });
    await recordAudit(prisma, {
      academyId: null,
      actorUserId: user.id,
      action: 'auth.password_changed',
      entityType: 'User',
      entityId: user.id,
      ip: req.ip,
    });
    res.json({ data: { message: 'Password changed' } });
  });

  const portalUrls: Record<Portal, string> = {
    admin: env.PORTAL_URL_ADMIN,
    student: env.PORTAL_URL_STUDENT,
    guardian: env.PORTAL_URL_GUARDIAN,
  };

  async function sendResetLink(email: string, portal: Portal): Promise<void> {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE') return;

    const token = generateToken();
    await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000),
      },
    });
    await mailer.send({
      to: user.email,
      subject: 'Reset your password',
      text:
        `Hello ${user.fullName},\n\n` +
        `Use this link to choose a new password. It works once and expires in ${RESET_TOKEN_MINUTES} minutes.\n\n` +
        `${portalUrls[portal]}/reset-password?token=${token}\n\n` +
        'If you did not ask for this, you can ignore this email.\n',
    });
  }

  router.post('/auth/password/forgot', passwordResetByAddress, (req, res) => {
    const input = forgotPasswordRequestSchema.parse(req.body);
    // Answer first and identically, so neither the response nor its timing reveals
    // whether the email has an account.
    res.status(202).json({
      data: { message: 'If that email has an account, a reset link has been sent.' },
    });
    sendResetLink(input.email, input.portal).catch((error: unknown) => {
      logger.error({ err: error }, 'Password reset email failed');
    });
  });

  router.post('/auth/password/reset', passwordResetByAddress, async (req, res) => {
    const input = resetPasswordRequestSchema.parse(req.body);
    const passwordHash = await hashPassword(input.newPassword);

    // Claiming the token and checking it are one statement, so it cannot be used twice.
    const claimed = await prisma.passwordResetToken.updateManyAndReturn({
      where: { tokenHash: hashToken(input.token), usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    const record = claimed[0];
    if (!record) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'This reset link is invalid or has expired');
    }

    await prisma.user.update({ where: { id: record.userId }, data: { passwordHash } });
    await prisma.session.deleteMany({ where: { userId: record.userId } });
    await recordAudit(prisma, {
      academyId: null,
      actorUserId: record.userId,
      action: 'auth.password_reset',
      entityType: 'User',
      entityId: record.userId,
      ip: req.ip,
    });
    res.clearCookie(readSessionCookie(req, env)?.name ?? sessionCookieName(req, env), sessionCookieOptions(env));
    res.json({ data: { message: 'Password updated. You can now sign in.' } });
  });

  return router;
}

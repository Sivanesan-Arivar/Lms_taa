import { PORTAL_FOR_ROLE, type Portal, type SessionInfo, type SessionMembership } from '../contracts';
import { brand } from './brand';

const trim = (value: string) => value.replace(/\/+$/, '');

/** Widened from the literal in brand.ts so this file is identical in every portal. */
const thisPortal = brand.portal as Portal;

/** Where each portal lives, so a user who opens the wrong one can be pointed to theirs. */
export const portalUrls: Record<Portal, string> = {
  admin: trim(import.meta.env.VITE_ADMIN_URL ?? 'http://localhost:5173'),
  student: trim(import.meta.env.VITE_STUDENT_URL ?? 'http://localhost:5174'),
  guardian: trim(import.meta.env.VITE_GUARDIAN_URL ?? 'http://localhost:5175'),
};

/**
 * The login page of the public welcome website, where students and guardians sign in.
 * The administration portal keeps its own sign-in page and does not use this.
 */
export const welcomeUrl = trim(import.meta.env.VITE_WELCOME_URL ?? 'http://localhost:5170');
export const welcomeLoginUrl = `${welcomeUrl}/login?portal=${thisPortal}`;

export const portalNames: Record<Portal, string> = {
  admin: 'Administration Portal',
  student: 'Student Portal',
  guardian: 'Guardian Portal',
};

export const roleLabels: Record<SessionMembership['role'], string> = {
  ACADEMY_ADMIN: 'Academy administrator',
  TEACHER: 'Teacher',
  STUDENT: 'Student',
  GUARDIAN: 'Guardian',
};

export function activeMembership(session: SessionInfo): SessionMembership | null {
  return session.memberships.find((m) => m.id === session.activeMembershipId) ?? null;
}

/** The user's memberships that belong in this portal. */
export function membershipsForThisPortal(session: SessionInfo): SessionMembership[] {
  return session.memberships.filter((m) => PORTAL_FOR_ROLE[m.role] === thisPortal);
}

/**
 * Whether this portal is the right place for the session as it stands. This only decides
 * what to show; the API authorizes every request on its own.
 */
export function belongsHere(session: SessionInfo): boolean {
  const active = activeMembership(session);
  if (active) return PORTAL_FOR_ROLE[active.role] === thisPortal;
  return thisPortal === 'admin' && session.user.isSystemAdmin;
}

export const ROLES = [
  'SYSTEM_ADMIN',
  'ACADEMY_ADMIN',
  'TEACHER',
  'STUDENT',
  'GUARDIAN',
] as const;
export type Role = (typeof ROLES)[number];

export const PORTALS = ['admin', 'student', 'guardian'] as const;
export type Portal = (typeof PORTALS)[number];

/**
 * Which portal each role is sent to after login. This is a navigation aid only:
 * the API authorizes every request by session and role, never by portal.
 */
export const PORTAL_FOR_ROLE: Record<Role, Portal> = {
  SYSTEM_ADMIN: 'admin',
  ACADEMY_ADMIN: 'admin',
  TEACHER: 'admin',
  STUDENT: 'student',
  GUARDIAN: 'guardian',
};

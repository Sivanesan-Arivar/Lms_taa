const trim = (value: string) => value.replace(/\/+$/, '');

/** Where each portal lives. After signing in, a student or guardian is sent to theirs. */
export const portalUrls = {
  admin: trim(import.meta.env.VITE_ADMIN_URL ?? 'http://localhost:5173'),
  student: trim(import.meta.env.VITE_STUDENT_URL ?? 'http://localhost:5174'),
  guardian: trim(import.meta.env.VITE_GUARDIAN_URL ?? 'http://localhost:5175'),
} as const;

/**
 * The API. This site uses it for two things only: reading the public website content, and
 * signing a student or guardian in. It never talks to the database.
 */
export const apiUrl = `${trim(import.meta.env.VITE_API_URL ?? 'http://localhost:4000')}/api/v1`;

/** The staff sign-in page, which stays on the administration portal. */
export const staffLoginUrl = `${portalUrls.admin}/login`;

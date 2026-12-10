import { z } from 'zod';

export const API_VERSION = '1.0.0';

/** Compose passes unset variables as empty strings; treat those as absent. */
const optionalString = z
  .string()
  .optional()
  .transform((value) => (value === undefined || value.trim() === '' ? undefined : value.trim()));

const portalUrl = (fallback: string) =>
  z
    .string()
    .default(fallback)
    .transform((value) => (value.trim() === '' ? fallback : value.trim().replace(/\/+$/, '')));

const envSchema = z
  .object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5170,http://localhost:5173,http://localhost:5174,http://localhost:5175')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  UPLOAD_DIR: z.string().default('/app/uploads'),
  /** Largest single uploaded file, in megabytes. */
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(2048).default(100),

  // Sessions. The cookie is Secure unless explicitly turned off for plain-HTTP local use.
  COOKIE_SECURE: z.enum(['true', 'false', '']).optional(),
  /** Parent domain shared by the portals and the API in production, for example ".example.org". */
  COOKIE_DOMAIN: optionalString,
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),
  SESSION_ABSOLUTE_HOURS: z.coerce.number().int().min(1).max(720).default(12),
  /** Failed sign-ins allowed per account in 15 minutes. The per-address limit is five times this. */
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  /** Requests allowed per minute for one signed-in session, or one address when signed out. */
  API_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(600),

  // Where password-reset links point. Taken from configuration, never from the request.
  PORTAL_URL_ADMIN: portalUrl('http://localhost:5173'),
  PORTAL_URL_STUDENT: portalUrl('http://localhost:5174'),
  PORTAL_URL_GUARDIAN: portalUrl('http://localhost:5175'),
  /** The public welcome website. Its login page signs students and guardians in to their portals. */
  PORTAL_URL_WELCOME: portalUrl('http://localhost:5170'),
  /** Short identifier of the academy that takes applications from the website. Unset: online applications are closed. */
  ADMISSIONS_ACADEMY_SLUG: optionalString,
  /** Spam protection: the fewest seconds between opening the admission form and sending it. */
  ADMISSION_MIN_FILL_SECONDS: z.coerce.number().int().min(0).max(600).default(3),

  // Outgoing mail. Without SMTP_URL no mail is sent.
  SMTP_URL: optionalString,
  MAIL_FROM: z.string().default('Academy LMS <no-reply@localhost>'),
  })
  .transform((value) => ({
    ...value,
    COOKIE_SECURE:
      value.COOKIE_SECURE === 'true' || value.COOKIE_SECURE === 'false'
        ? value.COOKIE_SECURE === 'true'
        : value.NODE_ENV === 'production',
  }));

export type Env = z.infer<typeof envSchema>;

/** Validates configuration once at start-up so a bad deployment fails immediately. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return result.data;
}

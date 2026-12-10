import { z } from 'zod';
import { dataEnvelope, listEnvelope } from './envelope.js';
import { PORTALS } from './roles.js';

/** Roles a user can hold inside one academy. SYSTEM_ADMIN is a platform flag, not a membership. */
export const MEMBERSHIP_ROLES = ['ACADEMY_ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'] as const;
export const membershipRoleSchema = z.enum(MEMBERSHIP_ROLES);
export type MembershipRole = z.infer<typeof membershipRoleSchema>;

export const MEMBERSHIP_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export const membershipStatusSchema = z.enum(MEMBERSHIP_STATUSES);

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`);

// ---- Requests ----

export const loginRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  /** The portal the user is signing in from. Only used to pick which membership starts active. */
  portal: z.enum(PORTALS).optional(),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const switchMembershipRequestSchema = z.object({ membershipId: z.uuid() });

export const forgotPasswordRequestSchema = z.object({
  email: emailSchema,
  portal: z.enum(PORTALS),
});

export const resetPasswordRequestSchema = z.object({
  token: z.string().min(20).max(200),
  newPassword: newPasswordSchema,
});

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  newPassword: newPasswordSchema,
});

const fullNameSchema = z.string().trim().min(1).max(120);

export const createMemberRequestSchema = z.object({
  email: emailSchema,
  fullName: fullNameSchema,
  role: membershipRoleSchema,
  /**
   * Initial password. Leave it out to email the person a link to set their own (an
   * invitation). Ignored when the email already belongs to an existing user.
   */
  password: newPasswordSchema.optional(),
});
export type CreateMemberRequest = z.infer<typeof createMemberRequestSchema>;

export const updateMemberRequestSchema = z.object({ status: membershipStatusSchema });

/**
 * An administrator added to an academy by a system administrator. The password is ignored when
 * the email already belongs to an existing user, who keeps their own.
 */
export const createAcademyAdminRequestSchema = z.object({
  email: emailSchema,
  fullName: fullNameSchema,
  password: newPasswordSchema,
});

export const createAcademyRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lower-case letters, digits and hyphens')
    .max(60),
  /** The academy's first administrator. */
  admin: createAcademyAdminRequestSchema,
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

// ---- Responses ----

export const sessionMembershipSchema = z.object({
  id: z.string(),
  academyId: z.string(),
  academyName: z.string(),
  role: membershipRoleSchema,
});
export type SessionMembership = z.infer<typeof sessionMembershipSchema>;

export const sessionSchema = z.object({
  user: z.object({
    id: z.string(),
    email: z.string(),
    fullName: z.string(),
    isSystemAdmin: z.boolean(),
  }),
  /** Active memberships in active academies. */
  memberships: z.array(sessionMembershipSchema),
  activeMembershipId: z.string().nullable(),
  /** Must be sent back in the X-CSRF-Token header on every POST, PUT, PATCH and DELETE. */
  csrfToken: z.string(),
});
export type SessionInfo = z.infer<typeof sessionSchema>;
export const sessionResponseSchema = dataEnvelope(sessionSchema);

export const messageResponseSchema = dataEnvelope(z.object({ message: z.string() }));

export const memberSchema = z.object({
  id: z.string(),
  userId: z.string(),
  email: z.string(),
  fullName: z.string(),
  role: membershipRoleSchema,
  status: membershipStatusSchema,
  createdAt: z.string(),
});
export type Member = z.infer<typeof memberSchema>;
export const memberResponseSchema = dataEnvelope(memberSchema);
export const memberListResponseSchema = listEnvelope(memberSchema);

export const academySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});
export type AcademySummary = z.infer<typeof academySchema>;
export const academyResponseSchema = dataEnvelope(academySchema);
export const academyListResponseSchema = listEnvelope(academySchema);

export const auditLogSchema = z.object({
  id: z.string(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  actorUserId: z.string().nullable(),
  createdAt: z.string(),
});
export type AuditLogEntry = z.infer<typeof auditLogSchema>;
export const auditLogListResponseSchema = listEnvelope(auditLogSchema);

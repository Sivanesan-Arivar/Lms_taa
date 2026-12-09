// Request helpers every academy-scoped module uses: roles, the id parameter, tenant scope and audit.
import type { Prisma, PrismaClient } from '@prisma/client';
import type { Request } from 'express';
import { z } from 'zod';
import type { MembershipRole } from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import { forAcademy, type TenantClient } from '../../lib/tenant.js';
import type { AuthContext, AuthMembership } from '../../middleware/auth.js';

/** Administrators and teachers. */
export const STAFF: MembershipRole[] = ['ACADEMY_ADMIN', 'TEACHER'];

export const idParam = z.object({ id: z.uuid() });

/** A caller acting under a membership of one academy, as returned by requireRole. */
export type Scoped = AuthContext & { membership: AuthMembership };

/** The tenant-scoped client and audit writer bound to one Prisma client. */
export function tenantTools(prisma: PrismaClient) {
  /** Every tenant query goes through this: the academy comes from the session only. */
  const scope = (auth: Scoped): TenantClient => forAcademy(prisma, auth.membership.academyId);

  const audit = (
    req: Request,
    auth: Scoped,
    action: string,
    entityType: string,
    entityId: string,
    after?: Prisma.InputJsonValue,
  ) =>
    recordAudit(prisma, {
      academyId: auth.membership.academyId,
      actorUserId: auth.user.id,
      action,
      entityType,
      entityId,
      after,
      ip: req.ip,
    });

  return { scope, audit };
}

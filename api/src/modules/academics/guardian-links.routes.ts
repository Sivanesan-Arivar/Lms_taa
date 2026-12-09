// Links between a parent (guardian) and a student, managed by administrators.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { createGuardianLinkRequestSchema, type GuardianLink } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { idParam, tenantTools } from '../shared/access.js';
import { toPerson } from '../shared/format.js';
import { memberWithRole, paging, write } from './academics.helpers.js';

const linkInclude = {
  guardian: { include: { user: true } },
  student: { include: { user: true } },
} as const;
type MemberWithUser = { id: string; user: { fullName: string; email: string } };
const toLink = (row: {
  id: string;
  relationship: string;
  guardian: MemberWithUser;
  student: MemberWithUser;
}): GuardianLink => ({
  id: row.id,
  guardian: toPerson(row.guardian),
  student: toPerson(row.student),
  relationship: row.relationship,
});

export function guardianLinkRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/guardian-links', async (req, res) => {
    const db = scope(requireRole(req, 'ACADEMY_ADMIN'));
    const { page, pageSize, skip, take } = paging(req);
    const [rows, total] = await Promise.all([
      db.guardianLink.findMany({
        include: linkInclude,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip,
        take,
      }),
      db.guardianLink.count(),
    ]);
    res.json({ data: rows.map(toLink), meta: { page, pageSize, total } });
  });

  router.post('/guardian-links', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const input = createGuardianLinkRequestSchema.parse(req.body);
    const db = scope(auth);
    const guardian = await memberWithRole(db, input.guardianMembershipId, 'GUARDIAN', 'Guardian');
    const student = await memberWithRole(db, input.studentMembershipId, 'STUDENT', 'Student');
    const row = await write('This guardian link', () =>
      db.guardianLink.create({
        data: {
          academyId: auth.membership.academyId,
          guardianMembershipId: guardian.id,
          studentMembershipId: student.id,
          relationship: input.relationship,
        },
        include: linkInclude,
      }),
    );
    await audit(req, auth, 'guardian_link.created', 'GuardianLink', row.id, input);
    res.status(201).json({ data: toLink(row) });
  });

  router.delete('/guardian-links/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    await write('Guardian link', () => scope(auth).guardianLink.delete({ where: { id } }));
    await audit(req, auth, 'guardian_link.deleted', 'GuardianLink', id);
    res.status(204).end();
  });

  return router;
}

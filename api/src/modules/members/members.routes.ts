import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import {
  createMemberRequestSchema,
  membershipRoleSchema,
  paginationQuerySchema,
  updateMemberRequestSchema,
} from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { addMember, getMember, listMembers, setMemberStatus } from './members.service.js';

const idParam = z.object({ id: z.uuid() });

/** People in the caller's own academy. Academy administrators only. */
export function membersRouter({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();

  router.get('/members', async (req, res) => {
    const { membership } = requireRole(req, 'ACADEMY_ADMIN');
    const paging = paginationQuerySchema.parse(req.query);
    const { role } = z.object({ role: membershipRoleSchema.optional() }).parse(req.query);
    const { data, total } = await listMembers(prisma, membership.academyId, { ...paging, role });
    res.json({ data, meta: { ...paging, total } });
  });

  router.post('/members', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const input = createMemberRequestSchema.parse(req.body);
    const data = await addMember(
      prisma,
      { academyId: auth.membership.academyId, userId: auth.user.id, membershipId: auth.membership.id, ip: req.ip },
      input,
    );
    res.status(201).json({ data });
  });

  router.get('/members/:id', async (req, res) => {
    const { membership } = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    res.json({ data: await getMember(prisma, membership.academyId, id) });
  });

  router.patch('/members/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    const { status } = updateMemberRequestSchema.parse(req.body);
    const data = await setMemberStatus(
      prisma,
      { academyId: auth.membership.academyId, userId: auth.user.id, membershipId: auth.membership.id, ip: req.ip },
      id,
      status,
    );
    res.json({ data });
  });

  return router;
}

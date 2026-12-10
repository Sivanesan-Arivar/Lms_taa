import { Prisma, type PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import {
  ERROR_CODES,
  createAcademyAdminRequestSchema,
  createAcademyRequestSchema,
  paginationQuerySchema,
  updateAcademyRequestSchema,
  type AcademySummary,
} from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import { requireSystemAdmin } from '../../middleware/auth.js';
import { addMember, listMembers } from '../members/members.service.js';

function toAcademy(row: { id: string; name: string; slug: string; status: 'ACTIVE' | 'SUSPENDED' }): AcademySummary {
  return { id: row.id, name: row.name, slug: row.slug, status: row.status };
}

/** Platform-level academy management. System administrators only. */
export function academiesRouter({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();

  router.get('/academies', async (req, res) => {
    requireSystemAdmin(req);
    const paging = paginationQuerySchema.parse(req.query);
    const [rows, total] = await Promise.all([
      prisma.academy.findMany({
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (paging.page - 1) * paging.pageSize,
        take: paging.pageSize,
      }),
      prisma.academy.count(),
    ]);
    res.json({ data: rows.map(toAcademy), meta: { ...paging, total } });
  });

  router.post('/academies', async (req, res) => {
    const auth = requireSystemAdmin(req);
    const input = createAcademyRequestSchema.parse(req.body);

    let academy;
    try {
      academy = await prisma.academy.create({ data: { name: input.name, slug: input.slug } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError(409, ERROR_CODES.CONFLICT, 'An academy with this slug already exists');
      }
      throw error;
    }

    // An academy without its administrator is useless and would block a retry with the same
    // slug, so it is removed again if the administrator cannot be added.
    try {
      await addMember(
        prisma,
        { academyId: academy.id, userId: auth.user.id, ip: req.ip },
        { ...input.admin, role: 'ACADEMY_ADMIN' },
      );
    } catch (error) {
      await prisma.academy.delete({ where: { id: academy.id } }).catch(() => undefined);
      throw error;
    }
    await recordAudit(prisma, {
      academyId: academy.id,
      actorUserId: auth.user.id,
      action: 'academy.created',
      entityType: 'Academy',
      entityId: academy.id,
      after: { name: academy.name, slug: academy.slug },
      ip: req.ip,
    });

    res.status(201).json({ data: toAcademy(academy) });
  });

  // The administrators of one academy, so the system administrator can see who runs it.
  router.get('/academies/:id/admins', async (req, res) => {
    requireSystemAdmin(req);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const paging = paginationQuerySchema.parse(req.query);
    const academy = await prisma.academy.findUnique({ where: { id } });
    if (!academy) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Academy not found');
    const { data, total } = await listMembers(prisma, id, { ...paging, role: 'ACADEMY_ADMIN' });
    res.json({ data, meta: { ...paging, total } });
  });

  // Adds an administrator to an academy that already exists, for example a second head of
  // school, or a replacement when the first administrator has left.
  router.post('/academies/:id/admins', async (req, res) => {
    const auth = requireSystemAdmin(req);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const input = createAcademyAdminRequestSchema.parse(req.body);

    const academy = await prisma.academy.findUnique({ where: { id } });
    if (!academy) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Academy not found');

    const member = await addMember(
      prisma,
      { academyId: academy.id, userId: auth.user.id, ip: req.ip },
      { ...input, role: 'ACADEMY_ADMIN' },
    );
    res.status(201).json({ data: member });
  });

  // Suspending an academy stops every membership in it from granting access at once.
  router.patch('/academies/:id', async (req, res) => {
    const auth = requireSystemAdmin(req);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const input = updateAcademyRequestSchema.parse(req.body);

    const before = await prisma.academy.findUnique({ where: { id } });
    if (!before) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Academy not found');
    const academy = await prisma.academy.update({ where: { id }, data: input });

    await recordAudit(prisma, {
      academyId: id,
      actorUserId: auth.user.id,
      action: 'academy.updated',
      entityType: 'Academy',
      entityId: id,
      before: { name: before.name, status: before.status },
      after: { name: academy.name, status: academy.status },
      ip: req.ip,
    });
    res.json({ data: toAcademy(academy) });
  });

  return router;
}

// A parent's own applications: the stage of each, never the academy's notes.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { MyApplication } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { tenantTools } from '../shared/access.js';

export function guardianApplicationRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope } = tenantTools(prisma);

  router.get('/guardian/applications', async (req, res) => {
    const auth = requireRole(req, 'GUARDIAN');
    const rows = await scope(auth).admissionApplication.findMany({
      where: { guardianMembershipId: auth.membership.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    const data: MyApplication[] = rows.map((row) => ({
      id: row.id,
      studentName: row.studentName,
      grade: row.grade,
      programme: row.programme,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
    res.json({ data });
  });

  return router;
}

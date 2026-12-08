import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { paginationQuerySchema, type AuditLogEntry } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { forAcademy } from '../../lib/tenant.js';

/** The caller's own academy's audit trail, newest first. Academy administrators only. */
export function auditRouter({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();

  router.get('/audit-logs', async (req, res) => {
    const { membership } = requireRole(req, 'ACADEMY_ADMIN');
    const paging = paginationQuerySchema.parse(req.query);
    const db = forAcademy(prisma, membership.academyId);

    const [rows, total] = await Promise.all([
      db.auditLog.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (paging.page - 1) * paging.pageSize,
        take: paging.pageSize,
      }),
      db.auditLog.count(),
    ]);

    const data: AuditLogEntry[] = rows.map((row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      actorUserId: row.actorUserId,
      createdAt: row.createdAt.toISOString(),
    }));
    res.json({ data, meta: { ...paging, total } });
  });

  return router;
}

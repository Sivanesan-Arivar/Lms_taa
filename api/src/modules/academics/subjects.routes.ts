// Subjects: teachers read them; administrators add, change and delete them.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { subjectInputSchema, type Subject } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { idParam, tenantTools } from '../shared/access.js';
import { READERS, paging, write } from './academics.helpers.js';

const toSubject = (row: { id: string; name: string; code: string | null }): Subject => ({
  id: row.id,
  name: row.name,
  code: row.code,
});

export function subjectRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/subjects', async (req, res) => {
    const db = scope(requireRole(req, ...READERS));
    const { page, pageSize, skip, take } = paging(req);
    const [rows, total] = await Promise.all([
      db.subject.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }], skip, take }),
      db.subject.count(),
    ]);
    res.json({ data: rows.map(toSubject), meta: { page, pageSize, total } });
  });

  router.post('/subjects', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const input = subjectInputSchema.parse(req.body);
    const row = await write('Subject', () =>
      scope(auth).subject.create({
        data: { academyId: auth.membership.academyId, name: input.name, code: input.code || null },
      }),
    );
    await audit(req, auth, 'subject.created', 'Subject', row.id, input);
    res.status(201).json({ data: toSubject(row) });
  });

  router.patch('/subjects/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    const input = subjectInputSchema.parse(req.body);
    const row = await write('Subject', () =>
      scope(auth).subject.update({ where: { id }, data: { name: input.name, code: input.code || null } }),
    );
    await audit(req, auth, 'subject.updated', 'Subject', id, input);
    res.json({ data: toSubject(row) });
  });

  router.delete('/subjects/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    await write('Subject', () => scope(auth).subject.delete({ where: { id } }));
    await audit(req, auth, 'subject.deleted', 'Subject', id);
    res.status(204).end();
  });

  return router;
}

// Academic years: teachers read them; administrators add, change and delete them.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { academicYearInputSchema, type AcademicYear } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { idParam, tenantTools } from '../shared/access.js';
import { fromDate, toDate } from '../shared/format.js';
import { READERS, assertPeriod, paging, write } from './academics.helpers.js';

const toYear = (row: { id: string; name: string; startsOn: Date; endsOn: Date }): AcademicYear => ({
  id: row.id,
  name: row.name,
  startsOn: fromDate(row.startsOn),
  endsOn: fromDate(row.endsOn),
});

export function academicYearRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/academic-years', async (req, res) => {
    const db = scope(requireRole(req, ...READERS));
    const { page, pageSize, skip, take } = paging(req);
    const [rows, total] = await Promise.all([
      db.academicYear.findMany({ orderBy: [{ startsOn: 'desc' }, { id: 'asc' }], skip, take }),
      db.academicYear.count(),
    ]);
    res.json({ data: rows.map(toYear), meta: { page, pageSize, total } });
  });

  router.post('/academic-years', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const input = academicYearInputSchema.parse(req.body);
    assertPeriod(input.startsOn, input.endsOn);
    const row = await write('Academic year', () =>
      scope(auth).academicYear.create({
        data: {
          academyId: auth.membership.academyId,
          name: input.name,
          startsOn: toDate(input.startsOn),
          endsOn: toDate(input.endsOn),
        },
      }),
    );
    await audit(req, auth, 'academic_year.created', 'AcademicYear', row.id, input);
    res.status(201).json({ data: toYear(row) });
  });

  router.patch('/academic-years/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    const input = academicYearInputSchema.parse(req.body);
    assertPeriod(input.startsOn, input.endsOn);
    const row = await write('Academic year', () =>
      scope(auth).academicYear.update({
        where: { id },
        data: { name: input.name, startsOn: toDate(input.startsOn), endsOn: toDate(input.endsOn) },
      }),
    );
    await audit(req, auth, 'academic_year.updated', 'AcademicYear', id, input);
    res.json({ data: toYear(row) });
  });

  router.delete('/academic-years/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    await write('Academic year', () => scope(auth).academicYear.delete({ where: { id } }));
    await audit(req, auth, 'academic_year.deleted', 'AcademicYear', id);
    res.status(204).end();
  });

  return router;
}

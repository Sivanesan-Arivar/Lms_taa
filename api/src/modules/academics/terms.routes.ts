// Terms within an academic year: teachers read them; administrators add, change and delete them.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { termInputSchema, type Term } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { idParam, tenantTools } from '../shared/access.js';
import { fromDate, toDate } from '../shared/format.js';
import { READERS, assertPeriod, paging, write, yearMustExist } from './academics.helpers.js';

const toTerm = (row: {
  id: string;
  academicYearId: string;
  name: string;
  startsOn: Date;
  endsOn: Date;
  academicYear: { name: string };
}): Term => ({
  id: row.id,
  academicYearId: row.academicYearId,
  academicYearName: row.academicYear.name,
  name: row.name,
  startsOn: fromDate(row.startsOn),
  endsOn: fromDate(row.endsOn),
});

export function termRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/terms', async (req, res) => {
    const db = scope(requireRole(req, ...READERS));
    const { page, pageSize, skip, take } = paging(req);
    const [rows, total] = await Promise.all([
      db.term.findMany({
        include: { academicYear: true },
        orderBy: [{ startsOn: 'desc' }, { id: 'asc' }],
        skip,
        take,
      }),
      db.term.count(),
    ]);
    res.json({ data: rows.map(toTerm), meta: { page, pageSize, total } });
  });

  router.post('/terms', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const input = termInputSchema.parse(req.body);
    assertPeriod(input.startsOn, input.endsOn);
    const db = scope(auth);
    await yearMustExist(db, input.academicYearId);
    const row = await write('Term', () =>
      db.term.create({
        data: {
          academyId: auth.membership.academyId,
          academicYearId: input.academicYearId,
          name: input.name,
          startsOn: toDate(input.startsOn),
          endsOn: toDate(input.endsOn),
        },
        include: { academicYear: true },
      }),
    );
    await audit(req, auth, 'term.created', 'Term', row.id, input);
    res.status(201).json({ data: toTerm(row) });
  });

  router.patch('/terms/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    const input = termInputSchema.parse(req.body);
    assertPeriod(input.startsOn, input.endsOn);
    const db = scope(auth);
    await yearMustExist(db, input.academicYearId);
    const row = await write('Term', () =>
      db.term.update({
        where: { id },
        data: {
          academicYearId: input.academicYearId,
          name: input.name,
          startsOn: toDate(input.startsOn),
          endsOn: toDate(input.endsOn),
        },
        include: { academicYear: true },
      }),
    );
    await audit(req, auth, 'term.updated', 'Term', id, input);
    res.json({ data: toTerm(row) });
  });

  router.delete('/terms/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    await write('Term', () => scope(auth).term.delete({ where: { id } }));
    await audit(req, auth, 'term.deleted', 'Term', id);
    res.status(204).end();
  });

  return router;
}

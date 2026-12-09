// Classes and the students in each: teachers read them; administrators manage them.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { addClassStudentRequestSchema, classInputSchema, type ClassGroup } from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { requireRole } from '../../middleware/auth.js';
import { idParam, tenantTools } from '../shared/access.js';
import { notFound } from '../shared/errors.js';
import { toPerson } from '../shared/format.js';
import { READERS, memberWithRole, paging, write, yearMustExist } from './academics.helpers.js';

const classInclude = { academicYear: true, _count: { select: { students: true } } } as const;
const toClass = (row: {
  id: string;
  academicYearId: string;
  name: string;
  academicYear: { name: string };
  _count: { students: number };
}): ClassGroup => ({
  id: row.id,
  academicYearId: row.academicYearId,
  academicYearName: row.academicYear.name,
  name: row.name,
  studentCount: row._count.students,
});

async function classMustExist(db: TenantClient, id: string): Promise<void> {
  if (!(await db.classGroup.findFirst({ where: { id } }))) throw notFound('Class');
}

export function classRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  // ------------------------------------------------------------------ classes
  router.get('/classes', async (req, res) => {
    const db = scope(requireRole(req, ...READERS));
    const { page, pageSize, skip, take } = paging(req);
    const [rows, total] = await Promise.all([
      db.classGroup.findMany({ include: classInclude, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip, take }),
      db.classGroup.count(),
    ]);
    res.json({ data: rows.map(toClass), meta: { page, pageSize, total } });
  });

  router.post('/classes', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const input = classInputSchema.parse(req.body);
    const db = scope(auth);
    await yearMustExist(db, input.academicYearId);
    const row = await write('Class', () =>
      db.classGroup.create({
        data: { academyId: auth.membership.academyId, academicYearId: input.academicYearId, name: input.name },
        include: classInclude,
      }),
    );
    await audit(req, auth, 'class.created', 'ClassGroup', row.id, input);
    res.status(201).json({ data: toClass(row) });
  });

  router.patch('/classes/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    const input = classInputSchema.parse(req.body);
    const db = scope(auth);
    await yearMustExist(db, input.academicYearId);
    const row = await write('Class', () =>
      db.classGroup.update({
        where: { id },
        data: { academicYearId: input.academicYearId, name: input.name },
        include: classInclude,
      }),
    );
    await audit(req, auth, 'class.updated', 'ClassGroup', id, input);
    res.json({ data: toClass(row) });
  });

  router.delete('/classes/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    await write('Class', () => scope(auth).classGroup.delete({ where: { id } }));
    await audit(req, auth, 'class.deleted', 'ClassGroup', id);
    res.status(204).end();
  });

  // ------------------------------------------------------------------ class students
  router.get('/classes/:id/students', async (req, res) => {
    const db = scope(requireRole(req, ...READERS));
    const { id } = idParam.parse(req.params);
    await classMustExist(db, id);
    const { page, pageSize, skip, take } = paging(req);
    const [rows, total] = await Promise.all([
      db.classStudent.findMany({
        where: { classGroupId: id },
        include: { student: { include: { user: true } } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip,
        take,
      }),
      db.classStudent.count({ where: { classGroupId: id } }),
    ]);
    res.json({ data: rows.map((row) => toPerson(row.student)), meta: { page, pageSize, total } });
  });

  router.post('/classes/:id/students', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    const { membershipId } = addClassStudentRequestSchema.parse(req.body);
    const db = scope(auth);
    await classMustExist(db, id);
    const student = await memberWithRole(db, membershipId, 'STUDENT', 'Student');
    await write('This student in this class', () =>
      db.classStudent.create({
        data: { academyId: auth.membership.academyId, classGroupId: id, studentMembershipId: student.id },
      }),
    );
    await audit(req, auth, 'class.student_added', 'ClassGroup', id, { studentMembershipId: student.id });
    res.status(201).json({ data: toPerson(student) });
  });

  router.delete('/classes/:id/students/:membershipId', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const params = z.object({ id: z.uuid(), membershipId: z.uuid() }).parse(req.params);
    const removed = await scope(auth).classStudent.deleteMany({
      where: { classGroupId: params.id, studentMembershipId: params.membershipId },
    });
    if (removed.count === 0) throw notFound('This student in this class');
    await audit(req, auth, 'class.student_removed', 'ClassGroup', params.id, {
      studentMembershipId: params.membershipId,
    });
    res.status(204).end();
  });

  return router;
}

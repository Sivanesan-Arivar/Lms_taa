// Classes and the students in each: teachers read their own classes; administrators manage all.
import type { Prisma, PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import {
  addClassStudentRequestSchema,
  addClassTeacherRequestSchema,
  classInputSchema,
  classListQuerySchema,
  type ClassGroup,
} from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { notFound } from '../shared/errors.js';
import { toPerson } from '../shared/format.js';
import { classesReached, requireReachedClass } from '../shared/reach.js';
import { READERS, memberWithRole, paging, write, yearMustExist } from './academics.helpers.js';

const classInclude = {
  academicYear: true,
  _count: { select: { students: true } },
  teachers: { include: { teacher: { include: { user: true } } }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.ClassGroupInclude;
type ClassRow = Prisma.ClassGroupGetPayload<{ include: typeof classInclude }>;

const toClass = (row: ClassRow): ClassGroup => ({
  id: row.id,
  academicYearId: row.academicYearId,
  academicYearName: row.academicYear.name,
  name: row.name,
  studentCount: row._count.students,
  teachers: row.teachers.map((link) => ({ membershipId: link.teacher.id, fullName: link.teacher.user.fullName })),
});

/** A teacher or administrator of the caller's academy (administrators may teach too), or 404. */
async function teacherMustExist(db: TenantClient, membershipId: string) {
  const member = await db.academyMembership.findFirst({
    where: { id: membershipId, role: { in: STAFF }, status: 'ACTIVE' },
    include: { user: true },
  });
  if (!member) throw notFound('Teacher');
  return member;
}

async function classMustExist(db: TenantClient, id: string): Promise<void> {
  if (!(await db.classGroup.findFirst({ where: { id } }))) throw notFound('Class');
}

export function classRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  // ------------------------------------------------------------------ classes
  router.get('/classes', async (req, res) => {
    const auth = requireRole(req, ...READERS);
    const db = scope(auth);
    const { page, pageSize, skip, take } = paging(req);
    const { mine } = classListQuerySchema.parse(req.query);
    // A teacher sees only the classes they are assigned to; an administrator every class.
    const where: Prisma.ClassGroupWhereInput =
      mine === 'true' ? { teachers: { some: { teacherMembershipId: auth.membership.id } } } : classesReached(auth);
    const [rows, total] = await Promise.all([
      db.classGroup.findMany({ where, include: classInclude, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip, take }),
      db.classGroup.count({ where }),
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
    const auth = requireRole(req, ...READERS);
    const db = scope(auth);
    const { id } = idParam.parse(req.params);
    await requireReachedClass(db, auth, id);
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

  // ------------------------------------------------------------------ class teachers
  router.get('/classes/:id/teachers', async (req, res) => {
    const auth = requireRole(req, ...READERS);
    const db = scope(auth);
    const { id } = idParam.parse(req.params);
    await requireReachedClass(db, auth, id);
    const rows = await db.classTeacher.findMany({
      where: { classGroupId: id },
      include: { teacher: { include: { user: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    // The whole list is one page. pageSize must stay at least 1, even for a class with no
    // teachers yet, or clients that check the envelope reject the empty answer.
    res.json({
      data: rows.map((row) => toPerson(row.teacher)),
      meta: { page: 1, pageSize: Math.max(rows.length, 1), total: rows.length },
    });
  });

  /** Only the academy administrator assigns teachers to classes. */
  router.post('/classes/:id/teachers', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    const { membershipId } = addClassTeacherRequestSchema.parse(req.body);
    const db = scope(auth);
    await classMustExist(db, id);
    const teacher = await teacherMustExist(db, membershipId);
    await write('This teacher in this class', () =>
      db.classTeacher.create({
        data: { academyId: auth.membership.academyId, classGroupId: id, teacherMembershipId: teacher.id },
      }),
    );
    await audit(req, auth, 'class.teacher_added', 'ClassGroup', id, { teacherMembershipId: teacher.id });
    res.status(201).json({ data: toPerson(teacher) });
  });

  router.delete('/classes/:id/teachers/:membershipId', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const params = z.object({ id: z.uuid(), membershipId: z.uuid() }).parse(req.params);
    const removed = await scope(auth).classTeacher.deleteMany({
      where: { classGroupId: params.id, teacherMembershipId: params.membershipId },
    });
    if (removed.count === 0) throw notFound('This teacher in this class');
    await audit(req, auth, 'class.teacher_removed', 'ClassGroup', params.id, { teacherMembershipId: params.membershipId });
    res.status(204).end();
  });

  return router;
}

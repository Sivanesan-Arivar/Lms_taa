import { Prisma, type PrismaClient } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  ERROR_CODES,
  academicYearInputSchema,
  addClassStudentRequestSchema,
  classInputSchema,
  createGuardianLinkRequestSchema,
  paginationQuerySchema,
  subjectInputSchema,
  termInputSchema,
  type AcademicYear,
  type Child,
  type ClassGroup,
  type GuardianLink,
  type MembershipRole,
  type MyClass,
  type Person,
  type Subject,
  type Term,
} from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import { forAcademy, type TenantClient } from '../../lib/tenant.js';
import { requireRole, type AuthContext, type AuthMembership } from '../../middleware/auth.js';

/** Administrators manage the structure; teachers may read it. */
const READERS: MembershipRole[] = ['ACADEMY_ADMIN', 'TEACHER'];
const idParam = z.object({ id: z.uuid() });

const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
const fromDate = (value: Date) => value.toISOString().slice(0, 10);

const notFound = (what: string) => new AppError(404, ERROR_CODES.NOT_FOUND, `${what} not found`);

function assertPeriod(startsOn: string, endsOn: string): void {
  if (endsOn < startsOn) {
    throw new AppError(400, ERROR_CODES.VALIDATION, 'The end date cannot be before the start date', [
      { path: 'endsOn', message: 'The end date cannot be before the start date' },
    ]);
  }
}

/** Turns database constraint failures into the documented API errors. */
async function write<T>(what: string, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, `${what} already exists`);
      if (error.code === 'P2003') throw new AppError(409, ERROR_CODES.CONFLICT, `${what} is still in use`);
      if (error.code === 'P2025') throw notFound(what);
    }
    throw error;
  }
}

function paging(req: Request) {
  const { page, pageSize } = paginationQuerySchema.parse(req.query);
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

const toPerson = (m: { id: string; user: { fullName: string; email: string } }): Person => ({
  membershipId: m.id,
  fullName: m.user.fullName,
  email: m.user.email,
});

export function academicsRouter({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();

  type Scoped = AuthContext & { membership: AuthMembership };
  /** Every query below goes through this: the academy comes from the session only. */
  const scope = (auth: Scoped): TenantClient => forAcademy(prisma, auth.membership.academyId);

  const audit = (
    req: Request,
    auth: Scoped,
    action: string,
    entityType: string,
    entityId: string,
    after?: Prisma.InputJsonValue,
  ) =>
    recordAudit(prisma, {
      academyId: auth.membership.academyId,
      actorUserId: auth.user.id,
      action,
      entityType,
      entityId,
      after,
      ip: req.ip,
    });

  /** A membership of the caller's academy holding the given role, or 404. */
  async function memberWithRole(db: TenantClient, id: string, role: MembershipRole, what: string) {
    const member = await db.academyMembership.findFirst({
      where: { id, role, status: 'ACTIVE' },
      include: { user: true },
    });
    if (!member) throw notFound(what);
    return member;
  }

  // ------------------------------------------------------------------ academic years
  const toYear = (row: { id: string; name: string; startsOn: Date; endsOn: Date }): AcademicYear => ({
    id: row.id,
    name: row.name,
    startsOn: fromDate(row.startsOn),
    endsOn: fromDate(row.endsOn),
  });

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

  // ------------------------------------------------------------------ terms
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

  async function yearMustExist(db: TenantClient, id: string): Promise<void> {
    if (!(await db.academicYear.findFirst({ where: { id } }))) throw notFound('Academic year');
  }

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

  // ------------------------------------------------------------------ subjects
  const toSubject = (row: { id: string; name: string; code: string | null }): Subject => ({
    id: row.id,
    name: row.name,
    code: row.code,
  });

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

  // ------------------------------------------------------------------ classes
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
  async function classMustExist(db: TenantClient, id: string): Promise<void> {
    if (!(await db.classGroup.findFirst({ where: { id } }))) throw notFound('Class');
  }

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

  // ------------------------------------------------------------------ guardian links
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

  // ------------------------------------------------------------------ own records
  // A guardian sees only the students linked to their own membership.
  router.get('/guardian/children', async (req, res) => {
    const auth = requireRole(req, 'GUARDIAN');
    const links = await scope(auth).guardianLink.findMany({
      where: { guardianMembershipId: auth.membership.id },
      include: {
        student: { include: { user: true, classes: { include: { classGroup: true } } } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const data: Child[] = links.map((link) => ({
      ...toPerson(link.student),
      relationship: link.relationship,
      classes: link.student.classes.map((entry) => entry.classGroup.name),
    }));
    res.json({ data });
  });

  // A student sees only the classes they are in.
  router.get('/student/classes', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const rows = await scope(auth).classStudent.findMany({
      where: { studentMembershipId: auth.membership.id },
      include: { classGroup: { include: { academicYear: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const data: MyClass[] = rows.map((row) => ({
      id: row.classGroup.id,
      name: row.classGroup.name,
      academicYearName: row.classGroup.academicYear.name,
    }));
    res.json({ data });
  });

  return router;
}

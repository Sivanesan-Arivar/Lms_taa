import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import {
  ERROR_CODES,
  type AcademyStats,
  type ClassReport,
  type ClassReportRow,
  type MembershipRole,
  type Result,
  type StudentOverview,
} from '../../contracts/index.js';
import { AppError } from '../../lib/errors.js';
import { forAcademy, type TenantClient } from '../../lib/tenant.js';
import { requireRole, type AuthContext, type AuthMembership } from '../../middleware/auth.js';
import { coursesFor } from '../courses/courses.routes.js';
import { assignmentsFor, attendanceOverviewFor, calendarFor } from '../schoollife/schoollife.routes.js';

const STAFF: MembershipRole[] = ['ACADEMY_ADMIN', 'TEACHER'];
const idParam = z.object({ id: z.uuid() });
const DAY_MS = 86_400_000;

const notFound = (what: string) => new AppError(404, ERROR_CODES.NOT_FOUND, `${what} not found`);

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);
const average = (values: number[]) =>
  values.length > 0 ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;

/** Everything one student may know about themselves. Callers decide who may ask for whom. */
async function overviewFor(db: TenantClient, studentMembershipId: string): Promise<StudentOverview> {
  const member = await db.academyMembership.findFirst({
    where: { id: studentMembershipId, role: 'STUDENT' },
    include: { user: true, classes: { include: { classGroup: true } } },
  });
  if (!member) throw notFound('Student');

  const now = Date.now();
  const [courses, attendance, assignments, attempts, upcoming] = await Promise.all([
    coursesFor(db, studentMembershipId),
    attendanceOverviewFor(db, studentMembershipId),
    assignmentsFor(db, studentMembershipId),
    db.attempt.findMany({
      where: { studentMembershipId, status: { not: 'IN_PROGRESS' } },
      orderBy: [{ submittedAt: 'desc' }, { id: 'asc' }],
      include: { assessment: true },
    }),
    calendarFor(db, { from: new Date(now), to: new Date(now + 30 * DAY_MS) }, studentMembershipId),
  ]);

  const results: Result[] = attempts.map((attempt) => ({
    attemptId: attempt.id,
    title: attempt.assessment.title,
    status: attempt.status,
    score: attempt.status === 'GRADED' ? attempt.score : null,
    maxScore: attempt.maxScore,
    submittedAt: attempt.submittedAt ? attempt.submittedAt.toISOString() : null,
  }));

  return {
    student: { membershipId: member.id, fullName: member.user.fullName, email: member.user.email },
    classes: member.classes.map((entry) => entry.classGroup.name),
    courses,
    attendance,
    assignments,
    results,
    upcoming,
  };
}

export function reportsRouter({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();

  type Scoped = AuthContext & { membership: AuthMembership };
  /** Every query below goes through this: the academy comes from the session only. */
  const scope = (auth: Scoped): TenantClient => forAcademy(prisma, auth.membership.academyId);

  router.get('/student/overview', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    res.json({ data: await overviewFor(scope(auth), auth.membership.id) });
  });

  /**
   * A guardian's view of one child. The link is looked up with the guardian's own membership
   * from the session, so an id of a student who is not linked answers "not found".
   */
  router.get('/guardian/children/:id/overview', async (req, res) => {
    const auth = requireRole(req, 'GUARDIAN');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const link = await db.guardianLink.findFirst({
      where: { guardianMembershipId: auth.membership.id, studentMembershipId: id },
    });
    if (!link) throw notFound('Student');
    res.json({ data: await overviewFor(db, id) });
  });

  // ------------------------------------------------------------------ staff
  router.get('/reports/summary', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const members = (role: MembershipRole) => db.academyMembership.count({ where: { role, status: 'ACTIVE' } });
    const [students, teachers, guardians, classes, publishedCourses, publishedAssessments, attempts, submissions, marks] =
      await Promise.all([
        members('STUDENT'),
        members('TEACHER'),
        members('GUARDIAN'),
        db.classGroup.count(),
        db.course.count({ where: { status: 'PUBLISHED' } }),
        db.assessment.count({ where: { status: 'PUBLISHED' } }),
        db.attempt.count({ where: { status: 'SUBMITTED' } }),
        db.submission.count({ where: { gradedAt: null } }),
        db.attendanceRecord.groupBy({
          by: ['status'],
          where: { session: { date: { gte: new Date(Date.now() - 30 * DAY_MS) } } },
          _count: { _all: true },
        }),
      ]);
    const marked = marks.reduce((sum, group) => sum + group._count._all, 0);
    const attended = marks
      .filter((group) => group.status === 'PRESENT' || group.status === 'LATE')
      .reduce((sum, group) => sum + group._count._all, 0);
    const data: AcademyStats = {
      students,
      teachers,
      guardians,
      classes,
      publishedCourses,
      publishedAssessments,
      toMark: attempts + submissions,
      attendanceRate: percent(attended, marked),
    };
    res.json({ data });
  });

  /** One row per student of a class: attendance, assessments and assignments. */
  router.get('/reports/classes/:id', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { id } = idParam.parse(req.params);
    const group = await db.classGroup.findFirst({ where: { id }, include: { academicYear: true } });
    if (!group) throw notFound('Class');

    const students = await db.classStudent.findMany({
      where: { classGroupId: id },
      include: { student: { include: { user: true } } },
    });
    const ids = students.map((row) => row.studentMembershipId);
    const among = { studentMembershipId: { in: ids } };
    const [marks, attempts, submissions] = await Promise.all([
      db.attendanceRecord.findMany({ where: { ...among, session: { classGroupId: id } }, select: { studentMembershipId: true, status: true } }),
      db.attempt.findMany({
        where: { ...among, status: { not: 'IN_PROGRESS' }, assessment: { classes: { some: { classGroupId: id } } } },
        select: { studentMembershipId: true, status: true, score: true, maxScore: true },
      }),
      db.submission.findMany({
        where: { ...among, assignment: { classes: { some: { classGroupId: id } } } },
        select: { studentMembershipId: true, points: true, gradedAt: true, assignment: { select: { maxPoints: true } } },
      }),
    ]);

    const rows: ClassReportRow[] = students
      .map((row) => {
        const me = row.studentMembershipId;
        const mine = marks.filter((mark) => mark.studentMembershipId === me);
        const count = (status: string) => mine.filter((mark) => mark.status === status).length;
        const sat = attempts.filter((attempt) => attempt.studentMembershipId === me);
        const markedAttempts = sat.filter((attempt) => attempt.status === 'GRADED' && attempt.maxScore > 0);
        const handedIn = submissions.filter((submission) => submission.studentMembershipId === me);
        const markedWork = handedIn.filter((submission) => submission.gradedAt !== null);
        return {
          student: { membershipId: me, fullName: row.student.user.fullName, email: row.student.user.email },
          attendance: {
            present: count('PRESENT'),
            absent: count('ABSENT'),
            late: count('LATE'),
            excused: count('EXCUSED'),
            total: mine.length,
            rate: percent(count('PRESENT') + count('LATE'), mine.length),
          },
          assessments: {
            taken: sat.length,
            marked: markedAttempts.length,
            averagePercent: average(markedAttempts.map((attempt) => ((attempt.score ?? 0) / attempt.maxScore) * 100)),
          },
          assignments: {
            submitted: handedIn.length,
            marked: markedWork.length,
            averagePercent: average(
              markedWork.map((submission) => ((submission.points ?? 0) / submission.assignment.maxPoints) * 100),
            ),
          },
        };
      })
      .sort((a, b) => a.student.fullName.localeCompare(b.student.fullName));

    const data: ClassReport = {
      class: { id: group.id, name: group.name, academicYearName: group.academicYear.name },
      rows,
    };
    res.json({ data });
  });

  return router;
}

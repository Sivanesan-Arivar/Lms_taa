import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  academyStatsResponseSchema,
  classReportResponseSchema,
  studentOverviewResponseSchema,
} from '../../src/contracts/index.js';
import {
  assignTeacher,
  PORTAL_ORIGIN,
  createTestContext,
  createUser,
  resetDatabase,
  seedTwoAcademies,
  signIn,
  type Seed,
  type SignedIn,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
let seed: Seed;
let admin: SignedIn;
let teacher: SignedIn;
let student: SignedIn;
let guardian: SignedIn;
let classId: string;

const today = new Date().toISOString().slice(0, 10);
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const studentId = () => seed.north.members.STUDENT.membershipId;

beforeAll(() => {
  ctx = createTestContext();
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
  student = await signIn(ctx.app, seed.north.members.STUDENT.email);
  guardian = await signIn(ctx.app, seed.north.members.GUARDIAN.email);

  const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  classId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'Grade 7A' })).body.data.id;
  await assignTeacher(admin, seed.north, classId);
  await admin.post(`/classes/${classId}/students`, { membershipId: studentId() });
  const linked = await admin.post('/guardian-links', {
    guardianMembershipId: seed.north.members.GUARDIAN.membershipId,
    studentMembershipId: studentId(),
    relationship: 'Parent',
  });
  expect(linked.status).toBe(201);
});
afterAll(() => ctx.close());

/** One marked quiz (2 of 2), one marked assignment (15 of 20), one "late" attendance mark. */
async function schoolWeek() {
  const question = await teacher.post('/questions', {
    type: 'SINGLE_CHOICE',
    text: '2 + 2 = ?',
    options: ['3', '4'],
    correct: [1],
    points: 2,
  });
  const quiz = await teacher.post('/assessments', {
    title: 'Unit 1 quiz',
    durationMinutes: 30,
    classIds: [classId],
    questionIds: [question.body.data.id],
  });
  await teacher.patch(`/assessments/${quiz.body.data.id}`, { status: 'PUBLISHED' });
  const attempt = await student.post(`/student/assessments/${quiz.body.data.id}/start`);
  await student.post(`/student/attempts/${attempt.body.data.id}/answers`, {
    questionId: question.body.data.id,
    selected: [question.body.data.correct[0]],
  });
  expect((await student.post(`/student/attempts/${attempt.body.data.id}/submit`)).body.data.status).toBe('GRADED');

  const assignment = await teacher.post('/assignments', {
    title: 'Essay on rivers',
    dueAt: inDays(7),
    maxPoints: 20,
    classIds: [classId],
  });
  await teacher.patch(`/assignments/${assignment.body.data.id}`, { status: 'PUBLISHED' });
  await student.post(`/student/assignments/${assignment.body.data.id}/submission`, { text: 'Rivers run to the sea.' });
  const submissions = await teacher.get(`/assignments/${assignment.body.data.id}/submissions`);
  await teacher.post(`/submissions/${submissions.body.data[0].id}/grade`, { points: 15 });

  const marked = await teacher.agent
    .put(`/api/v1/classes/${classId}/attendance`)
    .set('Origin', PORTAL_ORIGIN)
    .set('X-CSRF-Token', teacher.session.csrfToken)
    .send({ date: today, records: [{ membershipId: studentId(), status: 'LATE' }] });
  expect(marked.status).toBe(204);
}

describe('student overview', () => {
  it('gives the student and a linked guardian the same picture, without answer keys', async () => {
    await schoolWeek();
    const mine = await student.get('/student/overview');
    expect(mine.status).toBe(200);
    const overview = studentOverviewResponseSchema.parse(mine.body).data;
    expect(overview.student.membershipId).toBe(studentId());
    expect(overview.classes).toEqual(['Grade 7A']);
    expect(overview.attendance.summary).toMatchObject({ late: 1, total: 1 });
    expect(overview.results).toHaveLength(1);
    expect(overview.results[0]).toMatchObject({ title: 'Unit 1 quiz', status: 'GRADED', score: 2, maxScore: 2 });
    expect(overview.assignments[0]!.submission).toMatchObject({ points: 15 });
    expect(overview.upcoming.some((item) => item.kind === 'ASSIGNMENT')).toBe(true);

    const theirs = await guardian.get(`/guardian/children/${studentId()}/overview`);
    expect(theirs.status).toBe(200);
    expect(studentOverviewResponseSchema.parse(theirs.body).data).toEqual(overview);
    expect(JSON.stringify(theirs.body)).not.toContain('"correct"');
  });

  it('hides students who are not linked to the guardian', async () => {
    // A second student of the same academy, not linked to this guardian.
    const user = await createUser(ctx.prisma, 'other-student@north.example');
    const other = await ctx.prisma.academyMembership.create({
      data: { academyId: seed.north.id, userId: user.id, role: 'STUDENT' },
    });
    expect((await guardian.get(`/guardian/children/${other.id}/overview`)).status).toBe(404);
    // A student of another academy.
    expect((await guardian.get(`/guardian/children/${seed.south.members.STUDENT.membershipId}/overview`)).status).toBe(404);
    // A guardian of another academy asking for this student.
    const southGuardian = await signIn(ctx.app, seed.south.members.GUARDIAN.email);
    expect((await southGuardian.get(`/guardian/children/${studentId()}/overview`)).status).toBe(404);
    expect((await guardian.get('/guardian/children/not-a-uuid/overview')).status).toBe(400);

    // Removing the link closes the view.
    const links = await admin.get('/guardian-links');
    expect((await admin.del(`/guardian-links/${links.body.data[0].id}`)).status).toBe(204);
    expect((await guardian.get(`/guardian/children/${studentId()}/overview`)).status).toBe(404);
  });

  it('keeps each role to its own endpoint', async () => {
    expect((await guardian.get('/student/overview')).status).toBe(403);
    expect((await teacher.get('/student/overview')).status).toBe(403);
    expect((await student.get(`/guardian/children/${studentId()}/overview`)).status).toBe(403);
    expect((await teacher.get(`/guardian/children/${studentId()}/overview`)).status).toBe(403);
  });
});

describe('staff reports', () => {
  it('summarises the academy', async () => {
    await schoolWeek();
    const stats = academyStatsResponseSchema.parse((await teacher.get('/reports/summary')).body).data;
    expect(stats).toEqual({
      students: 1,
      teachers: 1,
      guardians: 1,
      classes: 1,
      publishedCourses: 0,
      publishedAssessments: 1,
      toMark: 0,
      attendanceRate: 100,
    });

    // Nothing from the first academy leaks into the second one's numbers.
    const southAdmin = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    const south = academyStatsResponseSchema.parse((await southAdmin.get('/reports/summary')).body).data;
    expect(south).toMatchObject({ classes: 0, publishedAssessments: 0, attendanceRate: null });
  });

  it('reports one row per student of a class', async () => {
    await schoolWeek();
    const report = classReportResponseSchema.parse((await admin.get(`/reports/classes/${classId}`)).body).data;
    expect(report.class).toMatchObject({ name: 'Grade 7A', academicYearName: '2026/27' });
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]).toMatchObject({
      student: { membershipId: studentId() },
      attendance: { late: 1, total: 1, rate: 100 },
      assessments: { taken: 1, marked: 1, averagePercent: 100 },
      assignments: { submitted: 1, marked: 1, averagePercent: 75 },
    });
  });

  it('is closed to students, guardians and other academies', async () => {
    expect((await student.get('/reports/summary')).status).toBe(403);
    expect((await guardian.get('/reports/summary')).status).toBe(403);
    expect((await student.get(`/reports/classes/${classId}`)).status).toBe(403);
    const southAdmin = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    expect((await southAdmin.get(`/reports/classes/${classId}`)).status).toBe(404);
  });
});

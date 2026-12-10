// A teacher reaches only the classes they are assigned to and the students in them; the
// academy administrator reaches every class. Other academies stay out of reach for both.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assignTeacher,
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
/** The teacher's class, with the seeded student in it. */
let ownClassId: string;
/** Another teacher's class, with another student in it. */
let otherClassId: string;
let otherStudentId: string;

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const ids = (response: { body: { data: { id: string }[] } }) => response.body.data.map((row) => row.id);

beforeAll(() => {
  ctx = createTestContext();
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
  const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  ownClassId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'NEET 2027 A' })).body.data.id;
  otherClassId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'JEE 2027' })).body.data.id;
  await assignTeacher(admin, seed.north, ownClassId);
  await admin.post(`/classes/${ownClassId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });
  const user = await createUser(ctx.prisma, 'other@north.example');
  otherStudentId = (await ctx.prisma.academyMembership.create({ data: { academyId: seed.north.id, userId: user.id, role: 'STUDENT' } })).id;
  await admin.post(`/classes/${otherClassId}/students`, { membershipId: otherStudentId });
});
afterAll(() => ctx.close());

describe('classes, registers and reports', () => {
  it('lists only the teacher\'s classes, and every class for the administrator', async () => {
    expect(ids(await teacher.get('/classes'))).toEqual([ownClassId]);
    expect(ids(await admin.get('/classes')).sort()).toEqual([ownClassId, otherClassId].sort());
  });

  it('opens the teacher\'s own class and refuses another class as not found', async () => {
    expect((await teacher.get(`/classes/${ownClassId}/students`)).status).toBe(200);
    expect((await teacher.get(`/classes/${otherClassId}/students`)).status).toBe(404);
    expect((await teacher.get(`/classes/${otherClassId}/teachers`)).status).toBe(404);
    expect((await teacher.get(`/classes/${otherClassId}/attendance?date=2026-12-01`)).status).toBe(404);
    const register = { date: '2026-12-01', records: [{ membershipId: otherStudentId, status: 'PRESENT' }] };
    const save = await teacher.agent
      .put(`/api/v1/classes/${otherClassId}/attendance`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', teacher.session.csrfToken)
      .send(register);
    expect(save.status).toBe(404);
    expect((await teacher.get(`/reports/classes/${otherClassId}`)).status).toBe(404);
    expect((await teacher.get(`/reports/classes/${ownClassId}`)).status).toBe(200);
    expect((await admin.get(`/reports/classes/${otherClassId}`)).status).toBe(200);
  });

  it('counts only the teacher\'s classes and students in the summary', async () => {
    const mine = (await teacher.get('/reports/summary')).body.data;
    expect(mine).toMatchObject({ students: 1, classes: 1 });
    const all = (await admin.get('/reports/summary')).body.data;
    expect(all).toMatchObject({ students: 2, classes: 2 });
  });

  it('keeps another academy\'s classes out of reach of its administrator', async () => {
    const southAdmin = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    expect((await southAdmin.get(`/classes/${ownClassId}/students`)).status).toBe(404);
    expect(ids(await southAdmin.get('/classes'))).toEqual([]);
  });
});

describe('homework and assessments', () => {
  it('shows a teacher only work for their classes, and refuses setting work for another class', async () => {
    const theirs = (await admin.post('/assignments', { title: 'JEE sheet', dueAt: inDays(3), maxPoints: 5, classIds: [otherClassId] })).body.data.id;
    const mine = (await teacher.post('/assignments', { title: 'NEET sheet', dueAt: inDays(3), maxPoints: 5, classIds: [ownClassId] })).body.data.id;
    expect(ids(await teacher.get('/assignments'))).toEqual([mine]);
    expect((await teacher.get(`/assignments/${theirs}`)).status).toBe(404);
    expect((await admin.get(`/assignments/${theirs}`)).status).toBe(200);
    expect((await teacher.post('/assignments', { title: 'x', dueAt: inDays(1), maxPoints: 5, classIds: [otherClassId] })).status).toBe(404);

    const test = (await admin.post('/assessments', { title: 'JEE mock', durationMinutes: 60, classIds: [otherClassId] })).body.data.id;
    expect(ids(await teacher.get('/assessments'))).not.toContain(test);
    expect((await teacher.get(`/assessments/${test}`)).status).toBe(404);
    expect((await teacher.post('/assessments', { title: 'x', durationMinutes: 30, classIds: [otherClassId] })).status).toBe(404);
  });

  it('keeps another teacher\'s class on shared work when a teacher changes its classes', async () => {
    const shared = (await admin.post('/assignments', {
      title: 'Both classes', dueAt: inDays(3), maxPoints: 5, classIds: [ownClassId, otherClassId],
    })).body.data.id;
    expect((await teacher.patch(`/assignments/${shared}`, { classIds: [ownClassId] })).status).toBe(200);
    const links = await ctx.prisma.assignmentClass.findMany({ where: { assignmentId: shared } });
    expect(links.map((link) => link.classGroupId).sort()).toEqual([ownClassId, otherClassId].sort());
  });
});

describe('students, Connect and weak topics', () => {
  it('finds and messages only students of the teacher\'s classes', async () => {
    const directory = (await teacher.get('/students/directory')).body.data.map((row: { membershipId: string }) => row.membershipId);
    expect(directory).toEqual([seed.north.members.STUDENT.membershipId]);
    const everyone = (await admin.get('/students/directory')).body.data;
    expect(everyone).toHaveLength(2);

    expect((await teacher.post('/notifications', { title: 'x', body: 'y', classIds: [otherClassId] })).status).toBe(404);
    expect((await teacher.post('/notifications', { title: 'x', body: 'y', studentIds: [otherStudentId] })).status).toBe(404);
    expect((await teacher.post('/notifications', { title: 'Hello', body: 'Class on Monday', classIds: [ownClassId] })).status).toBe(201);
    expect((await admin.post('/notifications', { title: 'Hello', body: 'Class on Monday', classIds: [otherClassId] })).status).toBe(201);
  });

  it('shows weak topics of the teacher\'s own students only', async () => {
    expect((await teacher.get(`/students/${seed.north.members.STUDENT.membershipId}/weak-topics`)).status).toBe(200);
    expect((await teacher.get(`/students/${otherStudentId}/weak-topics`)).status).toBe(404);
    expect((await admin.get(`/students/${otherStudentId}/weak-topics`)).status).toBe(200);
  });
});

describe('timetable and calendar', () => {
  it('shows a teacher their classes\' slots and academy-wide events, and refuses another class', async () => {
    const slot = (classId: string) => ({ classId, weekday: 1, startTime: '09:00', endTime: '10:00' });
    expect((await admin.post('/timetable', slot(otherClassId))).status).toBe(201);
    expect((await teacher.post('/timetable', slot(ownClassId))).status).toBe(201);
    expect((await teacher.post('/timetable', slot(otherClassId))).status).toBe(404);
    const slots = (await teacher.get('/timetable')).body.data.map((row: { classId: string }) => row.classId);
    expect(slots).toEqual([ownClassId]);
    expect((await admin.get('/timetable')).body.data).toHaveLength(2);

    const event = (as: SignedIn, title: string, classId?: string) =>
      as.post('/events', { title, startsAt: inDays(2), endsAt: inDays(2.1), classId });
    expect((await event(admin, 'Whole academy')).status).toBe(201);
    expect((await event(admin, 'JEE parents evening', otherClassId)).status).toBe(201);
    expect((await event(teacher, 'NEET revision', ownClassId)).status).toBe(201);
    expect((await event(teacher, 'Not mine', otherClassId)).status).toBe(404);
    const titles = (await teacher.get('/events')).body.data.map((row: { title: string }) => row.title).sort();
    expect(titles).toEqual(['NEET revision', 'Whole academy']);
    expect((await admin.get('/events')).body.data).toHaveLength(3);
  });
});

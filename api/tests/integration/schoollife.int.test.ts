import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assignmentResponseSchema,
  attendanceOverviewResponseSchema,
  attendanceRegisterResponseSchema,
  calendarResponseSchema,
  myAssignmentListResponseSchema,
  myAssignmentResponseSchema,
  submissionListResponseSchema,
  submissionResponseSchema,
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
let southAdmin: SignedIn;
let classId: string;
let otherClassId: string;

const today = new Date().toISOString().slice(0, 10);
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

beforeAll(() => {
  ctx = createTestContext();
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
  student = await signIn(ctx.app, seed.north.members.STUDENT.email);
  southAdmin = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);

  const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  classId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'Grade 7A' })).body.data.id;
  otherClassId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'Grade 8B' })).body.data.id;
  await assignTeacher(admin, seed.north, classId, otherClassId);
  await admin.post(`/classes/${classId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });
});
afterAll(() => ctx.close());

const put = (as: SignedIn, path: string, body: object) =>
  as.agent.put(`/api/v1${path}`).set('Origin', PORTAL_ORIGIN).set('X-CSRF-Token', as.session.csrfToken).send(body);

describe('attendance', () => {
  const studentId = () => seed.north.members.STUDENT.membershipId;

  it('records a class register, lets it be corrected, and shows the student their own record', async () => {
    const before = attendanceRegisterResponseSchema.parse(
      (await teacher.get(`/classes/${classId}/attendance?date=${today}`)).body,
    ).data;
    expect(before.taken).toBe(false);
    expect(before.records).toHaveLength(1);
    expect(before.records[0]!.status).toBeNull();

    const save = (status: string, note?: string) =>
      put(teacher, `/classes/${classId}/attendance`, { date: today, records: [{ membershipId: studentId(), status, note }] });
    expect((await save('ABSENT', 'No message from home')).status).toBe(204);
    expect((await save('LATE', 'Arrived 9:20')).status).toBe(204);

    const after = attendanceRegisterResponseSchema.parse(
      (await teacher.get(`/classes/${classId}/attendance?date=${today}`)).body,
    ).data;
    expect(after.taken).toBe(true);
    expect(after.records[0]).toMatchObject({ status: 'LATE', note: 'Arrived 9:20' });
    // The correction replaced the first mark; it did not add a second one.
    expect(await ctx.prisma.attendanceRecord.count()).toBe(1);

    const mine = attendanceOverviewResponseSchema.parse((await student.get('/student/attendance')).body).data;
    expect(mine.summary).toEqual({ present: 0, absent: 0, late: 1, excused: 0, total: 1 });
    expect(mine.records[0]).toMatchObject({ date: today, className: 'Grade 7A', status: 'LATE' });
  });

  it('refuses students outside the class, future days, students and other academies', async () => {
    const outsider = seed.north.members.GUARDIAN.membershipId;
    const body = (membershipId: string, date = today) => ({ date, records: [{ membershipId, status: 'PRESENT' }] });
    const future = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);

    expect((await put(teacher, `/classes/${classId}/attendance`, body(outsider))).status).toBe(400);
    expect((await put(teacher, `/classes/${classId}/attendance`, body(studentId(), future))).status).toBe(400);
    expect((await put(student, `/classes/${classId}/attendance`, body(studentId()))).status).toBe(403);
    expect((await student.get(`/classes/${classId}/attendance?date=${today}`)).status).toBe(403);
    expect((await put(southAdmin, `/classes/${classId}/attendance`, body(studentId()))).status).toBe(404);
    expect((await southAdmin.get(`/classes/${classId}/attendance?date=${today}`)).status).toBe(404);
    expect(await ctx.prisma.attendanceRecord.count()).toBe(0);
  });
});

describe('assignments', () => {
  async function published(extra: object = {}) {
    const created = await teacher.post('/assignments', {
      title: 'Essay on rivers',
      instructions: 'Write 200 words.',
      dueAt: inDays(7),
      maxPoints: 20,
      classIds: [classId],
      ...extra,
    });
    expect(created.status).toBe(201);
    const id = assignmentResponseSchema.parse(created.body).data.id;
    expect((await teacher.patch(`/assignments/${id}`, { status: 'PUBLISHED' })).status).toBe(200);
    return id;
  }
  const uploadTo = (as: SignedIn, id: string, bytes: Buffer, type = 'application/pdf') =>
    as.agent
      .post(`/api/v1/student/assignments/${id}/submission/file`)
      .set('Origin', PORTAL_ORIGIN)
      .set('X-CSRF-Token', as.session.csrfToken)
      .set('Content-Type', type)
      .set('X-File-Name', encodeURIComponent('essay.pdf'))
      .send(bytes);

  it('goes from hand-in to a mark the student can see', async () => {
    const id = await published();
    const list = myAssignmentListResponseSchema.parse((await student.get('/student/assignments')).body).data;
    expect(list).toHaveLength(1);
    expect(list[0]!.submission).toBeNull();

    expect((await student.post(`/student/assignments/${id}/submission`, { text: '' })).status).toBe(400);
    const handedIn = await student.post(`/student/assignments/${id}/submission`, { text: 'Rivers carry water to the sea.' });
    expect(myAssignmentResponseSchema.parse(handedIn.body).data.submission).toMatchObject({ late: false, points: null });

    const pdf = Buffer.from('%PDF-1.4 essay');
    const withFile = myAssignmentResponseSchema.parse((await uploadTo(student, id, pdf)).body).data;
    expect(withFile.submission?.file).toMatchObject({ name: 'essay.pdf', sizeBytes: pdf.length });
    // Attaching a file kept the text, and there is still one submission.
    expect(withFile.submission?.text).toBe('Rivers carry water to the sea.');
    expect(await ctx.prisma.submission.count()).toBe(1);

    const submissions = submissionListResponseSchema.parse((await teacher.get(`/assignments/${id}/submissions`)).body).data;
    expect(submissions).toHaveLength(1);
    const submissionId = submissions[0]!.id;
    expect((await teacher.get(`/assignments/${id}`)).body.data.toGradeCount).toBe(1);
    expect((await teacher.get(`/submissions/${submissionId}/file`)).status).toBe(200);
    expect((await student.get(`/submissions/${submissionId}/file`)).status).toBe(200);

    expect((await teacher.post(`/submissions/${submissionId}/grade`, { points: 21 })).status).toBe(400);
    const graded = submissionResponseSchema.parse(
      (await teacher.post(`/submissions/${submissionId}/grade`, { points: 17, feedback: 'Clear and well organised.' })).body,
    ).data;
    expect(graded).toMatchObject({ points: 17, feedback: 'Clear and well organised.' });
    expect(graded.gradedAt).not.toBeNull();

    const mine = myAssignmentListResponseSchema.parse((await student.get('/student/assignments')).body).data;
    expect(mine[0]!.submission).toMatchObject({ points: 17, feedback: 'Clear and well organised.' });
    // Marked work is fixed.
    expect((await student.post(`/student/assignments/${id}/submission`, { text: 'changed' })).status).toBe(409);
    expect((await uploadTo(student, id, pdf)).status).toBe(409);
    expect((await teacher.del(`/assignments/${id}`)).status).toBe(409);
  });

  it('flags late work and hides drafts and other classes’ work from a student', async () => {
    const late = await published({ dueAt: inDays(-1) });
    const draft = (await teacher.post('/assignments', { title: 'Draft', dueAt: inDays(3), maxPoints: 5, classIds: [classId] })).body.data.id;
    const elsewhere = await published({ title: 'For 8B', classIds: [otherClassId] });

    const submitted = await student.post(`/student/assignments/${late}/submission`, { text: 'Sorry it is late.' });
    expect(myAssignmentResponseSchema.parse(submitted.body).data.submission?.late).toBe(true);

    const titles = myAssignmentListResponseSchema.parse((await student.get('/student/assignments')).body).data.map((a) => a.title);
    expect(titles).toEqual(['Essay on rivers']);
    expect((await student.post(`/student/assignments/${draft}/submission`, { text: 'x' })).status).toBe(404);
    expect((await student.post(`/student/assignments/${elsewhere}/submission`, { text: 'x' })).status).toBe(404);
  });

  it('keeps submissions private to their student and their academy', async () => {
    const id = await published();
    await student.post(`/student/assignments/${id}/submission`, { text: 'Mine.' });
    await uploadTo(student, id, Buffer.from('%PDF-1.4 mine'));
    const submissionId = (await ctx.prisma.submission.findFirstOrThrow()).id;

    const classmateUser = await createUser(ctx.prisma, 'classmate@north.example');
    const classmate = await ctx.prisma.academyMembership.create({
      data: { academyId: seed.north.id, userId: classmateUser.id, role: 'STUDENT' },
    });
    await admin.post(`/classes/${classId}/students`, { membershipId: classmate.id });
    const second = await signIn(ctx.app, 'classmate@north.example');
    expect((await second.get(`/submissions/${submissionId}/file`)).status).toBe(404);
    expect(myAssignmentListResponseSchema.parse((await second.get('/student/assignments')).body).data[0]!.submission).toBeNull();
    expect((await second.get(`/assignments/${id}/submissions`)).status).toBe(403);

    expect((await southAdmin.get(`/assignments/${id}`)).status).toBe(404);
    expect((await southAdmin.get(`/assignments/${id}/submissions`)).status).toBe(404);
    expect((await southAdmin.get(`/submissions/${submissionId}/file`)).status).toBe(404);
    expect((await southAdmin.post(`/submissions/${submissionId}/grade`, { points: 1 })).status).toBe(404);
    expect((await southAdmin.post('/assignments', { title: 'x', dueAt: inDays(1), maxPoints: 5, classIds: [classId] })).status).toBe(404);
    expect((await uploadTo(student, id, Buffer.from('<svg/>'), 'image/svg+xml')).status).toBe(400);
  });
});

describe('calendar', () => {
  it('shows a student academy-wide events, their class’s events and their published work only', async () => {
    const event = (title: string, classId?: string) =>
      teacher.post('/events', { title, startsAt: inDays(2), endsAt: inDays(2.1), classId });
    expect((await event('Sports day')).status).toBe(201);
    expect((await event('7A museum trip', classId)).status).toBe(201);
    expect((await event('8B parents evening', otherClassId)).status).toBe(201);
    expect((await teacher.post('/events', { title: 'Backwards', startsAt: inDays(3), endsAt: inDays(2) })).status).toBe(400);

    const due = await teacher.post('/assignments', { title: 'Essay', dueAt: inDays(4), maxPoints: 10, classIds: [classId] });
    await teacher.patch(`/assignments/${due.body.data.id}`, { status: 'PUBLISHED' });
    await teacher.post('/assignments', { title: 'Hidden draft', dueAt: inDays(4), maxPoints: 10, classIds: [classId] });

    const mine = calendarResponseSchema.parse((await student.get('/calendar')).body).data;
    expect(mine.map((item) => `${item.kind}:${item.title}`)).toEqual([
      'EVENT:Sports day',
      'EVENT:7A museum trip',
      'ASSIGNMENT:Essay',
    ]);
    const all = calendarResponseSchema.parse((await teacher.get('/calendar')).body).data;
    expect(all).toHaveLength(5);

    // Other academies see none of it, and cannot attach an event to a north class.
    expect(calendarResponseSchema.parse((await southAdmin.get('/calendar')).body).data).toEqual([]);
    expect((await southAdmin.post('/events', { title: 'x', startsAt: inDays(1), classId })).status).toBe(404);
    const eventId = (await ctx.prisma.calendarEvent.findFirstOrThrow()).id;
    expect((await southAdmin.del(`/events/${eventId}`)).status).toBe(404);
    expect((await student.post('/events', { title: 'x', startsAt: inDays(1) })).status).toBe(403);
    expect((await student.get('/calendar?from=2026-01-01&to=2028-06-01')).status).toBe(400);
  });
});

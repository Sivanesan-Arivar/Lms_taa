import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ADMISSION_FORM,
  admissionDetailResponseSchema,
  classListResponseSchema,
  classTeacherListResponseSchema,
  directoryListResponseSchema,
  doubtListResponseSchema,
  myNotificationsResponseSchema,
  notificationSendResultSchema,
  sentNotificationListResponseSchema,
  type AdmissionFormSettings,
} from '../../src/contracts/index.js';
import {
  PORTAL_ORIGIN,
  admissionFormToken,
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

const WELCOME_ORIGIN = 'http://localhost:5170';
const ORIGINS = `${WELCOME_ORIGIN},${PORTAL_ORIGIN},http://localhost:5174,http://localhost:5175`;

let ctx: TestContext;
let seed: Seed;
let admin: SignedIn;
let teacher: SignedIn;
let classId: string;
let otherClassId: string;

beforeAll(() => {
  ctx = createTestContext({ CORS_ORIGINS: ORIGINS, ADMISSIONS_ACADEMY_SLUG: 'north' });
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
  const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  classId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'NEET 2027 A' })).body.data.id;
  otherClassId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'JEE 2027' })).body.data.id;
  await admin.post(`/classes/${classId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });
});
afterAll(() => ctx.close());

const put = (as: SignedIn, path: string, body: object) =>
  as.agent.put(`/api/v1${path}`).set('Origin', PORTAL_ORIGIN).set('X-CSRF-Token', as.session.csrfToken).send(body);

/** Another student in the academy, optionally placed in a class. */
async function addStudent(email: string, inClass?: string) {
  const user = await createUser(ctx.prisma, email);
  const membership = await ctx.prisma.academyMembership.create({ data: { academyId: seed.north.id, userId: user.id, role: 'STUDENT' } });
  if (inClass) await admin.post(`/classes/${inClass}/students`, { membershipId: membership.id });
  return membership.id;
}

describe('class teachers', () => {
  it('answers a valid empty list for a class with no teachers yet', async () => {
    const response = await admin.get(`/classes/${classId}/teachers`);
    expect(response.status).toBe(200);
    // The portal checks the envelope with this schema; pageSize 0 used to fail it.
    const parsed = classTeacherListResponseSchema.parse(response.body);
    expect(parsed.data).toEqual([]);
    expect(parsed.meta.total).toBe(0);
  });

  it('lets the administrator assign teachers, who then see their own classes', async () => {
    const teacherId = seed.north.members.TEACHER.membershipId;
    expect((await admin.post(`/classes/${classId}/teachers`, { membershipId: teacherId })).status).toBe(201);
    expect((await admin.post(`/classes/${classId}/teachers`, { membershipId: teacherId })).status).toBe(409);

    const all = classListResponseSchema.parse((await teacher.get('/classes')).body).data;
    expect(all.find((group) => group.id === classId)?.teachers).toEqual([{ membershipId: teacherId, fullName: 'teacher' }]);
    const mine = classListResponseSchema.parse((await teacher.get('/classes?mine=true')).body).data;
    expect(mine.map((group) => group.name)).toEqual(['NEET 2027 A']);

    expect((await admin.del(`/classes/${classId}/teachers/${teacherId}`)).status).toBe(204);
    expect((await teacher.get('/classes?mine=true')).body.data).toEqual([]);
  });

  it('refuses a student as teacher, teachers assigning, and other academies', async () => {
    expect((await admin.post(`/classes/${classId}/teachers`, { membershipId: seed.north.members.STUDENT.membershipId })).status).toBe(404);
    expect((await teacher.post(`/classes/${classId}/teachers`, { membershipId: seed.north.members.TEACHER.membershipId })).status).toBe(403);
    expect((await admin.post(`/classes/${classId}/teachers`, { membershipId: seed.south.members.TEACHER.membershipId })).status).toBe(404);
  });
});

describe('student directory and notifications', () => {
  beforeEach(async () => {
    await assignTeacher(admin, seed.north, classId, otherClassId);
    await admin.post('/guardian-links', {
      guardianMembershipId: seed.north.members.GUARDIAN.membershipId,
      studentMembershipId: seed.north.members.STUDENT.membershipId,
      relationship: 'Mother',
    });
  });

  it('finds students with their guardians and flags those with none', async () => {
    await addStudent('lonely@north.example', classId);
    const all = directoryListResponseSchema.parse((await teacher.get(`/students/directory?classId=${classId}`)).body).data;
    expect(all.map((entry) => [entry.fullName, entry.guardians.map((g) => g.relationship)])).toEqual([
      ['lonely', []],
      ['student', ['Mother']],
    ]);
    const byGuardian = directoryListResponseSchema.parse((await teacher.get('/students/directory?search=guardian')).body).data;
    expect(byGuardian.map((entry) => entry.fullName)).toEqual(['student']);
    const without = directoryListResponseSchema.parse((await teacher.get('/students/directory?withoutGuardian=true')).body).data;
    expect(without.map((entry) => entry.fullName)).toEqual(['lonely']);
    expect((await signIn(ctx.app, seed.north.members.STUDENT.email).then((s) => s.get('/students/directory'))).status).toBe(403);
  });

  it('sends to a class and its guardians, and each reads it in their inbox', async () => {
    await addStudent('lonely@north.example', classId);
    const sent = await teacher.post('/notifications', { title: 'Test on Monday', body: 'Physics unit test, chapters 1-3.', classIds: [classId] });
    expect(sent.status).toBe(201);
    const result = notificationSendResultSchema.parse(sent.body).data;
    expect(result).toMatchObject({ students: 2, guardians: 1 });
    expect(result.withoutGuardian.map((entry) => entry.fullName)).toEqual(['lonely']);

    const student = await signIn(ctx.app, seed.north.members.STUDENT.email, { portal: 'student' });
    const inbox = myNotificationsResponseSchema.parse((await student.get('/my/notifications')).body).data;
    expect(inbox.unread).toBe(1);
    expect(inbox.items[0]).toMatchObject({ title: 'Test on Monday', sentBy: 'teacher', about: null, readAt: null });
    expect((await student.post(`/my/notifications/${inbox.items[0]!.id}/read`)).status).toBe(204);
    expect((await student.get('/my/notifications')).body.data.unread).toBe(0);

    const guardian = await signIn(ctx.app, seed.north.members.GUARDIAN.email, { portal: 'guardian' });
    const theirs = myNotificationsResponseSchema.parse((await guardian.get('/my/notifications')).body).data;
    expect(theirs.items[0]?.about).toEqual({ membershipId: seed.north.members.STUDENT.membershipId, fullName: 'student' });
    // Someone else's inbox entry cannot be touched.
    expect((await guardian.post(`/my/notifications/${inbox.items[0]!.id}/read`)).status).toBe(404);
    expect((await guardian.post('/my/notifications/read-all')).status).toBe(204);

    const list = sentNotificationListResponseSchema.parse((await teacher.get('/notifications')).body);
    expect(list.data[0]).toMatchObject({ title: 'Test on Monday', recipients: 3, read: 2 });
  });

  it('sends to chosen students only, or guardians only, and checks the audience', async () => {
    const other = await addStudent('other@north.example', otherClassId);
    const onlyGuardians = await teacher.post('/notifications', {
      title: 'Fees', body: 'Term fees are due.', studentIds: [seed.north.members.STUDENT.membershipId, other], toStudents: false,
    });
    expect(notificationSendResultSchema.parse(onlyGuardians.body).data).toMatchObject({ students: 0, guardians: 1 });
    expect(await ctx.prisma.notificationRecipient.count({ where: { membershipId: seed.north.members.STUDENT.membershipId } })).toBe(0);

    expect((await teacher.post('/notifications', { title: 'x', body: 'y' })).status).toBe(400);
    expect((await teacher.post('/notifications', { title: 'x', body: 'y', classIds: [classId], toStudents: false, toGuardians: false })).status).toBe(400);
    expect((await teacher.post('/notifications', { title: 'x', body: 'y', studentIds: [seed.south.members.STUDENT.membershipId] })).status).toBe(404);
    const south = await signIn(ctx.app, seed.south.members.TEACHER.email);
    expect((await south.get('/notifications')).body.data).toEqual([]);
    // A teacher with no classes finds no one; the administrator finds only their own academy's students.
    expect((await south.get('/students/directory')).body.data).toEqual([]);
    const southAdmin = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    const southDirectory = directoryListResponseSchema.parse((await southAdmin.get('/students/directory')).body).data;
    expect(southDirectory.map((entry) => entry.membershipId)).toEqual([seed.south.members.STUDENT.membershipId]);
  });
});

describe('admission form set-up', () => {
  const settings = (extra: Partial<AdmissionFormSettings> = {}): AdmissionFormSettings => ({
    ...DEFAULT_ADMISSION_FORM,
    title: 'Join TAA',
    programmes: ['NEET', 'JEE'],
    questions: [
      { id: 'marks', label: 'Class 10 marks (%)', type: 'number', required: true, help: '', options: [] },
      { id: 'batch', label: 'Preferred batch', type: 'select', required: false, help: '', options: ['Weekday', 'Weekend'] },
    ],
    ...extra,
  });
  const application = (extra: object = {}) => ({
    studentName: 'Kavya R', grade: 'Class 11', programme: 'NEET', parentName: 'Ravi K', email: 'ravi@example.org',
    phone: '98765 43210', password: 'a parent password for the test', consent: true, ...extra,
  });
  const apply = async (body: object) =>
    request(ctx.app)
      .post('/api/v1/admissions/apply')
      .set('Origin', WELCOME_ORIGIN)
      .send({ formToken: await admissionFormToken(ctx.app), ...body });

  it('is edited by the administrator and shown to the website, which then checks answers', async () => {
    expect((await admin.get('/admissions/form/settings')).body.data).toEqual(DEFAULT_ADMISSION_FORM);
    expect((await put(admin, '/admissions/form/settings', settings())).status).toBe(200);

    const info = await request(ctx.app).get('/api/v1/admissions/form');
    expect(info.body.data).toMatchObject({ open: true, form: { title: 'Join TAA', programmes: ['NEET', 'JEE'] } });

    expect((await apply(application({ answers: {} }))).status).toBe(400);
    expect((await apply(application({ answers: { marks: 'ninety' } }))).status).toBe(400);
    expect((await apply(application({ programme: 'Cooking', answers: { marks: '92' } }))).status).toBe(400);
    expect((await apply(application({ answers: { marks: '92', batch: 'Night' } }))).status).toBe(400);
    const ok = await apply(application({ answers: { marks: '92', batch: 'Weekend', unknown: 'ignored' } }));
    expect(ok.status).toBe(201);

    const detail = admissionDetailResponseSchema.parse((await admin.get(`/admissions/${ok.body.data.id}`)).body).data;
    expect(detail.answers).toEqual([
      { fieldId: 'marks', label: 'Class 10 marks (%)', value: '92' },
      { fieldId: 'batch', label: 'Preferred batch', value: 'Weekend' },
    ]);
  });

  it('closes the form, refuses bad settings, and is for administrators only', async () => {
    await put(admin, '/admissions/form/settings', settings({ open: false }));
    expect((await request(ctx.app).get('/api/v1/admissions/form')).body.data.open).toBe(false);
    expect((await apply(application({ answers: { marks: '92' } }))).status).toBe(404);

    const twice = settings({ questions: [settings().questions[0]!, settings().questions[0]!] });
    expect((await put(admin, '/admissions/form/settings', twice)).status).toBe(400);
    const emptyList = settings({ questions: [{ id: 'b', label: 'Batch', type: 'select', required: true, help: '', options: [] }] });
    expect((await put(admin, '/admissions/form/settings', emptyList)).status).toBe(400);
    expect((await put(teacher, '/admissions/form/settings', settings())).status).toBe(403);
  });
});

describe('doubt filters', () => {
  it('filters by class, search and the teacher\'s own classes, and shows the student\'s classes', async () => {
    const courseId = (await teacher.post('/courses', { title: 'Physics', classIds: [classId] })).body.data.id;
    const lessonId = (await teacher.post(`/courses/${courseId}/lessons`, { title: 'Motion' })).body.data.id;
    await teacher.patch(`/courses/${courseId}`, { status: 'PUBLISHED' });
    const student = await signIn(ctx.app, seed.north.members.STUDENT.email, { portal: 'student' });
    await student.post(`/student/lessons/${lessonId}/doubts`, { question: 'What is relative velocity?' });

    // Not yet a teacher of the student's class: nothing to see; the administrator sees it.
    expect((await teacher.get('/doubts')).body.data).toEqual([]);
    expect((await admin.get('/doubts')).body.data).toHaveLength(1);
    expect((await teacher.get('/doubts?mine=true')).body.data).toEqual([]);
    await assignTeacher(admin, seed.north, classId);

    const all = doubtListResponseSchema.parse((await teacher.get('/doubts')).body).data;
    expect(all[0]?.student).toMatchObject({ fullName: 'student', classes: [{ id: classId, name: 'NEET 2027 A' }] });
    expect((await teacher.get(`/doubts?classId=${otherClassId}`)).body.data).toEqual([]);
    expect((await teacher.get('/doubts?search=relative')).body.data).toHaveLength(1);
    expect((await teacher.get('/doubts?search=STUDENT')).body.data).toHaveLength(1);
    expect((await teacher.get('/doubts?search=gravity')).body.data).toEqual([]);
    expect((await teacher.get('/doubts?mine=true')).body.data).toHaveLength(1);
  });
});

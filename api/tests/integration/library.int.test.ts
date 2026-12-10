import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  doubtListResponseSchema,
  doubtResponseSchema,
  lessonDoubtListResponseSchema,
  lessonDoubtResponseSchema,
  myMaterialsResponseSchema,
  studyMaterialListResponseSchema,
  studyMaterialResponseSchema,
  type MaterialUploadQuery,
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
let classId: string;
let otherClassId: string;
let physicsId: string;

const pdf = Buffer.from('%PDF-1.4\n% notes\n');

beforeAll(() => {
  ctx = createTestContext({ MAX_UPLOAD_MB: '1' });
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
  student = await signIn(ctx.app, seed.north.members.STUDENT.email);
  const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  classId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'NEET 2027 A' })).body.data.id;
  otherClassId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'JEE 2027' })).body.data.id;
  await assignTeacher(admin, seed.north, classId, otherClassId);
  await admin.post(`/classes/${classId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });
  physicsId = (await admin.post('/subjects', { name: 'Physics' })).body.data.id;
});
afterAll(() => ctx.close());

/** Uploads the way a portal does: the body is the file; its details go in the query string. */
function upload(as: SignedIn, details: Partial<MaterialUploadQuery>, bytes = pdf, type = 'application/pdf', name = 'notes.pdf') {
  const query = new URLSearchParams(
    Object.entries({ subjectId: physicsId, title: 'Kinematics notes', ...details }).map(([key, value]): [string, string] => [key, String(value)]),
  );
  return as.agent
    .post(`/api/v1/materials?${query.toString()}`)
    .set('Origin', PORTAL_ORIGIN)
    .set('X-CSRF-Token', as.session.csrfToken)
    .set('Content-Type', type)
    .set('X-File-Name', encodeURIComponent(name))
    .send(bytes);
}

const put = (as: SignedIn, path: string, body: object) =>
  as.agent.put(`/api/v1${path}`).set('Origin', PORTAL_ORIGIN).set('X-CSRF-Token', as.session.csrfToken).send(body);

/** A second student in the class, to check what classmates can see. */
async function classmate(): Promise<SignedIn> {
  const user = await createUser(ctx.prisma, 'classmate@north.example');
  const membership = await ctx.prisma.academyMembership.create({
    data: { academyId: seed.north.id, userId: user.id, role: 'STUDENT' },
  });
  await admin.post(`/classes/${classId}/students`, { membershipId: membership.id });
  return signIn(ctx.app, 'classmate@north.example');
}

describe('study material library', () => {
  it('stores notes and previous-year papers and shows a student only what is meant for them', async () => {
    const notes = await upload(teacher, {});
    expect(notes.status).toBe(201);
    expect(studyMaterialResponseSchema.parse(notes.body).data).toMatchObject({
      title: 'Kinematics notes',
      kind: 'NOTES',
      subject: { name: 'Physics' },
      class: null,
      file: { name: 'notes.pdf', mimeType: 'application/pdf' },
    });
    const paper = await upload(teacher, { title: 'NEET 2024 paper', kind: 'PREVIOUS_YEAR_PAPER', year: 2024, classId }, pdf, 'application/pdf', 'neet-2024.pdf');
    expect(paper.status).toBe(201);
    const jeeOnly = await upload(teacher, { title: 'JEE sheet', classId: otherClassId });
    expect(jeeOnly.status).toBe(201);

    const papers = studyMaterialListResponseSchema.parse((await teacher.get('/materials?kind=PREVIOUS_YEAR_PAPER')).body);
    expect(papers.data.map((item) => [item.title, item.year])).toEqual([['NEET 2024 paper', 2024]]);

    const mine = myMaterialsResponseSchema.parse((await student.get('/student/materials')).body).data;
    expect(mine.map((item) => item.title).sort()).toEqual(['Kinematics notes', 'NEET 2024 paper']);
    const download = await student.get(`/materials/${paper.body.data.id}/file`);
    expect(download.status).toBe(200);
    expect(download.headers['content-type']).toContain('application/pdf');
    expect((await student.get(`/materials/${jeeOnly.body.data.id}/file`)).status).toBe(404);
    expect((await student.get('/materials')).status).toBe(403);
    expect((await upload(student, {})).status).toBe(403);
  });

  it('edits the details, then removes the item and its file', async () => {
    const id = (await upload(teacher, {})).body.data.id as string;
    const changed = await teacher.patch(`/materials/${id}`, { title: 'Motion in a line', kind: 'OTHER', classId, year: null });
    expect(changed.status).toBe(200);
    expect(changed.body.data).toMatchObject({ title: 'Motion in a line', kind: 'OTHER', class: { name: 'NEET 2027 A' } });

    expect((await teacher.del(`/materials/${id}`)).status).toBe(204);
    expect((await teacher.get(`/materials/${id}/file`)).status).toBe(404);
    expect(await ctx.prisma.studyMaterial.count()).toBe(0);
  });

  it('refuses unsafe files, missing details and a subject still holding material', async () => {
    expect((await upload(teacher, {}, Buffer.from('<script>'), 'text/html', 'page.html')).status).toBe(400);
    expect((await upload(teacher, {}, Buffer.from('<svg/>'), 'image/svg+xml', 'x.svg')).status).toBe(400);
    expect((await upload(teacher, {}, Buffer.alloc(0))).status).toBe(400);
    expect((await upload(teacher, { title: '' })).status).toBe(400);
    expect((await upload(teacher, { year: 1800 })).status).toBe(400);
    expect((await upload(teacher, { kind: 'SECRET' as never })).status).toBe(400);
    expect(await ctx.prisma.studyMaterial.count()).toBe(0);

    await upload(teacher, {});
    expect((await admin.del(`/subjects/${physicsId}`)).status).toBe(409);
  });

  it('keeps one academy out of another', async () => {
    const id = (await upload(teacher, {})).body.data.id as string;
    const south = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    expect((await south.get('/materials')).body.data).toEqual([]);
    expect((await south.get(`/materials/${id}/file`)).status).toBe(404);
    expect((await south.patch(`/materials/${id}`, { title: 'x' })).status).toBe(404);
    expect((await south.del(`/materials/${id}`)).status).toBe(404);
    expect((await upload(south, {})).status).toBe(404);
  });
});

describe('doubts', () => {
  let courseId: string;
  let lessonId: string;

  beforeEach(async () => {
    courseId = (await teacher.post('/courses', { title: 'Physics', classIds: [classId] })).body.data.id;
    lessonId = (await teacher.post(`/courses/${courseId}/lessons`, { title: 'Newton’s laws', content: 'Read chapter 5.' })).body.data.id;
    await teacher.patch(`/courses/${courseId}`, { status: 'PUBLISHED' });
  });

  it('lets a student ask, a teacher answer, and classmates read the answer without the name', async () => {
    const asked = await student.post(`/student/lessons/${lessonId}/doubts`, { question: 'Why does a rocket move in space?' });
    expect(asked.status).toBe(201);
    const doubt = lessonDoubtResponseSchema.parse(asked.body).data;
    expect(doubt).toMatchObject({ mine: true, answer: null });

    const open = doubtListResponseSchema.parse((await teacher.get('/doubts?status=open')).body);
    expect(open.meta.total).toBe(1);
    expect(open.data[0]).toMatchObject({ student: { fullName: 'student' }, lesson: { title: 'Newton’s laws' }, course: { title: 'Physics' } });

    const answered = await put(teacher, `/doubts/${doubt.id}/answer`, { answer: 'Newton’s third law: the gas pushes back on the rocket.' });
    expect(answered.status).toBe(200);
    expect(doubtResponseSchema.parse(answered.body).data).toMatchObject({ answeredBy: 'teacher' });
    expect((await teacher.get('/doubts?status=open')).body.meta.total).toBe(0);

    // A classmate sees the answered doubt, but not who asked it.
    const other = await classmate();
    const seen = await other.get(`/student/lessons/${lessonId}/doubts`);
    const list = lessonDoubtListResponseSchema.parse(seen.body).data;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ mine: false, answer: expect.stringContaining('third law') });
    expect(JSON.stringify(seen.body)).not.toContain('student@north');

    // An answered doubt stays, so the answer is not lost.
    expect((await student.del(`/student/doubts/${doubt.id}`)).status).toBe(409);
  });

  it('keeps unanswered doubts private and lets the asker take one back', async () => {
    const id = (await student.post(`/student/lessons/${lessonId}/doubts`, { question: 'What is inertia exactly?' })).body.data.id;
    const other = await classmate();
    expect((await other.get(`/student/lessons/${lessonId}/doubts`)).body.data).toEqual([]);
    expect((await other.del(`/student/doubts/${id}`)).status).toBe(404);
    expect((await student.del(`/student/doubts/${id}`)).status).toBe(204);
  });

  it('refuses doubts on lessons the student cannot see, and empty questions', async () => {
    expect((await student.post(`/student/lessons/${lessonId}/doubts`, { question: 'Hi' })).status).toBe(400);
    const draft = (await teacher.post('/courses', { title: 'Draft', classIds: [classId] })).body.data.id;
    const hidden = (await teacher.post(`/courses/${draft}/lessons`, { title: 'Hidden' })).body.data.id;
    expect((await student.post(`/student/lessons/${hidden}/doubts`, { question: 'Can I see this one?' })).status).toBe(404);
    expect((await student.get('/doubts')).status).toBe(403);
    expect(await ctx.prisma.doubt.count()).toBe(0);
  });

  it('keeps one academy out of another', async () => {
    const id = (await student.post(`/student/lessons/${lessonId}/doubts`, { question: 'What is a newton?' })).body.data.id;
    const south = await signIn(ctx.app, seed.south.members.TEACHER.email);
    expect((await south.get('/doubts')).body.data).toEqual([]);
    expect((await put(south, `/doubts/${id}/answer`, { answer: 'x' })).status).toBe(404);
    expect((await south.del(`/doubts/${id}`)).status).toBe(404);
  });
});

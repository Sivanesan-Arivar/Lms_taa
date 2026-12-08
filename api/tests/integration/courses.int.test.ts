import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  courseDetailResponseSchema,
  courseResponseSchema,
  lessonResponseSchema,
  mediaFileResponseSchema,
  myCourseListResponseSchema,
} from '../../src/contracts/index.js';
import { createStorage } from '../../src/lib/storage.js';
import {
  PORTAL_ORIGIN,
  createTestContext,
  resetDatabase,
  seedTwoAcademies,
  signIn,
  type Seed,
  type SignedIn,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
let seed: Seed;
let northAdmin: SignedIn;
let northTeacher: SignedIn;
let northStudent: SignedIn;
let southAdmin: SignedIn;
let northClassId: string;

beforeAll(() => {
  ctx = createTestContext({ MAX_UPLOAD_MB: '1' });
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  northAdmin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  northTeacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
  northStudent = await signIn(ctx.app, seed.north.members.STUDENT.email);
  southAdmin = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);

  const year = await northAdmin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  const group = await northAdmin.post('/classes', { academicYearId: year.body.data.id, name: 'Grade 7A' });
  northClassId = group.body.data.id;
  await northAdmin.post(`/classes/${northClassId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });
});
afterAll(() => ctx.close());

async function createCourse(as: SignedIn, body: object = {}) {
  const response = await as.post('/courses', { title: 'Algebra', ...body });
  expect(response.status).toBe(201);
  return courseResponseSchema.parse(response.body).data;
}

async function createLesson(as: SignedIn, courseId: string, title = 'Lesson one') {
  const response = await as.post(`/courses/${courseId}/lessons`, { title, content: 'Read chapter 1.' });
  expect(response.status).toBe(201);
  return lessonResponseSchema.parse(response.body).data;
}

/** Uploads the way a portal does: the body is the file, the name travels in a header. */
function upload(as: SignedIn, lessonId: string, bytes: Buffer, type = 'application/pdf', name = 'notes.pdf') {
  return as.agent
    .post(`/api/v1/lessons/${lessonId}/files`)
    .set('Origin', PORTAL_ORIGIN)
    .set('X-CSRF-Token', as.session.csrfToken)
    .set('Content-Type', type)
    .set('X-File-Name', encodeURIComponent(name))
    .send(bytes);
}

describe('courses', () => {
  it('lets a teacher build a course with lessons, in order', async () => {
    const course = await createCourse(northTeacher, { description: 'Year 7 algebra', classIds: [northClassId] });
    expect(course.status).toBe('DRAFT');
    expect(course.classes).toEqual([{ id: northClassId, name: 'Grade 7A' }]);

    const first = await createLesson(northTeacher, course.id, 'First');
    const second = await createLesson(northTeacher, course.id, 'Second');
    expect([first.position, second.position]).toEqual([1, 2]);

    // Move the second lesson to the top.
    expect((await northTeacher.patch(`/lessons/${second.id}`, { position: 1 })).status).toBe(200);
    const detail = courseDetailResponseSchema.parse((await northTeacher.get(`/courses/${course.id}`)).body).data;
    expect(detail.lessons.map((lesson) => lesson.title)).toEqual(['Second', 'First']);
    expect(detail.lessonCount).toBe(2);
  });

  it('refuses students and guardians, and requires a session', async () => {
    const guardian = await signIn(ctx.app, seed.north.members.GUARDIAN.email);
    expect((await northStudent.post('/courses', { title: 'Mine' })).status).toBe(403);
    expect((await guardian.get('/courses')).status).toBe(403);
    expect((await northStudent.get('/courses')).status).toBe(403);
  });

  it('keeps one academy out of another academy’s courses, lessons and classes', async () => {
    const course = await createCourse(northAdmin);
    const lesson = await createLesson(northAdmin, course.id);

    expect((await southAdmin.get(`/courses/${course.id}`)).status).toBe(404);
    expect((await southAdmin.patch(`/courses/${course.id}`, { title: 'Taken' })).status).toBe(404);
    expect((await southAdmin.del(`/courses/${course.id}`)).status).toBe(404);
    expect((await southAdmin.post(`/courses/${course.id}/lessons`, { title: 'x' })).status).toBe(404);
    expect((await southAdmin.patch(`/lessons/${lesson.id}`, { title: 'x' })).status).toBe(404);
    // A course in the south academy cannot be assigned to a north class.
    expect((await southAdmin.post('/courses', { title: 'South', classIds: [northClassId] })).status).toBe(404);
    expect((await southAdmin.get('/courses')).body.data).toEqual([]);

    const untouched = courseDetailResponseSchema.parse((await northAdmin.get(`/courses/${course.id}`)).body).data;
    expect(untouched.title).toBe('Algebra');
  });

  it('will not delete a course that still has lessons', async () => {
    const course = await createCourse(northAdmin);
    const lesson = await createLesson(northAdmin, course.id);
    expect((await northAdmin.del(`/courses/${course.id}`)).status).toBe(409);
    expect((await northAdmin.del(`/lessons/${lesson.id}`)).status).toBe(204);
    expect((await northAdmin.del(`/courses/${course.id}`)).status).toBe(204);
  });
});

describe('what a student sees', () => {
  it('shows a course only when it is published and assigned to the student’s class', async () => {
    const course = await createCourse(northAdmin, { classIds: [northClassId] });
    await createLesson(northAdmin, course.id);
    const unassigned = await createCourse(northAdmin, { title: 'Other class' });
    await northAdmin.patch(`/courses/${unassigned.id}`, { status: 'PUBLISHED' });

    // Draft: invisible.
    expect(myCourseListResponseSchema.parse((await northStudent.get('/student/courses')).body).data).toEqual([]);
    expect((await northStudent.get(`/student/courses/${course.id}`)).status).toBe(404);

    await northAdmin.patch(`/courses/${course.id}`, { status: 'PUBLISHED' });
    const mine = myCourseListResponseSchema.parse((await northStudent.get('/student/courses')).body).data;
    expect(mine.map((item) => item.title)).toEqual(['Algebra']);
    const detail = courseDetailResponseSchema.parse((await northStudent.get(`/student/courses/${course.id}`)).body).data;
    expect(detail.lessons).toHaveLength(1);

    // Published but not for this student's class: still invisible.
    expect((await northStudent.get(`/student/courses/${unassigned.id}`)).status).toBe(404);

    // A student of another academy never sees it.
    const southStudent = await signIn(ctx.app, seed.south.members.STUDENT.email);
    expect((await southStudent.get(`/student/courses/${course.id}`)).status).toBe(404);
  });
});

describe('lesson files', () => {
  const pdf = Buffer.from('%PDF-1.4 test file body');

  it('stores an upload on disk under a generated name and serves it back', async () => {
    const course = await createCourse(northTeacher, { classIds: [northClassId] });
    const lesson = await createLesson(northTeacher, course.id);

    const response = await upload(northTeacher, lesson.id, pdf, 'application/pdf', '../../etc/passwd notes.pdf');
    expect(response.status).toBe(201);
    const file = mediaFileResponseSchema.parse(response.body).data;
    expect(file.sizeBytes).toBe(pdf.length);
    // The display name keeps no path separators.
    expect(file.name).not.toMatch(/[\\/]/);

    const row = await ctx.prisma.mediaFile.findUniqueOrThrow({ where: { id: file.id } });
    expect(row.storedName).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    const storage = createStorage(path.join((await import('node:os')).tmpdir(), 'lms-test-uploads'));
    expect(existsSync(storage.resolve(seed.north.id, row.storedName))).toBe(true);

    const download = await northTeacher.get(`/files/${file.id}`).buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
    expect(download.status).toBe(200);
    expect(download.headers['content-type']).toBe('application/pdf');
    expect(download.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(download.body as Buffer, pdf)).toBe(0);

    // Deleting removes the row and the bytes.
    expect((await northTeacher.del(`/files/${file.id}`)).status).toBe(204);
    expect(existsSync(storage.resolve(seed.north.id, row.storedName))).toBe(false);
    expect((await northTeacher.get(`/files/${file.id}`)).status).toBe(404);
  });

  it('rejects file types that are not allowed, empty files and files over the limit', async () => {
    const course = await createCourse(northAdmin);
    const lesson = await createLesson(northAdmin, course.id);

    expect((await upload(northAdmin, lesson.id, Buffer.from('<script>'), 'text/html', 'page.html')).status).toBe(400);
    expect((await upload(northAdmin, lesson.id, Buffer.from('<svg/>'), 'image/svg+xml', 'x.svg')).status).toBe(400);
    expect((await upload(northAdmin, lesson.id, Buffer.alloc(0))).status).toBe(400);
    expect((await upload(northAdmin, lesson.id, Buffer.alloc(1024 * 1024 + 1, 1))).status).toBe(413);
    expect(await ctx.prisma.mediaFile.count()).toBe(0);
  });

  it('lets a student download a file only through a course they can see', async () => {
    const course = await createCourse(northAdmin, { classIds: [northClassId] });
    const lesson = await createLesson(northAdmin, course.id);
    const file = mediaFileResponseSchema.parse((await upload(northAdmin, lesson.id, pdf)).body).data;

    // Draft course: the student cannot fetch the file even with its id.
    expect((await northStudent.get(`/files/${file.id}`)).status).toBe(404);
    await northAdmin.patch(`/courses/${course.id}`, { status: 'PUBLISHED' });
    expect((await northStudent.get(`/files/${file.id}`)).status).toBe(200);

    // Students cannot upload or delete; other academies cannot see the file at all.
    expect((await upload(northStudent, lesson.id, pdf)).status).toBe(403);
    expect((await northStudent.del(`/files/${file.id}`)).status).toBe(403);
    expect((await southAdmin.get(`/files/${file.id}`)).status).toBe(404);
    expect((await southAdmin.del(`/files/${file.id}`)).status).toBe(404);
    expect((await upload(southAdmin, lesson.id, pdf)).status).toBe(404);
    const guardian = await signIn(ctx.app, seed.north.members.GUARDIAN.email);
    expect((await guardian.get(`/files/${file.id}`)).status).toBe(403);
  });

  it('picks the portal session from the Referer when an embedded file has no Origin', async () => {
    const course = await createCourse(northAdmin, { classIds: [northClassId] });
    const lesson = await createLesson(northAdmin, course.id);
    const file = mediaFileResponseSchema.parse((await upload(northAdmin, lesson.id, pdf)).body).data;

    // One browser: administrator in the administration portal, student in the student portal.
    await northAdmin.agent
      .post('/api/v1/auth/login')
      .set('Origin', 'http://localhost:5174')
      .send({ email: seed.north.members.STUDENT.email, password: 'test-only fixture password', portal: 'student' });

    // The course is a draft, so the student is refused, while the administrator is served.
    const asStudent = await northAdmin.agent.get(`/api/v1/files/${file.id}`).set('Referer', 'http://localhost:5174/');
    const asAdmin = await northAdmin.agent.get(`/api/v1/files/${file.id}`).set('Referer', `${PORTAL_ORIGIN}/courses`);
    expect([asStudent.status, asAdmin.status]).toEqual([404, 200]);
  });
});

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assignmentResponseSchema, myAssignmentResponseSchema } from '../../src/contracts/index.js';
import {
  assignTeacher,
  PORTAL_ORIGIN,
  TEST_PASSWORD,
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
let teacher: SignedIn;
let student: SignedIn;
let other: SignedIn;
let homework: string;

// The smallest valid PNG: enough for the upload path; the API stores bytes as given.
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');

const upload = (as: SignedIn, path: string, bytes: Buffer, type = 'image/png', name = 'page-1.png') =>
  as.agent
    .post(`/api/v1${path}`)
    .set('Origin', PORTAL_ORIGIN)
    .set('X-CSRF-Token', as.session.csrfToken)
    .set('Content-Type', type)
    .set('X-File-Name', encodeURIComponent(name))
    .send(bytes);

beforeAll(() => {
  ctx = createTestContext();
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
  const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  const classId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: '7A' })).body.data.id as string;
  await assignTeacher(admin, seed.north, classId);
  await admin.post(`/classes/${classId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });
  const added = await admin.post('/members', { email: 'other@north.example', fullName: 'Other', role: 'STUDENT', password: TEST_PASSWORD });
  student = await signIn(ctx.app, seed.north.members.STUDENT.email);
  other = await signIn(ctx.app, 'other@north.example');
  expect(added.status).toBe(201);
  const due = new Date(Date.now() + 86_400_000).toISOString();
  homework = (await teacher.post('/assignments', { title: 'Draw the circuit', dueAt: due, maxPoints: 10, classIds: [classId] })).body.data.id;
  await teacher.patch(`/assignments/${homework}`, { status: 'PUBLISHED' });
});
afterAll(() => ctx.close());

describe('homework images', () => {
  it('lets a teacher add a picture to the homework, which the class can open', async () => {
    const added = await upload(teacher, `/assignments/${homework}/images`, PNG, 'image/png', 'circuit.png');
    expect(added.status).toBe(201);
    const image = assignmentResponseSchema.parse(added.body).data.images[0]!;
    expect(image.name).toBe('circuit.png');

    const mine = myAssignmentResponseSchema.parse((await student.post(`/student/assignments/${homework}/submission`, { text: 'Here it is' })).body).data;
    expect(mine.images).toEqual([image]);
    const opened = await student.get(`/homework-images/${image.id}`);
    expect(opened.status).toBe(200);
    expect(opened.headers['content-type']).toContain('image/png');
  });

  it("lets a student hand in photos of their pages, seen by staff but not by other students", async () => {
    const first = await upload(student, `/student/assignments/${homework}/submission/images`, PNG);
    expect(first.status).toBe(201);
    await upload(student, `/student/assignments/${homework}/submission/images`, PNG, 'image/jpeg', 'page-2.jpg');
    const mine = myAssignmentResponseSchema.parse(first.body).data;
    expect(mine.submission?.images.map((image) => image.name)).toEqual(['page-1.png']);

    const submissions = (await teacher.get(`/assignments/${homework}/submissions`)).body.data as { images: { id: string; name: string }[] }[];
    expect(submissions[0]!.images.map((image) => image.name)).toEqual(['page-1.png', 'page-2.jpg']);
    const photo = submissions[0]!.images[0]!.id;
    expect((await teacher.get(`/homework-images/${photo}`)).status).toBe(200);
    expect((await other.get(`/homework-images/${photo}`)).status).toBe(404);
    const south = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    expect((await south.get(`/homework-images/${photo}`)).status).toBe(404);

    // Removing a photo works until the work is marked.
    const removed = await student.del(`/student/assignments/${homework}/submission/images/${photo}`);
    expect(removed.status).toBe(200);
    expect(myAssignmentResponseSchema.parse(removed.body).data.submission?.images.map((image) => image.name)).toEqual(['page-2.jpg']);
  });

  it('accepts images only, and locks photos once marked', async () => {
    expect((await upload(student, `/student/assignments/${homework}/submission/images`, Buffer.from('%PDF-1.4'), 'application/pdf', 'a.pdf')).status).toBe(400);
    expect((await upload(teacher, `/assignments/${homework}/images`, Buffer.from('<svg/>'), 'image/svg+xml', 'x.svg')).status).toBe(400);

    await upload(student, `/student/assignments/${homework}/submission/images`, PNG);
    const submission = (await teacher.get(`/assignments/${homework}/submissions`)).body.data[0] as { id: string };
    expect((await teacher.post(`/submissions/${submission.id}/grade`, { points: 8 })).status).toBe(200);
    expect((await upload(student, `/student/assignments/${homework}/submission/images`, PNG)).status).toBe(409);
  });
});

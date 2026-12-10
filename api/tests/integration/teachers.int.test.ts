import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { markingQueueResponseSchema } from '../../src/contracts/index.js';
import {
  assignTeacher,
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
let admin: SignedIn;

beforeAll(() => {
  ctx = createTestContext();
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  ctx.mail.length = 0;
  seed = await seedTwoAcademies(ctx.prisma);
  admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
});
afterAll(() => ctx.close());

const tokenIn = (text: string) => /reset-password\?token=([A-Za-z0-9_-]+)/.exec(text)?.[1];

describe('inviting a teacher', () => {
  it('emails a new teacher a link to set their own password, which then signs them in', async () => {
    const added = await admin.post('/members', { email: 'new.teacher@north.example', fullName: 'Meena V', role: 'TEACHER' });
    expect(added.status).toBe(201);

    const mail = ctx.mail.find((message) => message.to === 'new.teacher@north.example');
    expect(mail?.subject).toContain('set your password');
    expect(mail?.text).toContain('http://localhost:5173/reset-password?token=');
    const token = tokenIn(mail!.text)!;

    const reset = await request(ctx.app)
      .post('/api/v1/auth/password/reset')
      .set('Origin', PORTAL_ORIGIN)
      .send({ token, newPassword: 'a password the teacher chose' });
    expect(reset.status).toBe(200);
    const teacher = await signIn(ctx.app, 'new.teacher@north.example', { password: 'a password the teacher chose' });
    expect(teacher.session.memberships[0]).toMatchObject({ role: 'TEACHER' });
  });

  it('tells someone who already has an account, without a link', async () => {
    const added = await admin.post('/members', { email: seed.south.members.TEACHER.email, fullName: 'x', role: 'TEACHER' });
    expect(added.status).toBe(201);
    const mail = ctx.mail.find((message) => message.to === seed.south.members.TEACHER.email);
    expect(mail?.subject).toContain('You have been added');
    expect(mail?.text).not.toContain('token=');
  });

  it('still accepts a password chosen by the administrator, and sends nothing then', async () => {
    const added = await admin.post('/members', { email: 'set@north.example', fullName: 'Set', role: 'TEACHER', password: 'a long enough password' });
    expect(added.status).toBe(201);
    expect(ctx.mail).toHaveLength(0);
  });
});

describe('marking queue', () => {
  it('lists written exam answers and homework waiting for a mark, oldest first, for staff only', async () => {
    const teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
    const student = await signIn(ctx.app, seed.north.members.STUDENT.email);
    const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
    const classId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: '7A' })).body.data.id as string;
    await assignTeacher(admin, seed.north, classId);
    await admin.post(`/classes/${classId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });

    // A written answer waiting to be marked.
    const question = (await teacher.post('/questions', { type: 'SHORT_TEXT', text: 'Explain inertia.', points: 4 })).body.data.id as string;
    const exam = (await teacher.post('/assessments', { title: 'Physics test', durationMinutes: 30, classIds: [classId], questionIds: [question] })).body.data.id as string;
    await teacher.patch(`/assessments/${exam}`, { status: 'PUBLISHED' });
    const attempt = (await student.post(`/student/assessments/${exam}/start`)).body.data.id as string;
    await student.post(`/student/attempts/${attempt}/answers`, { questionId: question, text: 'Objects resist change.' });
    await student.post(`/student/attempts/${attempt}/submit`);

    // Homework waiting to be marked.
    const due = new Date(Date.now() + 86_400_000).toISOString();
    const homework = (await teacher.post('/assignments', { title: 'Essay', dueAt: due, maxPoints: 10, classIds: [classId] })).body.data.id as string;
    await teacher.patch(`/assignments/${homework}`, { status: 'PUBLISHED' });
    expect((await student.post(`/student/assignments/${homework}/submission`, { text: 'My essay' })).status).toBe(200);

    const queue = markingQueueResponseSchema.parse((await teacher.get('/marking/queue')).body).data;
    expect(queue.map((item) => [item.kind, item.title, item.studentName])).toEqual([
      ['ATTEMPT', 'Physics test', 'student'],
      ['SUBMISSION', 'Essay', 'student'],
    ]);
    expect(queue[0]).toMatchObject({ id: attempt, parentId: exam });

    expect((await student.get('/marking/queue')).status).toBe(403);
    const south = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    expect(markingQueueResponseSchema.parse((await south.get('/marking/queue')).body).data).toEqual([]);
  });
});

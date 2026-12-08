import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { importResultResponseSchema } from '../../src/contracts/index.js';
import {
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
let classId: string;

beforeAll(() => {
  ctx = createTestContext();
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  ctx.mail.length = 0;
  seed = await seedTwoAcademies(ctx.prisma);
  admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  classId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'NEET 2027 A' })).body.data.id;
  await admin.post('/subjects', { name: 'Physics' });
});
afterAll(() => ctx.close());

describe('importing students', () => {
  it('adds good rows into their class, emails them a link, and reports the rest by row', async () => {
    const response = await admin.post('/members/import', {
      rows: [
        { fullName: 'Kavya R', email: 'kavya@example.org', className: 'neet 2027 a' },
        { fullName: 'Arun S', email: 'not-an-email' },
        { fullName: 'Divya M', email: 'divya@example.org', className: 'No such class' },
        { fullName: 'Kavya again', email: 'kavya@example.org' },
      ],
    });
    expect(response.status).toBe(200);
    const result = importResultResponseSchema.parse(response.body).data;
    expect(result.created).toBe(1);
    expect(result.skipped).toBe(3);
    expect(result.rows.map((row) => [row.row, row.status])).toEqual([
      [1, 'CREATED'],
      [2, 'SKIPPED'],
      [3, 'SKIPPED'],
      [4, 'SKIPPED'],
    ]);
    expect(result.rows[2]!.message).toContain('No class named');

    const member = await ctx.prisma.academyMembership.findFirstOrThrow({ where: { user: { email: 'kavya@example.org' } } });
    expect(member).toMatchObject({ academyId: seed.north.id, role: 'STUDENT' });
    expect(await ctx.prisma.classStudent.count({ where: { classGroupId: classId, studentMembershipId: member.id } })).toBe(1);
    expect(ctx.mail.find((message) => message.to === 'kavya@example.org')?.text).toContain('/reset-password?token=');
  });

  it('is for academy administrators only', async () => {
    const teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
    expect((await teacher.post('/members/import', { rows: [{ fullName: 'x', email: 'x@example.org' }] })).status).toBe(403);
  });
});

describe('importing questions', () => {
  it('adds NEET-style and numerical questions with subject and topic, and reports bad rows', async () => {
    const teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
    const response = await teacher.post('/questions/import', {
      rows: [
        { type: 'SINGLE_CHOICE', text: 'SI unit of force?', options: ['Joule', 'Newton'], correct: [1], points: 4, negativePoints: 1, subject: 'physics', topic: 'Laws of motion' },
        { type: 'NUMERIC', text: 'g in m/s²?', numericAnswer: 9.8, tolerance: 0.05, points: 4, negativePoints: 1, subject: 'Physics', topic: 'Gravitation' },
        { type: 'SINGLE_CHOICE', text: 'Missing answer', options: ['a', 'b'] },
        { type: 'SINGLE_CHOICE', text: 'Unknown subject', options: ['a', 'b'], correct: [0], subject: 'Astrology' },
      ],
    });
    expect(response.status).toBe(200);
    const result = importResultResponseSchema.parse(response.body).data;
    expect(result).toMatchObject({ created: 2, skipped: 2 });
    expect(result.rows[2]!.message).toContain('Mark the correct answer');
    expect(result.rows[3]!.message).toContain('No subject named "Astrology"');

    const stored = await ctx.prisma.question.findMany({ where: { academyId: seed.north.id }, include: { subject: true }, orderBy: { createdAt: 'asc' } });
    expect(stored.map((question) => [question.type, question.points, question.negativePoints, question.topic, question.subject?.name])).toEqual([
      ['SINGLE_CHOICE', 4, 1, 'Laws of motion', 'Physics'],
      ['NUMERIC', 4, 1, 'Gravitation', 'Physics'],
    ]);
  });
});

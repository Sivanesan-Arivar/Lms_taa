import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assessmentResponseSchema,
  assessmentResultsResponseSchema,
  attemptResponseSchema,
  questionResponseSchema,
  type Question,
} from '../../src/contracts/index.js';
import {
  assignTeacher,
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
let first: SignedIn;
let second: SignedIn;
let classId: string;
let physics: Question;
let chemistry: Question;
let numeric: Question;

beforeAll(() => {
  ctx = createTestContext();
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);

  const added = await admin.post('/members', { email: 'second@north.example', fullName: 'Second Student', role: 'STUDENT', password: TEST_PASSWORD });
  expect(added.status).toBe(201);
  const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  classId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'NEET 2027' })).body.data.id;
  await assignTeacher(admin, seed.north, classId);
  await admin.post(`/classes/${classId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });
  await admin.post(`/classes/${classId}/students`, { membershipId: added.body.data.id });
  first = await signIn(ctx.app, seed.north.members.STUDENT.email);
  second = await signIn(ctx.app, 'second@north.example');

  const phy = (await admin.post('/subjects', { name: 'Physics' })).body.data.id as string;
  const che = (await admin.post('/subjects', { name: 'Chemistry' })).body.data.id as string;
  const add = async (body: object) => {
    const response = await teacher.post('/questions', body);
    expect(response.status).toBe(201);
    return questionResponseSchema.parse(response.body).data;
  };
  physics = await add({ type: 'SINGLE_CHOICE', text: 'SI unit of force?', options: ['Joule', 'Newton', 'Watt', 'Pascal'], correct: [1], points: 4, negativePoints: 1, subjectId: phy, topic: 'Laws of motion' });
  chemistry = await add({ type: 'SINGLE_CHOICE', text: 'pH of pure water at 25 °C?', options: ['1', '7', '14', '0'], correct: [1], points: 4, negativePoints: 1, subjectId: che, topic: 'Ionic equilibrium' });
  numeric = await add({ type: 'NUMERIC', text: 'g in m/s² (one decimal)?', numericAnswer: 9.8, tolerance: 0.05, points: 4, negativePoints: 1, subjectId: phy, topic: 'Gravitation' });
});
afterAll(() => ctx.close());

async function mockTest(): Promise<string> {
  const created = await teacher.post('/assessments', {
    title: 'NEET mock 1',
    durationMinutes: 180,
    classIds: [classId],
    questionIds: [physics.id, chemistry.id, numeric.id],
  });
  const id = assessmentResponseSchema.parse(created.body).data.id;
  expect((await teacher.patch(`/assessments/${id}`, { status: 'PUBLISHED' })).status).toBe(200);
  return id;
}

async function sit(as: SignedIn, assessmentId: string, answers: { choice?: Record<string, number>; numeric?: string }) {
  const attempt = attemptResponseSchema.parse((await as.post(`/student/assessments/${assessmentId}/start`)).body).data;
  // The marking scheme is visible before answering; the key is not.
  const q = attempt.questions.find((item) => item.id === physics.id)!;
  expect(q).toMatchObject({ points: 4, negativePoints: 1, subject: 'Physics', topic: 'Laws of motion' });
  expect(q).not.toHaveProperty('correct');
  expect(attempt.questions.find((item) => item.id === numeric.id)).not.toHaveProperty('numericAnswer');

  for (const [questionId, index] of Object.entries(answers.choice ?? {})) {
    const options = attempt.questions.find((item) => item.id === questionId)!.options;
    expect((await as.post(`/student/attempts/${attempt.id}/answers`, { questionId, selected: [options[index]!.id] })).status).toBe(204);
  }
  if (answers.numeric !== undefined) {
    expect((await as.post(`/student/attempts/${attempt.id}/answers`, { questionId: numeric.id, text: answers.numeric })).status).toBe(204);
  }
  const submitted = await as.post(`/student/attempts/${attempt.id}/submit`);
  expect(submitted.status).toBe(200);
  return attemptResponseSchema.parse(submitted.body).data;
}

describe('NEET/JEE mock tests', () => {
  it('stores negative marks, topics and numerical answers on questions', () => {
    expect(physics).toMatchObject({ points: 4, negativePoints: 1, topic: 'Laws of motion', numericAnswer: null });
    expect(numeric).toMatchObject({ type: 'NUMERIC', numericAnswer: 9.8, tolerance: 0.05, options: [] });
  });

  it('refuses a numerical question without its answer', async () => {
    expect((await teacher.post('/questions', { type: 'NUMERIC', text: 'x' })).status).toBe(400);
  });

  it('marks +4 for right, -1 for wrong, 0 for blank, and ranks the class', async () => {
    const id = await mockTest();
    // First: physics right (+4), chemistry wrong (-1), numerical right (+4) = 7.
    const a = await sit(first, id, { choice: { [physics.id]: 1, [chemistry.id]: 0 }, numeric: '9.81' });
    // Second: physics right (+4), chemistry blank (0), numerical wrong (-1) = 3.
    const b = await sit(second, id, { choice: { [physics.id]: 1 }, numeric: '10' });

    expect(a.status).toBe('GRADED');
    expect(a.score).toBe(7);
    expect(a.maxScore).toBe(12);
    expect(b.score).toBe(3);
    expect(a.questions.find((item) => item.id === chemistry.id)?.awarded).toBe(-1);
    expect(a.questions.find((item) => item.id === numeric.id)?.numericAnswer).toBe(9.8);

    // The first student's own analysis, fetched again now that both have finished.
    const mine = attemptResponseSchema.parse((await first.get(`/student/attempts/${a.id}`)).body).data;
    expect(mine.analysis).toMatchObject({ rank: 1, outOf: 2, percentile: 100, correct: 2, wrong: 1, unanswered: 0 });
    expect(mine.analysis?.sections).toEqual([
      { name: 'Physics', score: 8, maxScore: 8, correct: 2, wrong: 0, unanswered: 0 },
      { name: 'Chemistry', score: -1, maxScore: 4, correct: 0, wrong: 1, unanswered: 0 },
    ]);
    expect(mine.analysis?.topics[0]).toMatchObject({ name: 'Ionic equilibrium', subject: 'Chemistry', score: -1 });

    const theirs = attemptResponseSchema.parse((await second.get(`/student/attempts/${b.id}`)).body).data;
    expect(theirs.analysis).toMatchObject({ rank: 2, outOf: 2, percentile: 50, correct: 1, wrong: 1, unanswered: 1 });

    const results = assessmentResultsResponseSchema.parse((await teacher.get(`/assessments/${id}/results`)).body).data;
    expect(results.sections).toEqual(['Physics', 'Chemistry']);
    expect(results.rows.map((row) => [row.student.fullName, row.rank, row.score, row.sectionScores])).toEqual([
      ['student', 1, 7, [8, -1]],
      ['Second Student', 2, 3, [3, 0]],
    ]);
    expect(results.average).toBe(5);
    expect(results.highest).toBe(7);
    const chem = results.topics.find((topic) => topic.name === 'Ionic equilibrium');
    expect(chem).toMatchObject({ correct: 0, wrong: 1, unanswered: 1, accuracy: 0 });
  });

  it('keeps the class results for staff only', async () => {
    const id = await mockTest();
    expect((await first.get(`/assessments/${id}/results`)).status).toBe(403);
    const south = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    expect((await south.get(`/assessments/${id}/results`)).status).toBe(404);
  });
});

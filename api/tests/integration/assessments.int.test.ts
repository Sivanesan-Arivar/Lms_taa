import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assessmentDetailResponseSchema,
  assessmentResponseSchema,
  attemptResponseSchema,
  attemptSummaryListResponseSchema,
  myAssessmentListResponseSchema,
  questionResponseSchema,
  type Attempt,
  type Question,
} from '../../src/contracts/index.js';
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
let teacher: SignedIn;
let student: SignedIn;
let southAdmin: SignedIn;
let classId: string;
let single: Question;
let multiple: Question;
let trueFalse: Question;
let written: Question;

beforeAll(() => {
  ctx = createTestContext();
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
  student = await signIn(ctx.app, seed.north.members.STUDENT.email);
  southAdmin = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);

  const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  classId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'Grade 7A' })).body.data.id;
  await assignTeacher(admin, seed.north, classId);
  await admin.post(`/classes/${classId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });

  single = await addQuestion({ type: 'SINGLE_CHOICE', text: '2 + 2 = ?', options: ['3', '4', '5'], correct: [1], points: 2 });
  multiple = await addQuestion({ type: 'MULTIPLE_CHOICE', text: 'Even numbers?', options: ['2', '3', '4'], correct: [0, 2], points: 3 });
  trueFalse = await addQuestion({ type: 'TRUE_FALSE', text: 'Zero is even.', correct: [0] });
  written = await addQuestion({ type: 'SHORT_TEXT', text: 'Explain what a variable is.', points: 4 });
});
afterAll(() => ctx.close());

async function addQuestion(body: object): Promise<Question> {
  const response = await teacher.post('/questions', body);
  expect(response.status).toBe(201);
  return questionResponseSchema.parse(response.body).data;
}

async function publishedAssessment(questions: Question[], extra: object = {}) {
  const created = await teacher.post('/assessments', {
    title: 'Unit 1 quiz',
    durationMinutes: 30,
    classIds: [classId],
    questionIds: questions.map((question) => question.id),
    ...extra,
  });
  expect(created.status).toBe(201);
  const id = assessmentResponseSchema.parse(created.body).data.id;
  expect((await teacher.patch(`/assessments/${id}`, { status: 'PUBLISHED' })).status).toBe(200);
  return id;
}

async function start(as: SignedIn, assessmentId: string): Promise<Attempt> {
  const response = await as.post(`/student/assessments/${assessmentId}/start`);
  expect([200, 201]).toContain(response.status);
  return attemptResponseSchema.parse(response.body).data;
}

describe('question bank', () => {
  it('stores the answer key and validates it', async () => {
    expect(single.options.map((option) => option.text)).toEqual(['3', '4', '5']);
    expect(single.correct).toEqual([single.options[1]!.id]);
    expect(trueFalse.correct).toEqual(['true']);
    expect(written.options).toEqual([]);

    expect((await teacher.post('/questions', { type: 'SINGLE_CHOICE', text: 'x', options: ['a'], correct: [0] })).status).toBe(400);
    expect((await teacher.post('/questions', { type: 'SINGLE_CHOICE', text: 'x', options: ['a', 'b'], correct: [0, 1] })).status).toBe(400);
    expect((await teacher.post('/questions', { type: 'MULTIPLE_CHOICE', text: 'x', options: ['a', 'b'], correct: [] })).status).toBe(400);
    expect((await teacher.post('/questions', { type: 'SINGLE_CHOICE', text: 'x', options: ['a', 'b'], correct: [5] })).status).toBe(400);
  });

  it('is closed to students and to other academies', async () => {
    expect((await student.get('/questions')).status).toBe(403);
    expect((await student.post('/questions', { type: 'SHORT_TEXT', text: 'x' })).status).toBe(403);
    expect((await southAdmin.get('/questions')).body.data).toEqual([]);
    expect((await southAdmin.patch(`/questions/${single.id}`, { type: 'SHORT_TEXT', text: 'taken' })).status).toBe(404);
    expect((await southAdmin.del(`/questions/${single.id}`)).status).toBe(404);
    // Another academy cannot put a north question in its own assessment.
    const stolen = await southAdmin.post('/assessments', { title: 'x', durationMinutes: 10, questionIds: [single.id] });
    expect(stolen.status).toBe(404);
  });

  it('locks a question once a published assessment uses it', async () => {
    await publishedAssessment([single]);
    expect((await teacher.patch(`/questions/${single.id}`, { type: 'SHORT_TEXT', text: 'changed' })).status).toBe(409);
    expect((await teacher.del(`/questions/${single.id}`)).status).toBe(409);
    expect((await teacher.del(`/questions/${written.id}`)).status).toBe(204);
  });
});

describe('assessments', () => {
  it('cannot be published without questions, and needs a sensible window', async () => {
    const empty = await teacher.post('/assessments', { title: 'Empty', durationMinutes: 10 });
    expect((await teacher.patch(`/assessments/${empty.body.data.id}`, { status: 'PUBLISHED' })).status).toBe(400);
    const backwards = await teacher.post('/assessments', {
      title: 'Backwards',
      durationMinutes: 10,
      opensAt: '2027-01-02T09:00:00Z',
      closesAt: '2027-01-01T09:00:00Z',
    });
    expect(backwards.status).toBe(400);
  });

  it('shows staff the questions in order with their total', async () => {
    const id = await publishedAssessment([multiple, single]);
    const detail = assessmentDetailResponseSchema.parse((await teacher.get(`/assessments/${id}`)).body).data;
    expect(detail.questions.map((question) => question.id)).toEqual([multiple.id, single.id]);
    expect(detail.totalPoints).toBe(5);
    expect((await southAdmin.get(`/assessments/${id}`)).status).toBe(404);
    expect((await southAdmin.get(`/assessments/${id}/attempts`)).status).toBe(404);
  });
});

describe('sitting an assessment', () => {
  it('never shows the answer key while the attempt is open', async () => {
    const id = await publishedAssessment([single, multiple]);
    const list = myAssessmentListResponseSchema.parse((await student.get('/student/assessments')).body).data;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ state: 'OPEN', attempt: null, questionCount: 2, totalPoints: 5 });

    const attempt = await start(student, id);
    expect(attempt.status).toBe('IN_PROGRESS');
    expect(JSON.stringify(attempt)).not.toContain('"correct"');
    expect(JSON.stringify(attempt)).not.toContain('"awarded"');
    const minutes = (Date.parse(attempt.deadlineAt) - Date.parse(attempt.startedAt)) / 60_000;
    expect(Math.round(minutes)).toBe(30);

    // Starting again resumes the same attempt with the same deadline.
    const again = await start(student, id);
    expect([again.id, again.deadlineAt]).toEqual([attempt.id, attempt.deadlineAt]);
  });

  it('marks choice questions on hand-in and waits for a teacher on written answers', async () => {
    const id = await publishedAssessment([single, multiple, trueFalse, written]);
    const attempt = await start(student, id);
    const answer = (body: object) => student.post(`/student/attempts/${attempt.id}/answers`, body);

    expect((await answer({ questionId: single.id, selected: [single.correct[0]] })).status).toBe(204);
    // Only one of the two correct options: no points.
    expect((await answer({ questionId: multiple.id, selected: [multiple.correct[0]] })).status).toBe(204);
    expect((await answer({ questionId: trueFalse.id, selected: ['true'] })).status).toBe(204);
    expect((await answer({ questionId: written.id, text: 'A letter that stands for a number.' })).status).toBe(204);
    // Invalid answers are refused.
    expect((await answer({ questionId: single.id, selected: ['nope'] })).status).toBe(400);
    expect((await answer({ questionId: single.id, selected: single.options.map((o) => o.id) })).status).toBe(400);

    const handedIn = attemptResponseSchema.parse((await student.post(`/student/attempts/${attempt.id}/submit`)).body).data;
    expect(handedIn.status).toBe('SUBMITTED');
    expect(handedIn.score).toBeNull();
    expect(JSON.stringify(handedIn)).not.toContain('"correct"');
    // No more answers after handing in.
    expect((await answer({ questionId: trueFalse.id, selected: ['false'] })).status).toBe(409);

    // The teacher sees it waiting, marks the written answer, and the total appears.
    const waiting = attemptSummaryListResponseSchema.parse((await teacher.get(`/assessments/${id}/attempts`)).body).data;
    expect(waiting).toHaveLength(1);
    expect(waiting[0]!.status).toBe('SUBMITTED');
    expect((await teacher.get(`/assessments/${id}`)).body.data.toGradeCount).toBe(1);

    const grade = (body: object) => teacher.post(`/attempts/${attempt.id}/grades`, body);
    expect((await grade({ grades: [{ questionId: written.id, awarded: 5 }] })).status).toBe(400);
    expect((await grade({ grades: [{ questionId: single.id, awarded: 0 }] })).status).toBe(400);
    const graded = attemptResponseSchema.parse((await grade({ grades: [{ questionId: written.id, awarded: 3 }] })).body).data;
    expect(graded.status).toBe('GRADED');
    // 2 (single) + 0 (multiple) + 1 (true/false) + 3 (written)
    expect(graded.score).toBe(6);
    expect(graded.maxScore).toBe(10);

    // Now the student sees the marks and the answer key.
    const result = attemptResponseSchema.parse((await student.get(`/student/attempts/${attempt.id}`)).body).data;
    expect(result.score).toBe(6);
    expect(result.questions.find((q) => q.id === multiple.id)).toMatchObject({ awarded: 0, correct: multiple.correct });

    // The assessment is now fixed.
    expect((await teacher.patch(`/assessments/${id}`, { questionIds: [single.id] })).status).toBe(409);
    expect((await teacher.patch(`/assessments/${id}`, { status: 'DRAFT' })).status).toBe(409);
    expect((await teacher.del(`/assessments/${id}`)).status).toBe(409);
  });

  it('refuses answers after the deadline and hands the attempt in automatically', async () => {
    const id = await publishedAssessment([single, trueFalse]);
    const attempt = await start(student, id);
    await student.post(`/student/attempts/${attempt.id}/answers`, { questionId: single.id, selected: [single.correct[0]] });

    // Move the deadline into the past, as if the time had run out.
    await ctx.prisma.attempt.update({ where: { id: attempt.id }, data: { deadlineAt: new Date(Date.now() - 60_000) } });

    const late = await student.post(`/student/attempts/${attempt.id}/answers`, { questionId: trueFalse.id, selected: ['true'] });
    expect(late.status).toBe(409);

    const closed = attemptResponseSchema.parse((await student.get(`/student/attempts/${attempt.id}`)).body).data;
    expect(closed.status).toBe('GRADED');
    // The answer saved in time counts; the late one does not.
    expect(closed.score).toBe(2);
    expect(closed.questions.find((q) => q.id === trueFalse.id)?.awarded).toBe(0);
  });

  it('closes an abandoned attempt when the teacher opens the list', async () => {
    const id = await publishedAssessment([single]);
    const attempt = await start(student, id);
    await ctx.prisma.attempt.update({ where: { id: attempt.id }, data: { deadlineAt: new Date(Date.now() - 60_000) } });
    const list = attemptSummaryListResponseSchema.parse((await teacher.get(`/assessments/${id}/attempts`)).body).data;
    expect(list[0]).toMatchObject({ status: 'GRADED', score: 0 });
  });

  it('respects the opening window and class assignment', async () => {
    const future = await publishedAssessment([single], { opensAt: new Date(Date.now() + 3_600_000).toISOString() });
    const past = await publishedAssessment([single], { closesAt: new Date(Date.now() - 3_600_000).toISOString() });
    const otherClass = await publishedAssessment([single], { classIds: [] });

    expect((await student.post(`/student/assessments/${future}/start`)).status).toBe(409);
    expect((await student.post(`/student/assessments/${past}/start`)).status).toBe(409);
    expect((await student.post(`/student/assessments/${otherClass}/start`)).status).toBe(404);
    const states = myAssessmentListResponseSchema.parse((await student.get('/student/assessments')).body).data;
    expect(states.map((item) => item.state).sort()).toEqual(['CLOSED', 'UPCOMING']);
  });

  it('keeps attempts private to their student and their academy', async () => {
    const id = await publishedAssessment([single]);
    const attempt = await start(student, id);

    // A classmate in the same academy cannot open or hand in someone else's attempt.
    const classmate = await createUser(ctx.prisma, 'classmate@north.example');
    await ctx.prisma.academyMembership.create({
      data: { academyId: seed.north.id, userId: classmate.id, role: 'STUDENT' },
    });
    const second = await signIn(ctx.app, 'classmate@north.example');
    expect((await second.get(`/student/attempts/${attempt.id}`)).status).toBe(404);
    expect((await second.post(`/student/attempts/${attempt.id}/submit`)).status).toBe(404);
    expect((await second.post(`/student/attempts/${attempt.id}/answers`, { questionId: single.id, selected: [] })).status).toBe(404);

    const southStudent = await signIn(ctx.app, seed.south.members.STUDENT.email);
    expect((await southStudent.get(`/student/attempts/${attempt.id}`)).status).toBe(404);
    expect((await southStudent.post(`/student/assessments/${id}/start`)).status).toBe(404);
    expect((await southAdmin.get(`/attempts/${attempt.id}`)).status).toBe(404);
    expect((await southAdmin.post(`/attempts/${attempt.id}/grades`, { grades: [{ questionId: single.id, awarded: 0 }] })).status).toBe(404);
    // Students cannot reach the staff view of an attempt, which carries the answer key.
    expect((await student.get(`/attempts/${attempt.id}`)).status).toBe(403);
    expect((await student.get(`/assessments/${id}`)).status).toBe(403);
  });
});

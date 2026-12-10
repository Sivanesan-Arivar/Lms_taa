import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  attemptResponseSchema,
  practiceAnswerResponseSchema,
  practiceCatalogResponseSchema,
  practiceSessionResponseSchema,
  questionResponseSchema,
  weakTopicListResponseSchema,
  type Question,
} from '../../src/contracts/index.js';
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
let teacher: SignedIn;
let student: SignedIn;
let classId: string;
let physicsId: string;
let choice: Question;
let numeric: Question;
let written: Question;
let chemistry: Question;

/** The smallest valid PNG: one transparent pixel. */
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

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
  await assignTeacher(admin, seed.north, classId);
  await admin.post(`/classes/${classId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });
  physicsId = (await admin.post('/subjects', { name: 'Physics' })).body.data.id;
  const chemistryId = (await admin.post('/subjects', { name: 'Chemistry' })).body.data.id;

  const add = async (body: object) => {
    const response = await teacher.post('/questions', body);
    expect(response.status).toBe(201);
    return questionResponseSchema.parse(response.body).data;
  };
  choice = await add({ type: 'SINGLE_CHOICE', text: 'SI unit of force?', options: ['Joule', 'Newton'], correct: [1], subjectId: physicsId, topic: 'Kinematics', practice: true });
  numeric = await add({ type: 'NUMERIC', text: 'g in m/s²?', numericAnswer: 9.8, tolerance: 0.05, subjectId: physicsId, topic: 'Kinematics', practice: true });
  written = await add({ type: 'SHORT_TEXT', text: 'Explain inertia.', subjectId: physicsId, topic: 'Kinematics', practice: true });
  chemistry = await add({ type: 'SINGLE_CHOICE', text: 'pH of pure water?', options: ['7', '1'], correct: [0], subjectId: chemistryId, topic: 'Equilibrium' });
});
afterAll(() => ctx.close());

const put = (as: SignedIn, path: string, body: object) =>
  as.agent.put(`/api/v1${path}`).set('Origin', PORTAL_ORIGIN).set('X-CSRF-Token', as.session.csrfToken).send(body);

/** Uploads a picture the way the admin portal does: the body is the image. */
const putImage = (as: SignedIn, questionId: string, bytes = png, type = 'image/png') =>
  as.agent
    .put(`/api/v1/questions/${questionId}/image`)
    .set('Origin', PORTAL_ORIGIN)
    .set('X-CSRF-Token', as.session.csrfToken)
    .set('Content-Type', type)
    .set('X-File-Name', 'diagram.png')
    .send(bytes);

async function publishTest(questionIds: string[]) {
  const created = await teacher.post('/assessments', { title: 'Weekly test', durationMinutes: 30, classIds: [classId], questionIds });
  expect((await teacher.patch(`/assessments/${created.body.data.id}`, { status: 'PUBLISHED' })).status).toBe(200);
  return created.body.data.id as string;
}

describe('practice mode', () => {
  it('lists only practice questions the computer can check, by subject and topic', async () => {
    expect(choice.practice).toBe(true);
    expect(chemistry.practice).toBe(false);
    const catalog = practiceCatalogResponseSchema.parse((await student.get('/student/practice')).body).data;
    expect(catalog.subjects).toEqual([
      { id: physicsId, name: 'Physics', questionCount: 2, topics: [{ name: 'Kinematics', questionCount: 2 }] },
    ]);
    expect(written.practice).toBe(true); // ticked, but a written answer needs a teacher, so it is left out.
  });

  it('hands out questions without answers and checks each answer on the spot', async () => {
    const session = await student.post('/student/practice/session', { subjectId: physicsId, topic: 'Kinematics', count: 10 });
    expect(session.status).toBe(200);
    const questions = practiceSessionResponseSchema.parse(session.body).data.questions;
    expect(questions.map((question) => question.id).sort()).toEqual([choice.id, numeric.id].sort());
    for (const question of session.body.data.questions) {
      expect(question).not.toHaveProperty('correct');
      expect(question).not.toHaveProperty('numericAnswer');
    }

    const wrong = await student.post('/student/practice/answers', { questionId: choice.id, selected: ['o1'] });
    expect(practiceAnswerResponseSchema.parse(wrong.body).data).toEqual({
      correct: false,
      correctOptionIds: ['o2'],
      numericAnswer: null,
      tolerance: 0,
    });
    const right = await student.post('/student/practice/answers', { questionId: numeric.id, text: '9,81' });
    expect(right.body.data).toMatchObject({ correct: true, numericAnswer: 9.8 });
    expect(await ctx.prisma.practiceAnswer.count()).toBe(2);
  });

  it('refuses blank answers, unknown choices, questions not open for practice and staff', async () => {
    expect((await student.post('/student/practice/answers', { questionId: choice.id, selected: [] })).status).toBe(400);
    expect((await student.post('/student/practice/answers', { questionId: choice.id, selected: ['o9'] })).status).toBe(400);
    expect((await student.post('/student/practice/answers', { questionId: chemistry.id, selected: ['o1'] })).status).toBe(404);
    expect((await student.post('/student/practice/answers', { questionId: written.id, text: 'x' })).status).toBe(404);
    expect((await student.post('/student/practice/session', { topic: 'Nothing here' })).status).toBe(404);
    expect((await teacher.get('/student/practice')).status).toBe(403);
    expect(await ctx.prisma.practiceAnswer.count()).toBe(0);
  });

  it('lets staff open a question for practice even while a published test uses it', async () => {
    await publishTest([chemistry.id]);
    expect((await teacher.patch(`/questions/${chemistry.id}`, { type: 'SINGLE_CHOICE', text: 'x', options: ['a', 'b'], correct: [0] })).status).toBe(409);
    const opened = await put(teacher, `/questions/${chemistry.id}/practice`, { practice: true });
    expect(opened.status).toBe(200);
    expect(opened.body.data).toMatchObject({ practice: true, locked: true });
    const catalog = practiceCatalogResponseSchema.parse((await student.get('/student/practice')).body).data;
    expect(catalog.subjects.map((subject) => subject.name)).toEqual(['Chemistry', 'Physics']);
    expect((await put(student, `/questions/${chemistry.id}/practice`, { practice: false })).status).toBe(403);
  });

  it('keeps each academy to its own questions', async () => {
    const south = await signIn(ctx.app, seed.south.members.STUDENT.email);
    expect(practiceCatalogResponseSchema.parse((await south.get('/student/practice')).body).data.subjects).toEqual([]);
    expect((await south.post('/student/practice/answers', { questionId: choice.id, selected: ['o2'] })).status).toBe(404);
    const southTeacher = await signIn(ctx.app, seed.south.members.TEACHER.email);
    expect((await put(southTeacher, `/questions/${choice.id}/practice`, { practice: false })).status).toBe(404);
  });
});

describe('weak-topic revision list', () => {
  it('adds up marked tests and practice per topic, weakest first', async () => {
    const testId = await publishTest([chemistry.id]);
    const attempt = attemptResponseSchema.parse((await student.post(`/student/assessments/${testId}/start`)).body).data;
    const wrongChoice = attempt.questions[0]!.options[1]!.id;
    await student.post(`/student/attempts/${attempt.id}/answers`, { questionId: chemistry.id, selected: [wrongChoice] });
    await student.post(`/student/attempts/${attempt.id}/submit`);
    await student.post('/student/practice/answers', { questionId: choice.id, selected: ['o2'] });
    await student.post('/student/practice/answers', { questionId: numeric.id, text: '3' });
    await student.post('/student/practice/answers', { questionId: numeric.id, text: '9.8' });

    const topics = weakTopicListResponseSchema.parse((await student.get('/student/weak-topics')).body).data;
    expect(topics).toEqual([
      { subjectId: expect.any(String), subject: 'Chemistry', topic: 'Equilibrium', answered: 1, correct: 0, accuracy: 0, fromTests: 1, fromPractice: 0, practiceQuestions: 0, weak: true },
      { subjectId: physicsId, subject: 'Physics', topic: 'Kinematics', answered: 3, correct: 2, accuracy: 66.7, fromTests: 0, fromPractice: 3, practiceQuestions: 2, weak: false },
    ]);
  });

  it('is shown to a linked parent and to staff, and to no one else', async () => {
    await student.post('/student/practice/answers', { questionId: choice.id, selected: ['o1'] });
    const me = seed.north.members.STUDENT.membershipId;
    const guardian = await signIn(ctx.app, seed.north.members.GUARDIAN.email);
    expect((await guardian.get(`/guardian/children/${me}/weak-topics`)).status).toBe(404);
    await admin.post('/guardian-links', { guardianMembershipId: seed.north.members.GUARDIAN.membershipId, studentMembershipId: me, relationship: 'Parent' });
    const seen = weakTopicListResponseSchema.parse((await guardian.get(`/guardian/children/${me}/weak-topics`)).body).data;
    expect(seen.map((topic) => [topic.topic, topic.weak])).toEqual([['Kinematics', true]]);

    expect((await teacher.get(`/students/${me}/weak-topics`)).status).toBe(200);
    expect((await student.get(`/students/${me}/weak-topics`)).status).toBe(403);
    const southTeacher = await signIn(ctx.app, seed.south.members.TEACHER.email);
    expect((await southTeacher.get(`/students/${me}/weak-topics`)).status).toBe(404);
  });
});

describe('pictures in questions', () => {
  it('adds, serves, replaces and removes a picture', async () => {
    const added = await putImage(teacher, choice.id);
    expect(added.status).toBe(200);
    const path = questionResponseSchema.parse(added.body).data.image;
    expect(path).toMatch(new RegExp(`^/questions/${choice.id}/image\\?v=`));
    const served = await teacher.get(path!);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/png');

    const replaced = await putImage(teacher, choice.id);
    expect(replaced.body.data.image).not.toBe(path);
    expect((await teacher.del(`/questions/${choice.id}/image`)).body.data.image).toBeNull();
    expect((await teacher.get(`/questions/${choice.id}/image`)).status).toBe(404);
  });

  it('shows a student the picture only once they may see the question', async () => {
    await putImage(teacher, choice.id);
    await putImage(teacher, chemistry.id);
    // A practice question: at any time.
    expect((await student.get(`/questions/${choice.id}/image`)).status).toBe(200);
    const practice = practiceSessionResponseSchema.parse((await student.post('/student/practice/session', { subjectId: physicsId })).body).data;
    expect(practice.questions.find((question) => question.id === choice.id)?.image).toMatch(/^\/questions\//);

    // A test question: not before the student has started the test.
    expect((await student.get(`/questions/${chemistry.id}/image`)).status).toBe(404);
    const testId = await publishTest([chemistry.id]);
    const attempt = attemptResponseSchema.parse((await student.post(`/student/assessments/${testId}/start`)).body).data;
    expect(attempt.questions[0]!.image).toMatch(/^\/questions\//);
    expect((await student.get(`/questions/${chemistry.id}/image`)).status).toBe(200);
  });

  it('refuses other file types, students, a question in a published test and other academies', async () => {
    expect((await putImage(teacher, choice.id, Buffer.from('<svg/>'), 'image/svg+xml')).status).toBe(400);
    expect((await putImage(student, choice.id)).status).toBe(403);
    await publishTest([chemistry.id]);
    expect((await putImage(teacher, chemistry.id)).status).toBe(409);

    await putImage(teacher, choice.id);
    const southTeacher = await signIn(ctx.app, seed.south.members.TEACHER.email);
    expect((await southTeacher.get(`/questions/${choice.id}/image`)).status).toBe(404);
    expect((await putImage(southTeacher, choice.id)).status).toBe(404);
  });

  it('deletes the picture with its question', async () => {
    await putImage(teacher, choice.id);
    expect((await teacher.del(`/questions/${choice.id}`)).status).toBe(204);
    expect(await ctx.prisma.question.count({ where: { id: choice.id } })).toBe(0);
  });
});

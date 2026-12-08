import { Prisma, type PrismaClient } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  ERROR_CODES,
  assessmentInputSchema,
  assessmentUpdateSchema,
  gradeAttemptRequestSchema,
  paginationQuerySchema,
  questionInputSchema,
  saveAnswerRequestSchema,
  type Assessment,
  type AssessmentDetail,
  type Attempt,
  type AttemptQuestion,
  type AttemptSummary,
  type MembershipRole,
  type MyAssessment,
  type Question,
  type QuestionInput,
} from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import { forAcademy, type TenantClient } from '../../lib/tenant.js';
import { requireRole, type AuthContext, type AuthMembership } from '../../middleware/auth.js';

const STAFF: MembershipRole[] = ['ACADEMY_ADMIN', 'TEACHER'];
const idParam = z.object({ id: z.uuid() });
/** Allowance for network delay when an answer or a hand-in arrives right at the deadline. */
const GRACE_MS = 5_000;

const notFound = (what: string) => new AppError(404, ERROR_CODES.NOT_FOUND, `${what} not found`);
const invalid = (message: string) => new AppError(400, ERROR_CODES.VALIDATION, message);
const conflict = (message: string) => new AppError(409, ERROR_CODES.CONFLICT, message);

interface Option {
  id: string;
  text: string;
}
interface ResponseValue {
  selected?: string[];
  text?: string;
}
const asOptions = (value: Prisma.JsonValue): Option[] => (Array.isArray(value) ? (value as unknown as Option[]) : []);
const asIds = (value: Prisma.JsonValue): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const asResponse = (value: Prisma.JsonValue): ResponseValue =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as ResponseValue) : {};
const json = (value: unknown) => value as Prisma.InputJsonValue;

/** Turns the submitted choices into stored options and the ids of the correct ones. */
function buildAnswerKey(input: QuestionInput): { options: Option[]; correct: string[] } {
  if (input.type === 'SHORT_TEXT') return { options: [], correct: [] };

  const options: Option[] =
    input.type === 'TRUE_FALSE'
      ? [
          { id: 'true', text: 'True' },
          { id: 'false', text: 'False' },
        ]
      : (input.options ?? []).map((text, index) => ({ id: `o${index + 1}`, text }));
  if (options.length < 2) throw invalid('Give at least two answer choices');

  const picked = [...new Set(input.correct ?? [])];
  if (picked.some((index) => index >= options.length)) throw invalid('A correct answer points at a missing choice');
  if (picked.length === 0) throw invalid('Mark the correct answer');
  if (input.type !== 'MULTIPLE_CHOICE' && picked.length !== 1) throw invalid('Mark exactly one correct answer');

  return { options, correct: picked.map((index) => options[index]!.id) };
}

/** True when the selection is exactly the set of correct options. */
function isCorrect(selected: string[] | undefined, correct: string[]): boolean {
  const chosen = new Set(selected ?? []);
  return chosen.size === correct.length && correct.every((id) => chosen.has(id));
}

const questionInclude = {
  subject: true,
  assessments: { where: { assessment: { status: 'PUBLISHED' } }, take: 1 },
} satisfies Prisma.QuestionInclude;
type QuestionRow = Prisma.QuestionGetPayload<{ include: typeof questionInclude }>;

const toQuestion = (row: QuestionRow, points = row.points): Question => ({
  id: row.id,
  type: row.type,
  text: row.text,
  subject: row.subject ? { id: row.subject.id, name: row.subject.name } : null,
  points,
  options: asOptions(row.options),
  correct: asIds(row.correct),
  locked: row.assessments.length > 0,
});

const assessmentInclude = {
  classes: { include: { classGroup: true } },
  questions: { orderBy: { position: 'asc' }, include: { question: { include: questionInclude } } },
  _count: { select: { attempts: true } },
} satisfies Prisma.AssessmentInclude;
type AssessmentRow = Prisma.AssessmentGetPayload<{ include: typeof assessmentInclude }>;

const iso = (value: Date | null) => (value ? value.toISOString() : null);

const toAssessment = (row: AssessmentRow, toGradeCount: number): Assessment => ({
  id: row.id,
  title: row.title,
  instructions: row.instructions,
  durationMinutes: row.durationMinutes,
  opensAt: iso(row.opensAt),
  closesAt: iso(row.closesAt),
  status: row.status,
  classes: row.classes.map((link) => ({ id: link.classGroup.id, name: link.classGroup.name })),
  questionCount: row.questions.length,
  totalPoints: row.questions.reduce((sum, link) => sum + link.points, 0),
  attemptCount: row._count.attempts,
  toGradeCount,
});

const attemptInclude = {
  assessment: { include: { questions: { orderBy: { position: 'asc' }, include: { question: true } } } },
  answers: true,
  student: { include: { user: true } },
} satisfies Prisma.AttemptInclude;
type AttemptRow = Prisma.AttemptGetPayload<{ include: typeof attemptInclude }>;

/** `reveal` adds the correct answers and the marks; never set it for an attempt still being sat. */
function toAttempt(row: AttemptRow, reveal: boolean): Attempt {
  const answers = new Map(row.answers.map((answer) => [answer.questionId, answer]));
  const questions: AttemptQuestion[] = row.assessment.questions.map((link) => {
    const answer = answers.get(link.questionId);
    return {
      id: link.questionId,
      type: link.question.type,
      text: link.question.text,
      options: asOptions(link.question.options),
      points: link.points,
      response: answer ? asResponse(answer.response) : null,
      ...(reveal ? { correct: asIds(link.question.correct), awarded: answer?.awarded ?? null } : {}),
    };
  });
  return {
    id: row.id,
    assessment: { id: row.assessment.id, title: row.assessment.title, instructions: row.assessment.instructions },
    student: { membershipId: row.student.id, fullName: row.student.user.fullName, email: row.student.user.email },
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    deadlineAt: row.deadlineAt.toISOString(),
    serverNow: new Date().toISOString(),
    submittedAt: iso(row.submittedAt),
    score: reveal ? row.score : null,
    maxScore: row.maxScore,
    questions,
  };
}

/** Published assessments assigned to a class the student is in. */
const visibleTo = (studentMembershipId: string): Prisma.AssessmentWhereInput => ({
  status: 'PUBLISHED',
  classes: { some: { classGroup: { students: { some: { studentMembershipId } } } } },
});

function stateOf(row: { opensAt: Date | null; closesAt: Date | null }, now: Date): MyAssessment['state'] {
  if (row.opensAt && now < row.opensAt) return 'UPCOMING';
  if (row.closesAt && now >= row.closesAt) return 'CLOSED';
  return 'OPEN';
}

export function assessmentsRouter({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();

  type Scoped = AuthContext & { membership: AuthMembership };
  /** Every query below goes through this: the academy comes from the session only. */
  const scope = (auth: Scoped): TenantClient => forAcademy(prisma, auth.membership.academyId);

  const audit = (req: Request, auth: Scoped, action: string, entityType: string, entityId: string) =>
    recordAudit(prisma, {
      academyId: auth.membership.academyId,
      actorUserId: auth.user.id,
      action,
      entityType,
      entityId,
      ip: req.ip,
    });

  // ------------------------------------------------------------------ question bank
  async function loadQuestion(db: TenantClient, id: string) {
    const row = await db.question.findFirst({ where: { id }, include: questionInclude });
    if (!row) throw notFound('Question');
    return row;
  }

  async function checkSubject(db: TenantClient, subjectId?: string | null) {
    if (subjectId && !(await db.subject.findFirst({ where: { id: subjectId } }))) throw notFound('Subject');
  }

  router.get('/questions', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const [rows, total] = await Promise.all([
      db.question.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: questionInclude,
      }),
      db.question.count(),
    ]);
    res.json({ data: rows.map((row) => toQuestion(row)), meta: { page, pageSize, total } });
  });

  router.post('/questions', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = questionInputSchema.parse(req.body);
    const db = scope(auth);
    await checkSubject(db, input.subjectId);
    const key = buildAnswerKey(input);
    const created = await db.question.create({
      data: {
        academyId: auth.membership.academyId,
        type: input.type,
        text: input.text,
        subjectId: input.subjectId ?? null,
        points: input.points ?? 1,
        options: json(key.options),
        correct: json(key.correct),
      },
    });
    await audit(req, auth, 'question.created', 'Question', created.id);
    res.status(201).json({ data: toQuestion(await loadQuestion(db, created.id)) });
  });

  router.patch('/questions/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = questionInputSchema.parse(req.body);
    const db = scope(auth);
    const existing = await loadQuestion(db, id);
    if (existing.assessments.length > 0) {
      throw conflict('This question is used in a published assessment and cannot be changed');
    }
    await checkSubject(db, input.subjectId);
    const key = buildAnswerKey(input);
    await db.question.updateMany({
      where: { id },
      data: {
        type: input.type,
        text: input.text,
        subjectId: input.subjectId ?? null,
        points: input.points ?? existing.points,
        options: json(key.options),
        correct: json(key.correct),
      },
    });
    await audit(req, auth, 'question.updated', 'Question', id);
    res.json({ data: toQuestion(await loadQuestion(db, id)) });
  });

  router.delete('/questions/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    await loadQuestion(db, id);
    if ((await db.assessmentQuestion.count({ where: { questionId: id } })) > 0) {
      throw conflict('This question is used in an assessment and cannot be deleted');
    }
    await db.question.deleteMany({ where: { id } });
    await audit(req, auth, 'question.deleted', 'Question', id);
    res.status(204).end();
  });

  // ------------------------------------------------------------------ assessments (staff)
  async function loadAssessment(db: TenantClient, id: string, where: Prisma.AssessmentWhereInput = {}) {
    const row = await db.assessment.findFirst({ where: { ...where, id }, include: assessmentInclude });
    if (!row) throw notFound('Assessment');
    return row;
  }

  async function toGradeCounts(db: TenantClient, ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const groups = await db.attempt.groupBy({
      by: ['assessmentId'],
      where: { assessmentId: { in: ids }, status: 'SUBMITTED' },
      _count: { _all: true },
    });
    return new Map(groups.map((group) => [group.assessmentId, group._count._all]));
  }

  async function summarise(db: TenantClient, row: AssessmentRow): Promise<Assessment> {
    return toAssessment(row, (await toGradeCounts(db, [row.id])).get(row.id) ?? 0);
  }

  async function setClasses(db: TenantClient, academyId: string, assessmentId: string, classIds: string[]) {
    const ids = [...new Set(classIds)];
    if (ids.length > 0 && (await db.classGroup.count({ where: { id: { in: ids } } })) !== ids.length) {
      throw notFound('Class');
    }
    await db.assessmentClass.deleteMany({ where: { assessmentId } });
    if (ids.length > 0) {
      await db.assessmentClass.createMany({
        data: ids.map((classGroupId) => ({ academyId, assessmentId, classGroupId })),
      });
    }
  }

  async function setQuestions(db: TenantClient, academyId: string, assessmentId: string, questionIds: string[]) {
    const ids = [...new Set(questionIds)];
    const found = ids.length > 0 ? await db.question.findMany({ where: { id: { in: ids } } }) : [];
    if (found.length !== ids.length) throw notFound('Question');
    const pointsOf = new Map(found.map((question) => [question.id, question.points]));
    await db.assessmentQuestion.deleteMany({ where: { assessmentId } });
    if (ids.length > 0) {
      await db.assessmentQuestion.createMany({
        data: ids.map((questionId, index) => ({
          academyId,
          assessmentId,
          questionId,
          position: index + 1,
          points: pointsOf.get(questionId) ?? 1,
        })),
      });
    }
  }

  function checkWindow(opensAt: Date | null, closesAt: Date | null) {
    if (opensAt && closesAt && closesAt <= opensAt) throw invalid('The closing time must be after the opening time');
  }
  const toInstant = (value: string | null | undefined) =>
    value === undefined ? undefined : value === null ? null : new Date(value);

  router.get('/assessments', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const [rows, total] = await Promise.all([
      db.assessment.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: assessmentInclude,
      }),
      db.assessment.count(),
    ]);
    const counts = await toGradeCounts(db, rows.map((row) => row.id));
    res.json({
      data: rows.map((row) => toAssessment(row, counts.get(row.id) ?? 0)),
      meta: { page, pageSize, total },
    });
  });

  router.post('/assessments', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = assessmentInputSchema.parse(req.body);
    const db = scope(auth);
    const academyId = auth.membership.academyId;
    const opensAt = toInstant(input.opensAt) ?? null;
    const closesAt = toInstant(input.closesAt) ?? null;
    checkWindow(opensAt, closesAt);

    const created = await db.assessment.create({
      data: {
        academyId,
        title: input.title,
        instructions: input.instructions ?? '',
        durationMinutes: input.durationMinutes,
        opensAt,
        closesAt,
      },
    });
    try {
      if (input.classIds) await setClasses(db, academyId, created.id, input.classIds);
      if (input.questionIds) await setQuestions(db, academyId, created.id, input.questionIds);
    } catch (error) {
      await db.assessment.deleteMany({ where: { id: created.id } });
      throw error;
    }
    await audit(req, auth, 'assessment.created', 'Assessment', created.id);
    res.status(201).json({ data: await summarise(db, await loadAssessment(db, created.id)) });
  });

  router.get('/assessments/:id', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { id } = idParam.parse(req.params);
    const row = await loadAssessment(db, id);
    const detail: AssessmentDetail = {
      ...(await summarise(db, row)),
      questions: row.questions.map((link) => toQuestion(link.question, link.points)),
    };
    res.json({ data: detail });
  });

  router.patch('/assessments/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = assessmentUpdateSchema.parse(req.body);
    const db = scope(auth);
    const existing = await loadAssessment(db, id);
    const academyId = auth.membership.academyId;

    const started = existing._count.attempts > 0;
    if (
      started &&
      (input.questionIds !== undefined ||
        input.status === 'DRAFT' ||
        (input.durationMinutes !== undefined && input.durationMinutes !== existing.durationMinutes))
    ) {
      throw conflict('Students have already started this assessment, so its questions, time limit and status are fixed');
    }
    const opensAt = input.opensAt === undefined ? existing.opensAt : toInstant(input.opensAt) ?? null;
    const closesAt = input.closesAt === undefined ? existing.closesAt : toInstant(input.closesAt) ?? null;
    checkWindow(opensAt, closesAt);

    if (input.questionIds) await setQuestions(db, academyId, id, input.questionIds);
    if (input.classIds) await setClasses(db, academyId, id, input.classIds);

    const questionCount = input.questionIds ? new Set(input.questionIds).size : existing.questions.length;
    const status = input.status ?? existing.status;
    if (status === 'PUBLISHED' && questionCount === 0) {
      throw invalid('Add at least one question before publishing');
    }

    await db.assessment.updateMany({
      where: { id },
      data: {
        title: input.title,
        instructions: input.instructions,
        durationMinutes: input.durationMinutes,
        opensAt,
        closesAt,
        status: input.status,
      },
    });
    const action =
      input.status && input.status !== existing.status
        ? input.status === 'PUBLISHED'
          ? 'assessment.published'
          : 'assessment.unpublished'
        : 'assessment.updated';
    await audit(req, auth, action, 'Assessment', id);
    res.json({ data: await summarise(db, await loadAssessment(db, id)) });
  });

  router.delete('/assessments/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const existing = await loadAssessment(db, id);
    if (existing._count.attempts > 0) throw conflict('Students have already taken this assessment');
    await db.assessment.deleteMany({ where: { id } });
    await audit(req, auth, 'assessment.deleted', 'Assessment', id);
    res.status(204).end();
  });

  // ------------------------------------------------------------------ finishing and marking
  async function loadAttempt(db: TenantClient, id: string, where: Prisma.AttemptWhereInput = {}) {
    const row = await db.attempt.findFirst({ where: { ...where, id }, include: attemptInclude });
    if (!row) throw notFound('Attempt');
    return row;
  }

  /** Sets the total and the final status once every answer has a mark. */
  async function settleScore(db: TenantClient, attemptId: string) {
    const answers = await db.attemptAnswer.findMany({ where: { attemptId } });
    const unmarked = answers.some((answer) => answer.awarded === null);
    await db.attempt.updateMany({
      where: { id: attemptId },
      data: unmarked
        ? { status: 'SUBMITTED', score: null }
        : { status: 'GRADED', score: answers.reduce((sum, answer) => sum + (answer.awarded ?? 0), 0) },
    });
  }

  /**
   * Closes an attempt: marks every choice question, gives 0 for anything left blank and leaves
   * written answers for a teacher. Safe to call twice; only the first call does anything.
   */
  async function finalize(db: TenantClient, row: AttemptRow) {
    const submittedAt = new Date(Math.min(Date.now(), row.deadlineAt.getTime()));
    const claimed = await db.attempt.updateMany({
      where: { id: row.id, status: 'IN_PROGRESS' },
      data: { status: 'SUBMITTED', submittedAt },
    });
    if (claimed.count === 0) return;

    const answers = new Map(row.answers.map((answer) => [answer.questionId, asResponse(answer.response)]));
    for (const link of row.assessment.questions) {
      const response = answers.get(link.questionId);
      const awarded =
        link.question.type === 'SHORT_TEXT'
          ? response?.text?.trim()
            ? null
            : 0
          : isCorrect(response?.selected, asIds(link.question.correct))
            ? link.points
            : 0;
      await db.attemptAnswer.upsert({
        where: { attemptId_questionId: { attemptId: row.id, questionId: link.questionId } },
        create: {
          academyId: row.academyId,
          attemptId: row.id,
          questionId: link.questionId,
          response: json(response ?? {}),
          awarded,
        },
        update: { awarded },
      });
    }
    await settleScore(db, row.id);
  }

  /** Attempts whose time ran out without a hand-in are closed the next time anyone looks. */
  async function closeExpired(db: TenantClient, where: Prisma.AttemptWhereInput) {
    const expired = await db.attempt.findMany({
      where: { ...where, status: 'IN_PROGRESS', deadlineAt: { lt: new Date(Date.now() - GRACE_MS) } },
      include: attemptInclude,
    });
    for (const row of expired) await finalize(db, row);
  }

  router.get('/assessments/:id/attempts', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { id } = idParam.parse(req.params);
    await loadAssessment(db, id);
    await closeExpired(db, { assessmentId: id });
    const rows = await db.attempt.findMany({
      where: { assessmentId: id },
      orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
      include: { student: { include: { user: true } } },
    });
    const data: AttemptSummary[] = rows.map((row) => ({
      id: row.id,
      student: { membershipId: row.student.id, fullName: row.student.user.fullName, email: row.student.user.email },
      status: row.status,
      score: row.score,
      maxScore: row.maxScore,
      startedAt: row.startedAt.toISOString(),
      submittedAt: iso(row.submittedAt),
    }));
    res.json({ data });
  });

  router.get('/attempts/:id', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { id } = idParam.parse(req.params);
    await closeExpired(db, { id });
    res.json({ data: toAttempt(await loadAttempt(db, id), true) });
  });

  /** A teacher's marks for written answers. Choice questions are marked by the system only. */
  router.post('/attempts/:id/grades', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = gradeAttemptRequestSchema.parse(req.body);
    const db = scope(auth);
    await closeExpired(db, { id });
    const row = await loadAttempt(db, id);
    if (row.status === 'IN_PROGRESS') throw conflict('This attempt has not been handed in yet');

    const links = new Map(row.assessment.questions.map((link) => [link.questionId, link]));
    for (const grade of input.grades) {
      const link = links.get(grade.questionId);
      if (!link) throw notFound('Question');
      if (link.question.type !== 'SHORT_TEXT') throw invalid('Only written answers are marked by hand');
      if (grade.awarded > link.points) throw invalid(`This question is worth at most ${link.points} points`);
    }
    for (const grade of input.grades) {
      await db.attemptAnswer.updateMany({
        where: { attemptId: id, questionId: grade.questionId },
        data: { awarded: grade.awarded },
      });
    }
    await settleScore(db, id);
    await audit(req, auth, 'attempt.graded', 'Attempt', id);
    res.json({ data: toAttempt(await loadAttempt(db, id), true) });
  });

  // ------------------------------------------------------------------ student
  router.get('/student/assessments', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const db = scope(auth);
    const me = auth.membership.id;
    await closeExpired(db, { studentMembershipId: me });
    const rows = await db.assessment.findMany({
      where: visibleTo(me),
      orderBy: [{ opensAt: 'asc' }, { createdAt: 'desc' }],
      include: { questions: true, attempts: { where: { studentMembershipId: me } } },
    });
    const now = new Date();
    const data: MyAssessment[] = rows.map((row) => {
      const attempt = row.attempts[0];
      return {
        id: row.id,
        title: row.title,
        durationMinutes: row.durationMinutes,
        opensAt: iso(row.opensAt),
        closesAt: iso(row.closesAt),
        questionCount: row.questions.length,
        totalPoints: row.questions.reduce((sum, link) => sum + link.points, 0),
        state: stateOf(row, now),
        attempt: attempt
          ? {
              id: attempt.id,
              status: attempt.status,
              score: attempt.status === 'GRADED' ? attempt.score : null,
              maxScore: attempt.maxScore,
              deadlineAt: attempt.deadlineAt.toISOString(),
            }
          : null,
      };
    });
    res.json({ data });
  });

  /** Starts the clock. Calling it again returns the same attempt; there is one per student. */
  router.post('/student/assessments/:id/start', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const me = auth.membership.id;
    const assessment = await loadAssessment(db, id, visibleTo(me));

    const mine = { assessmentId: id, studentMembershipId: me };
    let existing = await db.attempt.findFirst({ where: mine });
    let created = false;
    if (!existing) {
      const state = stateOf(assessment, new Date());
      if (state === 'UPCOMING') throw conflict('This assessment has not opened yet');
      if (state === 'CLOSED') throw conflict('This assessment has closed');
      try {
        existing = await db.attempt.create({
          data: {
            academyId: auth.membership.academyId,
            assessmentId: id,
            studentMembershipId: me,
            deadlineAt: new Date(Date.now() + assessment.durationMinutes * 60_000),
            maxScore: assessment.questions.reduce((sum, link) => sum + link.points, 0),
          },
        });
        created = true;
        await audit(req, auth, 'attempt.started', 'Attempt', existing.id);
      } catch (error) {
        // Two "start" requests at once: the unique index lets only one create the attempt.
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        existing = await db.attempt.findFirst({ where: mine });
      }
    }
    if (!existing) throw notFound('Attempt');
    await closeExpired(db, { id: existing.id });
    const row = await loadAttempt(db, existing.id);
    res.status(created ? 201 : 200).json({ data: toAttempt(row, row.status === 'GRADED') });
  });

  router.get('/student/attempts/:id', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const mine = { studentMembershipId: auth.membership.id };
    await closeExpired(db, { ...mine, id });
    const row = await loadAttempt(db, id, mine);
    res.json({ data: toAttempt(row, row.status === 'GRADED') });
  });

  router.post('/student/attempts/:id/answers', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const input = saveAnswerRequestSchema.parse(req.body);
    const db = scope(auth);
    const row = await loadAttempt(db, id, { studentMembershipId: auth.membership.id });

    if (row.status !== 'IN_PROGRESS') throw conflict('This attempt has already been handed in');
    if (Date.now() > row.deadlineAt.getTime() + GRACE_MS) {
      await finalize(db, row);
      throw conflict('Time is up. Your answers have been handed in');
    }

    const link = row.assessment.questions.find((candidate) => candidate.questionId === input.questionId);
    if (!link) throw notFound('Question');

    let response: ResponseValue;
    if (link.question.type === 'SHORT_TEXT') {
      response = { text: input.text ?? '' };
    } else {
      const allowed = new Set(asOptions(link.question.options).map((choice) => choice.id));
      const selected = [...new Set(input.selected ?? [])];
      if (selected.some((choice) => !allowed.has(choice))) throw invalid('That is not one of the choices');
      if (link.question.type !== 'MULTIPLE_CHOICE' && selected.length > 1) {
        throw invalid('Choose one answer');
      }
      response = { selected };
    }
    await db.attemptAnswer.upsert({
      where: { attemptId_questionId: { attemptId: id, questionId: input.questionId } },
      create: {
        academyId: auth.membership.academyId,
        attemptId: id,
        questionId: input.questionId,
        response: json(response),
      },
      update: { response: json(response) },
    });
    res.status(204).end();
  });

  router.post('/student/attempts/:id/submit', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const mine = { studentMembershipId: auth.membership.id };
    const row = await loadAttempt(db, id, mine);
    if (row.status === 'IN_PROGRESS') {
      await finalize(db, row);
      await audit(req, auth, 'attempt.submitted', 'Attempt', id);
    }
    const after = await loadAttempt(db, id, mine);
    res.json({ data: toAttempt(after, after.status === 'GRADED') });
  });

  return router;
}

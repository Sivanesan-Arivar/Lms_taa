// Attempts: loading, automatic marking, closing at the deadline, and what a viewer may see.
import type { Prisma } from '@prisma/client';
import type { Attempt, AttemptAnalysis, AttemptQuestion } from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { notFound } from '../shared/errors.js';
import { iso } from '../shared/format.js';
import {
  awardFor,
  breakdown,
  outcomeOf,
  outcomeOfMarked,
  sectionName,
  standing,
  topicName,
  type QuestionResult,
} from './scoring.js';
import { questionImagePath } from './questions.service.js';
import { asIds, asOptions, asResponse, json } from './stored-values.js';

/** Allowance for network delay when an answer or a hand-in arrives right at the deadline. */
export const GRACE_MS = 5_000;

export const attemptInclude = {
  assessment: {
    include: { questions: { orderBy: { position: 'asc' }, include: { question: { include: { subject: true } } } } },
  },
  answers: true,
  student: { include: { user: true } },
} satisfies Prisma.AttemptInclude;
export type AttemptRow = Prisma.AttemptGetPayload<{ include: typeof attemptInclude }>;

/** How each question of an attempt went, for sections, topics and counts. */
export function resultsOf(row: AttemptRow): QuestionResult[] {
  const answers = new Map(row.answers.map((answer) => [answer.questionId, answer]));
  return row.assessment.questions.map((link) => {
    const answer = answers.get(link.questionId);
    const outcome = outcomeOfMarked(
      link.question.type,
      outcomeOf(
        {
          type: link.question.type,
          correct: asIds(link.question.correct),
          numericAnswer: link.question.numericAnswer,
          tolerance: link.question.tolerance,
        },
        answer ? asResponse(answer.response) : undefined,
      ),
      answer?.awarded ?? null,
      link.points,
    );
    return {
      subjectId: link.question.subjectId,
      section: sectionName(link.question.subject?.name),
      topic: topicName(link.question.topic),
      outcome,
      awarded: answer?.awarded ?? 0,
      points: link.points,
    };
  });
}

export const count = (results: QuestionResult[], outcome: QuestionResult['outcome']) =>
  results.filter((result) => result.outcome === outcome).length;

/** A marked attempt's rank among every marked attempt of the same assessment, with its sections and topics. */
function analysisOf(row: AttemptRow, allScores: number[]): AttemptAnalysis | null {
  if (row.status !== 'GRADED' || row.score === null) return null;
  const results = resultsOf(row);
  const sections = [...breakdown(results, (result) => result.section).values()];
  const topicSubject = new Map(results.map((result) => [result.topic, result.section]));
  const topics = [...breakdown(results, (result) => result.topic).values()]
    .map((topic) => ({ ...topic, subject: topicSubject.get(topic.name) ?? 'General' }))
    .sort((a, b) => a.score / Math.max(a.maxScore, 1) - b.score / Math.max(b.maxScore, 1));
  return {
    ...standing(row.score, allScores),
    correct: count(results, 'CORRECT'),
    wrong: count(results, 'WRONG'),
    unanswered: count(results, 'UNANSWERED'),
    sections,
    topics,
  };
}

/** `reveal` adds the correct answers and the marks; never set it for an attempt still being sat. */
function toAttempt(row: AttemptRow, reveal: boolean, analysis: AttemptAnalysis | null = null): Attempt {
  const answers = new Map(row.answers.map((answer) => [answer.questionId, answer]));
  const questions: AttemptQuestion[] = row.assessment.questions.map((link) => {
    const answer = answers.get(link.questionId);
    return {
      id: link.questionId,
      type: link.question.type,
      text: link.question.text,
      options: asOptions(link.question.options),
      points: link.points,
      negativePoints: link.negativePoints,
      subject: link.question.subject?.name ?? null,
      topic: link.question.topic,
      image: questionImagePath(link.question),
      response: answer ? asResponse(answer.response) : null,
      ...(reveal
        ? {
            correct: asIds(link.question.correct),
            numericAnswer: link.question.type === 'NUMERIC' ? link.question.numericAnswer : null,
            awarded: answer?.awarded ?? null,
          }
        : {}),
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
    analysis: reveal ? analysis : null,
  };
}

export async function loadAttempt(db: TenantClient, id: string, where: Prisma.AttemptWhereInput = {}) {
  const row = await db.attempt.findFirst({ where: { ...where, id }, include: attemptInclude });
  if (!row) throw notFound('Attempt');
  return row;
}

/** Sets the total and the final status once every answer has a mark. */
export async function settleScore(db: TenantClient, attemptId: string) {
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
export async function finalize(db: TenantClient, row: AttemptRow) {
  const submittedAt = new Date(Math.min(Date.now(), row.deadlineAt.getTime()));
  const claimed = await db.attempt.updateMany({
    where: { id: row.id, status: 'IN_PROGRESS' },
    data: { status: 'SUBMITTED', submittedAt },
  });
  if (claimed.count === 0) return;

  const answers = new Map(row.answers.map((answer) => [answer.questionId, asResponse(answer.response)]));
  for (const link of row.assessment.questions) {
    const response = answers.get(link.questionId);
    const outcome = outcomeOf(
      {
        type: link.question.type,
        correct: asIds(link.question.correct),
        numericAnswer: link.question.numericAnswer,
        tolerance: link.question.tolerance,
      },
      response,
    );
    const awarded = awardFor(outcome, link.points, link.negativePoints);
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
export async function closeExpired(db: TenantClient, where: Prisma.AttemptWhereInput) {
  const expired = await db.attempt.findMany({
    where: { ...where, status: 'IN_PROGRESS', deadlineAt: { lt: new Date(Date.now() - GRACE_MS) } },
    include: attemptInclude,
  });
  for (const row of expired) await finalize(db, row);
}

/** Scores of every fully marked attempt of an assessment, for ranks and percentiles. */
async function markedScores(db: TenantClient, assessmentId: string): Promise<number[]> {
  const rows = await db.attempt.findMany({
    where: { assessmentId, status: 'GRADED' },
    select: { score: true },
  });
  return rows.flatMap((row) => (row.score === null ? [] : [row.score]));
}

/** The attempt as its viewer may see it, with rank and analysis once it is fully marked. */
export async function present(db: TenantClient, row: AttemptRow, reveal: boolean): Promise<Attempt> {
  const analysis = reveal && row.status === 'GRADED' ? analysisOf(row, await markedScores(db, row.assessmentId)) : null;
  return toAttempt(row, reveal, analysis);
}

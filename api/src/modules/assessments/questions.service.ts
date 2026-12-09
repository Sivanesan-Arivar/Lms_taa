// The question bank: answer keys, marking fields, loading and the API shape of a question.
import type { Prisma } from '@prisma/client';
import type { Question, QuestionInput } from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { invalid, notFound } from '../shared/errors.js';
import { asIds, asOptions, type Option } from './stored-values.js';

/** Turns the submitted choices into stored options and the ids of the correct ones. */
export function buildAnswerKey(input: QuestionInput): { options: Option[]; correct: string[] } {
  if (input.type === 'SHORT_TEXT') return { options: [], correct: [] };
  if (input.type === 'NUMERIC') {
    if (input.numericAnswer === undefined) throw invalid('Give the correct numerical answer');
    return { options: [], correct: [] };
  }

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

export const questionInclude = {
  subject: true,
  assessments: { where: { assessment: { status: 'PUBLISHED' } }, take: 1 },
} satisfies Prisma.QuestionInclude;
export type QuestionRow = Prisma.QuestionGetPayload<{ include: typeof questionInclude }>;

export const toQuestion = (row: QuestionRow, points = row.points): Question => ({
  id: row.id,
  type: row.type,
  text: row.text,
  subject: row.subject ? { id: row.subject.id, name: row.subject.name } : null,
  points,
  negativePoints: row.negativePoints,
  topic: row.topic,
  options: asOptions(row.options),
  correct: asIds(row.correct),
  numericAnswer: row.type === 'NUMERIC' ? row.numericAnswer : null,
  tolerance: row.tolerance,
  locked: row.assessments.length > 0,
  practice: row.practice,
  image: questionImagePath(row),
});

/** Where a question's picture is served, with a version taken from the stored name. Null: no picture. */
export const questionImagePath = (row: { id: string; imageStoredName: string | null }) =>
  row.imageStoredName ? `/questions/${row.id}/image?v=${row.imageStoredName.slice(0, 8)}` : null;

/** The marking fields of a question as stored, from what staff sent. */
export const markingData = (input: QuestionInput, fallbackPoints = 1) => ({
  points: input.points ?? fallbackPoints,
  negativePoints: input.negativePoints ?? 0,
  topic: input.topic ?? '',
  numericAnswer: input.type === 'NUMERIC' ? (input.numericAnswer ?? null) : null,
  tolerance: input.type === 'NUMERIC' ? (input.tolerance ?? 0) : 0,
  practice: input.practice ?? false,
});

export async function loadQuestion(db: TenantClient, id: string) {
  const row = await db.question.findFirst({ where: { id }, include: questionInclude });
  if (!row) throw notFound('Question');
  return row;
}

export async function checkSubject(db: TenantClient, subjectId?: string | null) {
  if (subjectId && !(await db.subject.findFirst({ where: { id: subjectId } }))) throw notFound('Subject');
}

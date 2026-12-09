// Assessments: loading, their classes and questions, opening window and the API summary.
import type { Prisma } from '@prisma/client';
import type { Assessment, MyAssessment } from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { invalid, notFound } from '../shared/errors.js';
import { iso } from '../shared/format.js';
import { questionInclude } from './questions.service.js';

export const assessmentInclude = {
  classes: { include: { classGroup: true } },
  questions: { orderBy: { position: 'asc' }, include: { question: { include: questionInclude } } },
  _count: { select: { attempts: true } },
} satisfies Prisma.AssessmentInclude;
export type AssessmentRow = Prisma.AssessmentGetPayload<{ include: typeof assessmentInclude }>;

export const toAssessment = (row: AssessmentRow, toGradeCount: number): Assessment => ({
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

/** Published assessments assigned to a class the student is in. */
export const visibleTo = (studentMembershipId: string): Prisma.AssessmentWhereInput => ({
  status: 'PUBLISHED',
  classes: { some: { classGroup: { students: { some: { studentMembershipId } } } } },
});

export function stateOf(row: { opensAt: Date | null; closesAt: Date | null }, now: Date): MyAssessment['state'] {
  if (row.opensAt && now < row.opensAt) return 'UPCOMING';
  if (row.closesAt && now >= row.closesAt) return 'CLOSED';
  return 'OPEN';
}

export async function loadAssessment(db: TenantClient, id: string, where: Prisma.AssessmentWhereInput = {}) {
  const row = await db.assessment.findFirst({ where: { ...where, id }, include: assessmentInclude });
  if (!row) throw notFound('Assessment');
  return row;
}

/** Handed-in attempts still waiting for a teacher's mark, per assessment. */
export async function toGradeCounts(db: TenantClient, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const groups = await db.attempt.groupBy({
    by: ['assessmentId'],
    where: { assessmentId: { in: ids }, status: 'SUBMITTED' },
    _count: { _all: true },
  });
  return new Map(groups.map((group) => [group.assessmentId, group._count._all]));
}

export async function summarise(db: TenantClient, row: AssessmentRow): Promise<Assessment> {
  return toAssessment(row, (await toGradeCounts(db, [row.id])).get(row.id) ?? 0);
}

export async function setClasses(db: TenantClient, academyId: string, assessmentId: string, classIds: string[]) {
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

/** Replaces the questions, in the given order, copying each question's current marks. */
export async function setQuestions(db: TenantClient, academyId: string, assessmentId: string, questionIds: string[]) {
  const ids = [...new Set(questionIds)];
  const found = ids.length > 0 ? await db.question.findMany({ where: { id: { in: ids } } }) : [];
  if (found.length !== ids.length) throw notFound('Question');
  const pointsOf = new Map(found.map((question) => [question.id, question.points]));
  const penaltyOf = new Map(found.map((question) => [question.id, question.negativePoints]));
  await db.assessmentQuestion.deleteMany({ where: { assessmentId } });
  if (ids.length > 0) {
    await db.assessmentQuestion.createMany({
      data: ids.map((questionId, index) => ({
        academyId,
        assessmentId,
        questionId,
        position: index + 1,
        points: pointsOf.get(questionId) ?? 1,
        negativePoints: penaltyOf.get(questionId) ?? 0,
      })),
    });
  }
}

export function checkWindow(opensAt: Date | null, closesAt: Date | null) {
  if (opensAt && closesAt && closesAt <= opensAt) throw invalid('The closing time must be after the opening time');
}

export const toInstant = (value: string | null | undefined) =>
  value === undefined ? undefined : value === null ? null : new Date(value);

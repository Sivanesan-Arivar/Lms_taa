// Doubts on lessons: loading with names, and the staff and student API shapes.
import type { Prisma } from '@prisma/client';
import type { Doubt, LessonDoubt } from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { iso } from '../shared/format.js';

export const doubtInclude = {
  lesson: { include: { course: true } },
  student: { include: { user: true, classes: { include: { classGroup: true }, orderBy: { createdAt: 'asc' } } } },
} satisfies Prisma.DoubtInclude;
export type DoubtRow = Prisma.DoubtGetPayload<{ include: typeof doubtInclude }>;

type AnswerFields = { answeredByMembershipId: string | null };

/** Names of the staff who answered, looked up inside the caller's academy only. */
export async function answererNames(db: TenantClient, rows: AnswerFields[]): Promise<Map<string, string>> {
  const ids = [...new Set(rows.flatMap((row) => (row.answeredByMembershipId ? [row.answeredByMembershipId] : [])))];
  if (ids.length === 0) return new Map();
  const members = await db.academyMembership.findMany({ where: { id: { in: ids } }, include: { user: true } });
  return new Map(members.map((member) => [member.id, member.user.fullName]));
}

const answerOf = (
  row: { answer: string | null; answeredAt: Date | null; answeredByMembershipId: string | null },
  names: Map<string, string>,
) => ({
  answer: row.answer,
  answeredAt: iso(row.answeredAt),
  answeredBy: row.answeredByMembershipId ? (names.get(row.answeredByMembershipId) ?? null) : null,
});

export const toDoubt = (row: DoubtRow, names: Map<string, string>): Doubt => ({
  id: row.id,
  question: row.question,
  ...answerOf(row, names),
  askedAt: row.createdAt.toISOString(),
  student: {
    membershipId: row.student.id,
    fullName: row.student.user.fullName,
    email: row.student.user.email,
    classes: row.student.classes.map((link) => ({ id: link.classGroup.id, name: link.classGroup.name })),
  },
  course: { id: row.lesson.course.id, title: row.lesson.course.title },
  lesson: { id: row.lesson.id, title: row.lesson.title },
});

/** The student's view: no asker name, only whether they asked it themselves. */
export const toLessonDoubt = (
  row: Prisma.DoubtGetPayload<object>,
  names: Map<string, string>,
  studentMembershipId: string,
): LessonDoubt => ({
  id: row.id,
  question: row.question,
  ...answerOf(row, names),
  askedAt: row.createdAt.toISOString(),
  mine: row.studentMembershipId === studentMembershipId,
});

/** Open doubts wait longest first; answered ones show the latest answer first. */
export function doubtOrder(status?: 'open' | 'answered'): Prisma.DoubtOrderByWithRelationInput[] {
  if (status === 'open') return [{ createdAt: 'asc' }, { id: 'asc' }];
  if (status === 'answered') return [{ answeredAt: 'desc' }, { id: 'asc' }];
  return [{ createdAt: 'desc' }, { id: 'asc' }];
}

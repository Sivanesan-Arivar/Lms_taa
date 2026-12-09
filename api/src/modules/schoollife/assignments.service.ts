// Homework assignments and submissions: loading, visibility, classes and their API shapes.
import type { Prisma } from '@prisma/client';
import type { Assignment, MyAssignment, Submission } from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import type { Scoped } from '../shared/access.js';
import { conflict, notFound } from '../shared/errors.js';
import { iso, toPerson } from '../shared/format.js';
import { checkClasses } from './class-checks.js';

export const imageOrder = { orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }] };
const toImages = (images: { id: string; originalName: string }[] | undefined) =>
  (images ?? []).map((image) => ({ id: image.id, name: image.originalName }));

type SubmissionRow = Prisma.SubmissionGetPayload<object> & { images?: { id: string; originalName: string }[] };

const toSubmissionBody = (row: SubmissionRow, dueAt: Date) => ({
  id: row.id,
  text: row.text,
  images: toImages(row.images),
  file:
    row.fileStoredName && row.fileOriginalName && row.fileMimeType && row.fileSizeBytes !== null
      ? { name: row.fileOriginalName, mimeType: row.fileMimeType, sizeBytes: row.fileSizeBytes }
      : null,
  submittedAt: row.submittedAt.toISOString(),
  late: row.submittedAt > dueAt,
  points: row.points,
  feedback: row.feedback,
  gradedAt: iso(row.gradedAt),
});

/** Published assignments given to a class the student is in. */
export const assignmentVisibleTo = (studentMembershipId: string): Prisma.AssignmentWhereInput => ({
  status: 'PUBLISHED',
  classes: { some: { classGroup: { students: { some: { studentMembershipId } } } } },
});

/** One student's assignments with their own hand-in. Shared with the guardian and report endpoints. */
export async function assignmentsFor(db: TenantClient, studentMembershipId: string): Promise<MyAssignment[]> {
  const rows = await db.assignment.findMany({
    where: assignmentVisibleTo(studentMembershipId),
    orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
    include: { images: imageOrder, submissions: { where: { studentMembershipId }, include: { images: imageOrder } } },
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    instructions: row.instructions,
    dueAt: row.dueAt.toISOString(),
    maxPoints: row.maxPoints,
    images: toImages(row.images),
    submission: row.submissions[0] ? toSubmissionBody(row.submissions[0], row.dueAt) : null,
  }));
}

// ------------------------------------------------------------------ staff view
export const assignmentInclude = {
  classes: { include: { classGroup: true } },
  images: imageOrder,
  _count: { select: { submissions: true } },
} satisfies Prisma.AssignmentInclude;
type AssignmentRow = Prisma.AssignmentGetPayload<{ include: typeof assignmentInclude }>;

export const toAssignment = (row: AssignmentRow, toGradeCount: number): Assignment => ({
  id: row.id,
  title: row.title,
  instructions: row.instructions,
  dueAt: row.dueAt.toISOString(),
  maxPoints: row.maxPoints,
  status: row.status,
  classes: row.classes.map((link) => ({ id: link.classGroup.id, name: link.classGroup.name })),
  submissionCount: row._count.submissions,
  toGradeCount,
  images: toImages(row.images),
});

/** Hand-ins still without a mark, per assignment. */
export async function ungraded(db: TenantClient, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const groups = await db.submission.groupBy({
    by: ['assignmentId'],
    where: { assignmentId: { in: ids }, gradedAt: null },
    _count: { _all: true },
  });
  return new Map(groups.map((group) => [group.assignmentId, group._count._all]));
}

export async function loadAssignment(db: TenantClient, id: string, where: Prisma.AssignmentWhereInput = {}) {
  const row = await db.assignment.findFirst({ where: { ...where, id }, include: assignmentInclude });
  if (!row) throw notFound('Assignment');
  return row;
}

export const present = async (db: TenantClient, row: AssignmentRow) =>
  toAssignment(row, (await ungraded(db, [row.id])).get(row.id) ?? 0);

export async function setAssignmentClasses(db: TenantClient, academyId: string, assignmentId: string, classIds: string[]) {
  const ids = await checkClasses(db, classIds);
  await db.assignmentClass.deleteMany({ where: { assignmentId } });
  if (ids.length > 0) {
    await db.assignmentClass.createMany({
      data: ids.map((classGroupId) => ({ academyId, assignmentId, classGroupId })),
    });
  }
}

export const submissionInclude = {
  assignment: true,
  student: { include: { user: true } },
  images: imageOrder,
} satisfies Prisma.SubmissionInclude;
type FullSubmission = Prisma.SubmissionGetPayload<{ include: typeof submissionInclude }>;

export const toSubmission = (row: FullSubmission): Submission => ({
  ...toSubmissionBody(row, row.assignment.dueAt),
  student: toPerson(row.student),
});

// ------------------------------------------------------------------ student hand-in
/** The student's own submission for a visible assignment, created on first use. */
export async function ownSubmission(db: TenantClient, auth: Scoped, assignmentId: string) {
  const me = auth.membership.id;
  const assignment = await loadAssignment(db, assignmentId, assignmentVisibleTo(me));
  const key = { assignmentId, studentMembershipId: me };
  const existing = await db.submission.findFirst({ where: key });
  if (existing?.gradedAt) throw conflict('This work has already been marked and cannot be changed');
  return { assignment, existing, key };
}

export async function myAssignment(db: TenantClient, auth: Scoped, assignmentId: string): Promise<MyAssignment> {
  const all = await assignmentsFor(db, auth.membership.id);
  const found = all.find((item) => item.id === assignmentId);
  if (!found) throw notFound('Assignment');
  return found;
}

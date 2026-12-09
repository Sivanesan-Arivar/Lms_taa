// Study materials: who may see which item, reference checks, and the API shape.
import type { Prisma } from '@prisma/client';
import { MATERIAL_TYPES, type StudyMaterial } from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { notFound } from '../shared/errors.js';
import type { UploadRules } from '../shared/uploads.js';

/** PDFs and photos or scans of pages; nothing that could run in a browser. */
export const MATERIAL_RULES: UploadRules = {
  types: MATERIAL_TYPES,
  wrongType: 'Upload a PDF or a picture (PNG, JPEG or WebP)',
  noun: 'Files',
  empty: 'The file is empty',
};

export const materialInclude = { subject: true, classGroup: true } satisfies Prisma.StudyMaterialInclude;
type MaterialRow = Prisma.StudyMaterialGetPayload<{ include: typeof materialInclude }>;

export const toMaterial = (row: MaterialRow): StudyMaterial => ({
  id: row.id,
  title: row.title,
  kind: row.kind,
  year: row.year,
  subject: { id: row.subject.id, name: row.subject.name },
  class: row.classGroup ? { id: row.classGroup.id, name: row.classGroup.name } : null,
  file: { name: row.originalName, mimeType: row.mimeType, sizeBytes: row.sizeBytes },
  createdAt: row.createdAt.toISOString(),
});

/** Items one student may see: those for the whole academy, and those for a class they are in. */
export const visibleToStudent = (studentMembershipId: string): Prisma.StudyMaterialWhereInput => ({
  OR: [{ classGroupId: null }, { classGroup: { students: { some: { studentMembershipId } } } }],
});

/** Newest exam year first within a subject, then the newest upload. */
export const materialOrder: Prisma.StudyMaterialOrderByWithRelationInput[] = [
  { subject: { name: 'asc' } },
  { year: { sort: 'desc', nulls: 'last' } },
  { createdAt: 'desc' },
  { id: 'asc' },
];

/** The subject and class named in a request must belong to the caller's academy. */
export async function checkMaterialReferences(db: TenantClient, input: { subjectId?: string; classId?: string | null }) {
  if (input.subjectId && !(await db.subject.findFirst({ where: { id: input.subjectId } }))) throw notFound('Subject');
  if (input.classId && !(await db.classGroup.findFirst({ where: { id: input.classId } }))) throw notFound('Class');
}

import { z } from 'zod';
import { dataEnvelope, listEnvelope } from './envelope.js';

// ---------------------------------------------------------------------------
// Study material library: notes and previous-year papers, filed by subject.
// ---------------------------------------------------------------------------

export const MATERIAL_KINDS = ['NOTES', 'PREVIOUS_YEAR_PAPER', 'OTHER'] as const;
export const materialKindSchema = z.enum(MATERIAL_KINDS);
export type MaterialKind = z.infer<typeof materialKindSchema>;
export const MATERIAL_KIND_LABELS: Record<MaterialKind, string> = {
  NOTES: 'Notes',
  PREVIOUS_YEAR_PAPER: 'Previous-year paper',
  OTHER: 'Other',
};

/** What the library accepts: PDFs, and photos or scans of pages. */
export const MATERIAL_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const materialTitle = z.string().trim().min(1, 'Give the material a title').max(160);
const MIN_YEAR = 1950;
const MAX_YEAR = 2100;

/**
 * Details of a new item. The request body is the file itself, so these travel in the query
 * string. No class means every student of the academy.
 */
export const materialUploadQuerySchema = z.object({
  subjectId: z.uuid(),
  classId: z.uuid().optional(),
  kind: materialKindSchema.default('NOTES'),
  title: materialTitle,
  year: z.coerce.number().int().min(MIN_YEAR).max(MAX_YEAR).optional(),
});
export type MaterialUploadQuery = z.input<typeof materialUploadQuerySchema>;

export const materialUpdateSchema = z.object({
  subjectId: z.uuid().optional(),
  classId: z.uuid().nullable().optional(),
  kind: materialKindSchema.optional(),
  title: materialTitle.optional(),
  year: z.number().int().min(MIN_YEAR).max(MAX_YEAR).nullable().optional(),
});

export const materialListQuerySchema = z.object({
  subjectId: z.uuid().optional(),
  classId: z.uuid().optional(),
  kind: materialKindSchema.optional(),
});

export const studyMaterialSchema = z.object({
  id: z.string(),
  title: z.string(),
  kind: materialKindSchema,
  year: z.number().int().nullable(),
  subject: z.object({ id: z.string(), name: z.string() }),
  /** Null: for every student of the academy. */
  class: z.object({ id: z.string(), name: z.string() }).nullable(),
  file: z.object({ name: z.string(), mimeType: z.string(), sizeBytes: z.number() }),
  createdAt: z.string(),
});
export type StudyMaterial = z.infer<typeof studyMaterialSchema>;
export const studyMaterialResponseSchema = dataEnvelope(studyMaterialSchema);
export const studyMaterialListResponseSchema = listEnvelope(studyMaterialSchema);
export const myMaterialsResponseSchema = dataEnvelope(z.array(studyMaterialSchema));

// ---------------------------------------------------------------------------
// Doubts: a student's question on a lesson, answered by a teacher.
// ---------------------------------------------------------------------------

/** Unanswered doubts one student may have waiting at once, across all lessons. */
export const MAX_OPEN_DOUBTS = 20;

export const doubtQuestionSchema = z.object({
  question: z.string().trim().min(5, 'Write your doubt in a few words').max(2_000),
});
export const doubtAnswerSchema = z.object({
  answer: z.string().trim().min(1, 'Write an answer').max(5_000),
});

export const DOUBT_STATUSES = ['open', 'answered'] as const;
export const doubtListQuerySchema = z.object({
  status: z.enum(DOUBT_STATUSES).optional(),
  courseId: z.uuid().optional(),
  /** Doubts asked by students of this class. */
  classId: z.uuid().optional(),
  /** Matches the question or the student's name. */
  search: z.string().trim().max(80).optional(),
  /** `true`: only courses taught to the signed-in teacher's classes. */
  mine: z.enum(['true', 'false']).optional(),
});

/** A doubt as staff see it: who asked, where, and the answer if there is one. */
export const doubtSchema = z.object({
  id: z.string(),
  question: z.string(),
  answer: z.string().nullable(),
  answeredBy: z.string().nullable(),
  answeredAt: z.string().nullable(),
  askedAt: z.string(),
  student: z.object({
    membershipId: z.string(),
    fullName: z.string(),
    email: z.string(),
    classes: z.array(z.object({ id: z.string(), name: z.string() })),
  }),
  course: z.object({ id: z.string(), title: z.string() }),
  lesson: z.object({ id: z.string(), title: z.string() }),
});
export type Doubt = z.infer<typeof doubtSchema>;
export const doubtResponseSchema = dataEnvelope(doubtSchema);
export const doubtListResponseSchema = listEnvelope(doubtSchema);

/**
 * A doubt as a student sees it on a lesson: their own, or a classmate's answered one. The
 * asker's name is never sent; `mine` says whether the student asked it.
 */
export const lessonDoubtSchema = z.object({
  id: z.string(),
  question: z.string(),
  answer: z.string().nullable(),
  answeredBy: z.string().nullable(),
  answeredAt: z.string().nullable(),
  askedAt: z.string(),
  mine: z.boolean(),
});
export type LessonDoubt = z.infer<typeof lessonDoubtSchema>;
export const lessonDoubtResponseSchema = dataEnvelope(lessonDoubtSchema);
export const lessonDoubtListResponseSchema = dataEnvelope(z.array(lessonDoubtSchema));

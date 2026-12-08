import { z } from 'zod';
import { dataEnvelope, listEnvelope } from './envelope.js';

export const COURSE_STATUSES = ['DRAFT', 'PUBLISHED'] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

/** File types a lesson may carry, with the extension the server stores them under. */
export const UPLOAD_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'text/plain': 'txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};
/** Header carrying the URI-encoded original file name on an upload. */
export const FILE_NAME_HEADER = 'x-file-name';

const title = z.string().trim().min(1).max(160);
const longText = z.string().trim().max(20_000);

export const courseInputSchema = z.object({
  title,
  description: z.string().trim().max(2_000).optional(),
  subjectId: z.uuid().nullable().optional(),
  classIds: z.array(z.uuid()).max(100).optional(),
});
export const courseUpdateSchema = courseInputSchema.partial().extend({
  status: z.enum(COURSE_STATUSES).optional(),
});

export const lessonInputSchema = z.object({ title, content: longText.optional() });
export const lessonUpdateSchema = z.object({
  title: title.optional(),
  content: longText.optional(),
  /** 1-based place in the course; the other lessons move to make room. */
  position: z.number().int().min(1).optional(),
});

export const mediaFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number(),
});
export type MediaFileInfo = z.infer<typeof mediaFileSchema>;
export const mediaFileResponseSchema = dataEnvelope(mediaFileSchema);

export const lessonSchema = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string(),
  position: z.number(),
  files: z.array(mediaFileSchema),
});
export type Lesson = z.infer<typeof lessonSchema>;
export const lessonResponseSchema = dataEnvelope(lessonSchema);

const named = z.object({ id: z.string(), name: z.string() });

export const courseSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  status: z.enum(COURSE_STATUSES),
  subject: named.nullable(),
  classes: z.array(named),
  lessonCount: z.number(),
});
export type Course = z.infer<typeof courseSchema>;
export const courseResponseSchema = dataEnvelope(courseSchema);
export const courseListResponseSchema = listEnvelope(courseSchema);

export const courseDetailSchema = courseSchema.extend({ lessons: z.array(lessonSchema) });
export type CourseDetail = z.infer<typeof courseDetailSchema>;
export const courseDetailResponseSchema = dataEnvelope(courseDetailSchema);

/** What a student sees: published courses of their own classes. */
export const myCourseListResponseSchema = dataEnvelope(z.array(courseSchema));

import { z } from 'zod';
import { questionInputSchema } from './assessments.js';
import { emailSchema, newPasswordSchema } from './auth.js';
import { dataEnvelope } from './envelope.js';

/*
 * Bulk import from Excel or CSV. The browser reads the file and sends its rows; the API checks
 * every row on its own, adds the good ones and reports each problem by row number.
 */

export const MAX_IMPORT_ROWS = 500;

/** One student row. Without a password the student is emailed a link to set their own. */
export const importStudentRowSchema = z.object({
  fullName: z.string().trim().min(1, 'Name is missing').max(120),
  email: emailSchema,
  /** Optional class to put the student in, by its name (for example "NEET 2027 A"). */
  className: z.string().trim().max(120).optional(),
  password: newPasswordSchema.optional(),
});
export type ImportStudentRow = z.infer<typeof importStudentRowSchema>;

/** One question row: the question bank fields, with the subject by name. */
export const importQuestionRowSchema = questionInputSchema.omit({ subjectId: true }).extend({
  subject: z.string().trim().max(120).optional(),
});
export type ImportQuestionRow = z.infer<typeof importQuestionRowSchema>;

/** Rows are checked one by one on the server, so each may be anything here. */
export const importRequestSchema = z.object({ rows: z.array(z.unknown()).min(1).max(MAX_IMPORT_ROWS) });

export const importResultSchema = z.object({
  created: z.number().int(),
  skipped: z.number().int(),
  rows: z.array(
    z.object({
      /** 1 is the first row under the headings, as in the spreadsheet. */
      row: z.number().int(),
      status: z.enum(['CREATED', 'SKIPPED']),
      message: z.string(),
    }),
  ),
});
export type ImportResult = z.infer<typeof importResultSchema>;
export const importResultResponseSchema = dataEnvelope(importResultSchema);

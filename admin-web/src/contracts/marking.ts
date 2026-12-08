import { z } from 'zod';
import { dataEnvelope } from './envelope.js';

/** One piece of work waiting for a teacher: written exam answers, or handed-in homework. */
export const markingItemSchema = z.object({
  kind: z.enum(['ATTEMPT', 'SUBMISSION']),
  /** The attempt or submission. */
  id: z.string(),
  /** The assessment or assignment it belongs to. */
  parentId: z.string(),
  title: z.string(),
  studentName: z.string(),
  submittedAt: z.string(),
});
export type MarkingItem = z.infer<typeof markingItemSchema>;

/** Everything waiting to be marked in the academy, oldest first. */
export const markingQueueResponseSchema = dataEnvelope(z.array(markingItemSchema));

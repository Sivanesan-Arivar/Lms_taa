import { z } from 'zod';
import { dataEnvelope, listEnvelope } from './envelope.js';

export const QUESTION_TYPES = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'SHORT_TEXT'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const questionTypeLabels: Record<QuestionType, string> = {
  SINGLE_CHOICE: 'One correct answer',
  MULTIPLE_CHOICE: 'Several correct answers',
  TRUE_FALSE: 'True or false',
  SHORT_TEXT: 'Written answer (marked by a teacher)',
};

const named = z.object({ id: z.string(), name: z.string() });
const option = z.object({ id: z.string(), text: z.string() });
const points = z.number().int().min(1).max(100);

// ---- Question bank ----
export const questionInputSchema = z.object({
  type: z.enum(QUESTION_TYPES),
  text: z.string().trim().min(1).max(4_000),
  subjectId: z.uuid().nullable().optional(),
  points: points.optional(),
  /** Answer choices, in order. Ignored for TRUE_FALSE and SHORT_TEXT. */
  options: z.array(z.string().trim().min(1).max(500)).max(8).optional(),
  /** Positions (from 0) of the correct choices. For TRUE_FALSE: 0 is True, 1 is False. */
  correct: z.array(z.number().int().min(0).max(7)).max(8).optional(),
});
export type QuestionInput = z.infer<typeof questionInputSchema>;

export const questionSchema = z.object({
  id: z.string(),
  type: z.enum(QUESTION_TYPES),
  text: z.string(),
  subject: named.nullable(),
  points: z.number(),
  options: z.array(option),
  /** Ids of the correct options. Present only in responses to staff. */
  correct: z.array(z.string()),
  /** True while a published assessment uses the question; it cannot be changed then. */
  locked: z.boolean(),
});
export type Question = z.infer<typeof questionSchema>;
export const questionResponseSchema = dataEnvelope(questionSchema);
export const questionListResponseSchema = listEnvelope(questionSchema);

// ---- Assessments (staff) ----
export const ASSESSMENT_STATUSES = ['DRAFT', 'PUBLISHED'] as const;
const instant = z.iso.datetime({ offset: true });

export const assessmentInputSchema = z.object({
  title: z.string().trim().min(1).max(160),
  instructions: z.string().trim().max(4_000).optional(),
  durationMinutes: z.number().int().min(1).max(600),
  opensAt: instant.nullable().optional(),
  closesAt: instant.nullable().optional(),
  classIds: z.array(z.uuid()).max(100).optional(),
  /** Questions from the bank, in the order students see them. */
  questionIds: z.array(z.uuid()).max(200).optional(),
});
export const assessmentUpdateSchema = assessmentInputSchema.partial().extend({
  status: z.enum(ASSESSMENT_STATUSES).optional(),
});

export const assessmentSchema = z.object({
  id: z.string(),
  title: z.string(),
  instructions: z.string(),
  durationMinutes: z.number(),
  opensAt: z.string().nullable(),
  closesAt: z.string().nullable(),
  status: z.enum(ASSESSMENT_STATUSES),
  classes: z.array(named),
  questionCount: z.number(),
  totalPoints: z.number(),
  attemptCount: z.number(),
  /** Handed-in attempts still waiting for a teacher's marks. */
  toGradeCount: z.number(),
});
export type Assessment = z.infer<typeof assessmentSchema>;
export const assessmentResponseSchema = dataEnvelope(assessmentSchema);
export const assessmentListResponseSchema = listEnvelope(assessmentSchema);

export const assessmentDetailSchema = assessmentSchema.extend({ questions: z.array(questionSchema) });
export type AssessmentDetail = z.infer<typeof assessmentDetailSchema>;
export const assessmentDetailResponseSchema = dataEnvelope(assessmentDetailSchema);

// ---- Attempts ----
export const ATTEMPT_STATUSES = ['IN_PROGRESS', 'SUBMITTED', 'GRADED'] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

const response = z.object({ selected: z.array(z.string()).optional(), text: z.string().optional() });

export const attemptSummarySchema = z.object({
  id: z.string(),
  student: z.object({ membershipId: z.string(), fullName: z.string(), email: z.string() }),
  status: z.enum(ATTEMPT_STATUSES),
  score: z.number().nullable(),
  maxScore: z.number(),
  startedAt: z.string(),
  submittedAt: z.string().nullable(),
});
export type AttemptSummary = z.infer<typeof attemptSummarySchema>;
export const attemptSummaryListResponseSchema = dataEnvelope(z.array(attemptSummarySchema));

/** One question inside an attempt. `correct` and `awarded` are absent while the student may not see them. */
export const attemptQuestionSchema = z.object({
  id: z.string(),
  type: z.enum(QUESTION_TYPES),
  text: z.string(),
  options: z.array(option),
  points: z.number(),
  response: response.nullable(),
  correct: z.array(z.string()).optional(),
  awarded: z.number().nullable().optional(),
});
export type AttemptQuestion = z.infer<typeof attemptQuestionSchema>;

export const attemptSchema = z.object({
  id: z.string(),
  assessment: z.object({ id: z.string(), title: z.string(), instructions: z.string() }),
  student: z.object({ membershipId: z.string(), fullName: z.string(), email: z.string() }),
  status: z.enum(ATTEMPT_STATUSES),
  startedAt: z.string(),
  deadlineAt: z.string(),
  /** The server's clock, so the countdown does not depend on the student's device. */
  serverNow: z.string(),
  submittedAt: z.string().nullable(),
  score: z.number().nullable(),
  maxScore: z.number(),
  questions: z.array(attemptQuestionSchema),
});
export type Attempt = z.infer<typeof attemptSchema>;
export const attemptResponseSchema = dataEnvelope(attemptSchema);

export const saveAnswerRequestSchema = z.object({
  questionId: z.uuid(),
  selected: z.array(z.string().max(40)).max(8).optional(),
  text: z.string().max(10_000).optional(),
});

export const gradeAttemptRequestSchema = z.object({
  grades: z.array(z.object({ questionId: z.uuid(), awarded: z.number().int().min(0).max(100) })).min(1).max(200),
});

// ---- What a student sees in their list ----
export const ASSESSMENT_STATES = ['UPCOMING', 'OPEN', 'CLOSED'] as const;
export const myAssessmentSchema = z.object({
  id: z.string(),
  title: z.string(),
  durationMinutes: z.number(),
  opensAt: z.string().nullable(),
  closesAt: z.string().nullable(),
  questionCount: z.number(),
  totalPoints: z.number(),
  state: z.enum(ASSESSMENT_STATES),
  attempt: z
    .object({
      id: z.string(),
      status: z.enum(ATTEMPT_STATUSES),
      score: z.number().nullable(),
      maxScore: z.number(),
      deadlineAt: z.string(),
    })
    .nullable(),
});
export type MyAssessment = z.infer<typeof myAssessmentSchema>;
export const myAssessmentListResponseSchema = dataEnvelope(z.array(myAssessmentSchema));

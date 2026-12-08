import { z } from 'zod';
import { dataEnvelope, listEnvelope } from './envelope.js';

export const QUESTION_TYPES = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'NUMERIC', 'SHORT_TEXT'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const questionTypeLabels: Record<QuestionType, string> = {
  SINGLE_CHOICE: 'One correct answer',
  MULTIPLE_CHOICE: 'Several correct answers',
  TRUE_FALSE: 'True or false',
  NUMERIC: 'Numerical answer (a number)',
  SHORT_TEXT: 'Written answer (marked by a teacher)',
};

const named = z.object({ id: z.string(), name: z.string() });
const option = z.object({ id: z.string(), text: z.string() });
const points = z.number().int().min(1).max(100);
const penalty = z.number().int().min(0).max(100);

/** Ready-made marking schemes for competitive-exam mock tests. */
export const MARKING_PRESETS = [
  { id: 'NEET', label: 'NEET: +4 correct, -1 wrong', points: 4, negativePoints: 1 },
  { id: 'JEE_MAIN', label: 'JEE Main: +4 correct, -1 wrong', points: 4, negativePoints: 1 },
  { id: 'SCHOOL', label: 'School test: +1 correct, no minus', points: 1, negativePoints: 0 },
] as const;

// ---- Question bank ----
export const questionInputSchema = z.object({
  type: z.enum(QUESTION_TYPES),
  text: z.string().trim().min(1).max(4_000),
  subjectId: z.uuid().nullable().optional(),
  points: points.optional(),
  /** Marks taken off for a wrong answer. Blank answers never lose marks. */
  negativePoints: penalty.optional(),
  /** Topic within the subject, for topic-wise analysis. */
  topic: z.string().trim().max(80).optional(),
  /** NUMERIC only: the correct value, and how far an answer may be from it (0: exact). */
  numericAnswer: z.number().finite().optional(),
  tolerance: z.number().min(0).max(1_000_000).optional(),
  /** Answer choices, in order. Ignored for TRUE_FALSE, NUMERIC and SHORT_TEXT. */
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
  negativePoints: z.number(),
  topic: z.string(),
  options: z.array(option),
  /** Ids of the correct options. Present only in responses to staff. */
  correct: z.array(z.string()),
  /** NUMERIC only (staff responses): the correct value and the allowed margin. */
  numericAnswer: z.number().nullable(),
  tolerance: z.number(),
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
  /** Marks lost for a wrong answer, shown to the student before answering. */
  negativePoints: z.number(),
  /** The section (subject) the question belongs to. */
  subject: z.string().nullable(),
  topic: z.string(),
  response: response.nullable(),
  correct: z.array(z.string()).optional(),
  numericAnswer: z.number().nullable().optional(),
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
  /** Rank, sections and topics: present once the attempt is fully marked. */
  analysis: z.lazy(() => attemptAnalysisSchema).nullable().optional(),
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

// ---- Mock-test analysis ----

/** How a set of questions went: marks, and how many were right, wrong or left blank. */
export const scoreBreakdownSchema = z.object({
  name: z.string(),
  score: z.number(),
  maxScore: z.number(),
  correct: z.number().int(),
  wrong: z.number().int(),
  unanswered: z.number().int(),
});
export type ScoreBreakdown = z.infer<typeof scoreBreakdownSchema>;

export const attemptAnalysisSchema = z.object({
  /** 1 is the best. Students with the same score share a rank. */
  rank: z.number().int(),
  /** How many fully marked attempts the rank is out of. */
  outOf: z.number().int(),
  /** Share of those attempts scoring the same or lower, 0 to 100. */
  percentile: z.number(),
  correct: z.number().int(),
  wrong: z.number().int(),
  unanswered: z.number().int(),
  /** One per subject (section). */
  sections: z.array(scoreBreakdownSchema),
  /** One per topic, weakest first. */
  topics: z.array(scoreBreakdownSchema.extend({ subject: z.string() })),
});
export type AttemptAnalysis = z.infer<typeof attemptAnalysisSchema>;

/** The whole class's results for one assessment: the rank list and topic accuracy. */
export const assessmentResultsSchema = z.object({
  assessment: z.object({ id: z.string(), title: z.string(), maxScore: z.number() }),
  sections: z.array(z.string()),
  rows: z.array(
    z.object({
      attemptId: z.string(),
      rank: z.number().int().nullable(),
      percentile: z.number().nullable(),
      student: z.object({ membershipId: z.string(), fullName: z.string(), email: z.string() }),
      status: z.enum(ATTEMPT_STATUSES),
      score: z.number().nullable(),
      maxScore: z.number(),
      correct: z.number().int(),
      wrong: z.number().int(),
      unanswered: z.number().int(),
      /** Score per section, in the order of `sections`. */
      sectionScores: z.array(z.number()),
    }),
  ),
  /** Across every fully marked attempt, weakest topic first. */
  topics: z.array(scoreBreakdownSchema.extend({ subject: z.string(), accuracy: z.number() })),
  average: z.number().nullable(),
  highest: z.number().nullable(),
});
export type AssessmentResults = z.infer<typeof assessmentResultsSchema>;
export const assessmentResultsResponseSchema = dataEnvelope(assessmentResultsSchema);


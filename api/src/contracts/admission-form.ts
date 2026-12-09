import { z } from 'zod';
import { dataEnvelope } from './envelope.js';

/*
 * The website's admission form as the academy administrator sets it up. The questions needed
 * to create the accounts (student name, class, parent name, email, phone, password, consent)
 * are always asked; everything else here is the academy's choice.
 */

export const FORM_QUESTION_TYPES = ['text', 'textarea', 'select', 'date', 'number'] as const;
export type FormQuestionType = (typeof FORM_QUESTION_TYPES)[number];
export const FORM_QUESTION_TYPE_LABELS: Record<FormQuestionType, string> = {
  text: 'Short answer',
  textarea: 'Paragraph',
  select: 'Choose from a list',
  date: 'Date',
  number: 'Number',
};

export const MAX_FORM_QUESTIONS = 20;
/** Longest answer the website accepts to one of the academy's own questions. */
export const MAX_FORM_ANSWER = 1_000;

export const admissionFormQuestionSchema = z
  .object({
    /** Stable key for the answer; letters, digits and dashes. */
    id: z.string().regex(/^[a-z0-9-]{1,40}$/, 'Use lowercase letters, digits and dashes'),
    label: z.string().trim().min(1, 'Every question needs a label').max(120),
    type: z.enum(FORM_QUESTION_TYPES),
    required: z.boolean(),
    help: z.string().trim().max(200).default(''),
    /** The choices of a "select" question. */
    options: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  })
  .refine((question) => question.type !== 'select' || question.options.length > 0, {
    message: 'A list question needs at least one choice',
    path: ['options'],
  });
export type AdmissionFormQuestion = z.infer<typeof admissionFormQuestionSchema>;

export const admissionFormSettingsSchema = z
  .object({
    /** Whether the website takes applications. */
    open: z.boolean(),
    title: z.string().trim().min(1).max(120),
    intro: z.string().trim().max(1_000),
    /** Shown after the form is sent. */
    successMessage: z.string().trim().max(500),
    /** Programme choices. Empty: the courses listed on the website. */
    programmes: z.array(z.string().trim().min(1).max(80)).max(30),
    askDateOfBirth: z.boolean(),
    askCurrentSchool: z.boolean(),
    askMessage: z.boolean(),
    questions: z.array(admissionFormQuestionSchema).max(MAX_FORM_QUESTIONS),
  })
  .refine((settings) => new Set(settings.questions.map((question) => question.id)).size === settings.questions.length, {
    message: 'Two questions have the same key',
    path: ['questions'],
  });
export type AdmissionFormSettings = z.infer<typeof admissionFormSettingsSchema>;
export const admissionFormSettingsResponseSchema = dataEnvelope(admissionFormSettingsSchema);

export const DEFAULT_ADMISSION_FORM: AdmissionFormSettings = {
  open: true,
  title: 'Apply for admission',
  intro: 'Tell us about the student. We will call you to talk about the right batch.',
  successMessage: 'Thank you! We have received your application and will contact you soon.',
  programmes: [],
  askDateOfBirth: true,
  askCurrentSchool: true,
  askMessage: true,
  questions: [],
};

/** One answer to the academy's own questions, as stored on the application. */
export const admissionAnswerSchema = z.object({ fieldId: z.string(), label: z.string(), value: z.string() });
export type AdmissionAnswer = z.infer<typeof admissionAnswerSchema>;

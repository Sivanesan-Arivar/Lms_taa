import { z } from 'zod';
import { MAX_FORM_ANSWER, admissionAnswerSchema, admissionFormSettingsSchema } from './admission-form.js';
import { emailSchema, newPasswordSchema } from './auth.js';
import { dataEnvelope, paginationMetaSchema } from './envelope.js';

/*
 * Admissions: a family applies on the website (which also creates the parent's account), the
 * academy works the application through its stages in the administration portal, and an
 * admitted applicant becomes a student linked to that parent.
 */

export const ADMISSION_STATUSES = ['NEW', 'CONTACTED', 'ASSESSMENT', 'ADMITTED', 'NOT_ADMITTED', 'WITHDRAWN'] as const;
export type AdmissionStatus = (typeof ADMISSION_STATUSES)[number];
export const admissionStatusSchema = z.enum(ADMISSION_STATUSES);

export const admissionStatusLabels: Record<AdmissionStatus, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  ASSESSMENT: 'Test / visit',
  ADMITTED: 'Admitted',
  NOT_ADMITTED: 'Not admitted',
  WITHDRAWN: 'Withdrawn',
};

/** What a parent is told about each stage. */
export const admissionStatusForParents: Record<AdmissionStatus, string> = {
  NEW: 'We have received your application and will contact you soon.',
  CONTACTED: 'The academy has been in touch about your application.',
  ASSESSMENT: 'An entrance test or visit is being arranged.',
  ADMITTED: 'Admitted. Your child can now sign in with Student Login.',
  NOT_ADMITTED: 'The academy could not offer a place this time.',
  WITHDRAWN: 'This application was withdrawn.',
};

export const ADMISSION_GRADES = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'Completed Class 12',
] as const;

const text = (max: number) => z.string().trim().max(max);
const requiredText = (max: number) => z.string().trim().min(1, 'Required').max(max);
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9 -]{6,18}[0-9]$/, 'Enter a phone number, for example 98765 43210');

// ---- Website ----

/** Whether the website may take applications, for which academy, and the form it set up. */
export const admissionFormInfoSchema = z.object({
  open: z.boolean(),
  academyName: z.string().nullable(),
  /** Null when no academy takes applications from the website. */
  form: admissionFormSettingsSchema.nullable(),
  /** Spam protection: send back with the application. Valid for a day, and not at once. */
  formToken: z.string(),
});
export const admissionFormInfoResponseSchema = dataEnvelope(admissionFormInfoSchema);

export const admissionApplyRequestSchema = z.object({
  studentName: requiredText(120),
  dateOfBirth: z.iso.date().optional(),
  grade: z.enum(ADMISSION_GRADES),
  programme: requiredText(80),
  currentSchool: text(160).default(''),
  parentName: requiredText(120),
  /** Also the parent's sign-in. */
  email: emailSchema,
  phone: phoneSchema,
  /** The parent's new password for Parent Login. */
  password: newPasswordSchema,
  message: text(2000).default(''),
  /** Answers to the academy's own questions, by question key. Checked against the form. */
  answers: z.record(z.string().max(40), z.string().trim().max(MAX_FORM_ANSWER)).default({}),
  /** The parent agrees to be contacted about the application. */
  consent: z.literal(true, 'Please agree to be contacted about this application'),
  /** The formToken from GET /admissions/form. Without a valid one the application is refused. */
  formToken: z.string().max(200).optional(),
  /** Spam trap: a field people never see. Anything in it marks the sender as a bot. */
  website: z.string().max(500).default(''),
});
export type AdmissionApplyRequest = z.input<typeof admissionApplyRequestSchema>;

export const admissionApplyResponseSchema = dataEnvelope(z.object({ id: z.string() }));

// ---- Administration (CRM) ----

export const admissionSummarySchema = z.object({
  id: z.string(),
  studentName: z.string(),
  grade: z.string(),
  programme: z.string(),
  parentName: z.string(),
  email: z.string(),
  phone: z.string(),
  status: admissionStatusSchema,
  nextFollowUpOn: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdmissionSummary = z.infer<typeof admissionSummarySchema>;

export const admissionNoteSchema = z.object({
  id: z.string(),
  /** NOTE: written by staff; STATUS: recorded automatically when the stage changes. */
  kind: z.enum(['NOTE', 'STATUS']),
  text: z.string(),
  author: z.string().nullable(),
  createdAt: z.string(),
});
export type AdmissionNote = z.infer<typeof admissionNoteSchema>;

export const admissionDetailSchema = admissionSummarySchema.extend({
  dateOfBirth: z.string().nullable(),
  currentSchool: z.string(),
  message: z.string(),
  /** Answers to the academy's own questions on the form. */
  answers: z.array(admissionAnswerSchema),
  /** The student account created on admission. */
  student: z.object({ membershipId: z.string(), fullName: z.string(), email: z.string() }).nullable(),
  notes: z.array(admissionNoteSchema),
});
export type AdmissionDetail = z.infer<typeof admissionDetailSchema>;
export const admissionDetailResponseSchema = dataEnvelope(admissionDetailSchema);

export const admissionListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  status: admissionStatusSchema.optional(),
  /** Matches student name, parent name, email or phone. */
  q: z.string().trim().max(120).optional(),
});

export const admissionListResponseSchema = z.object({
  data: z.array(admissionSummarySchema),
  meta: paginationMetaSchema,
  /** How many applications are at each stage, whatever the filter. */
  counts: z.record(admissionStatusSchema, z.number().int()),
});

export const updateAdmissionRequestSchema = z
  .object({
    /** ADMITTED is reached only through the admit action, which creates the student. */
    status: z.enum(['NEW', 'CONTACTED', 'ASSESSMENT', 'NOT_ADMITTED', 'WITHDRAWN']).optional(),
    nextFollowUpOn: z.iso.date().nullable().optional(),
  })
  .refine((body) => body.status !== undefined || body.nextFollowUpOn !== undefined, 'Nothing to change');

export const addAdmissionNoteRequestSchema = z.object({ text: requiredText(4000) });

export const admitRequestSchema = z.object({
  studentName: requiredText(120),
  /** The student's own sign-in for Student Login. */
  email: emailSchema,
  password: newPasswordSchema,
  /** Optionally put the student straight into a class. */
  classId: z.uuid().optional(),
  relationship: requiredText(40).default('Parent'),
});

// ---- Parent portal ----

export const myApplicationSchema = z.object({
  id: z.string(),
  studentName: z.string(),
  grade: z.string(),
  programme: z.string(),
  status: admissionStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type MyApplication = z.infer<typeof myApplicationSchema>;
export const myApplicationListResponseSchema = dataEnvelope(z.array(myApplicationSchema));

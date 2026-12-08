import { z } from 'zod';
import { dataEnvelope, listEnvelope } from './envelope.js';

const named = z.object({ id: z.string(), name: z.string() });
const person = z.object({ membershipId: z.string(), fullName: z.string(), email: z.string() });
const instant = z.iso.datetime({ offset: true });

// ---- Attendance ----
export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export const attendanceLabels: Record<AttendanceStatus, string> = {
  PRESENT: 'Present',
  ABSENT: 'Absent',
  LATE: 'Late',
  EXCUSED: 'Excused',
};

export const attendanceQuerySchema = z.object({ date: z.iso.date() });
export const saveAttendanceRequestSchema = z.object({
  date: z.iso.date(),
  records: z
    .array(
      z.object({
        membershipId: z.uuid(),
        status: z.enum(ATTENDANCE_STATUSES),
        note: z.string().trim().max(200).optional(),
      }),
    )
    .max(500),
});

/** The register of one class on one day: every student of the class, marked or not. */
export const attendanceRegisterSchema = z.object({
  date: z.string(),
  taken: z.boolean(),
  records: z.array(z.object({ student: person, status: z.enum(ATTENDANCE_STATUSES).nullable(), note: z.string() })),
});
export type AttendanceRegister = z.infer<typeof attendanceRegisterSchema>;
export const attendanceRegisterResponseSchema = dataEnvelope(attendanceRegisterSchema);

export const attendanceOverviewSchema = z.object({
  summary: z.object({
    present: z.number(),
    absent: z.number(),
    late: z.number(),
    excused: z.number(),
    total: z.number(),
  }),
  /** Newest first. */
  records: z.array(
    z.object({ date: z.string(), className: z.string(), status: z.enum(ATTENDANCE_STATUSES), note: z.string() }),
  ),
});
export type AttendanceOverview = z.infer<typeof attendanceOverviewSchema>;
export const attendanceOverviewResponseSchema = dataEnvelope(attendanceOverviewSchema);

// ---- Assignments ----
/** A homework image: one a teacher added, or a photo a student handed in. */
export const homeworkImageSchema = z.object({ id: z.string(), name: z.string() });
export type HomeworkImage = z.infer<typeof homeworkImageSchema>;
/** At most this many images on one assignment, and on one hand-in. */
export const MAX_HOMEWORK_IMAGES = 10;

export const assignmentInputSchema = z.object({
  title: z.string().trim().min(1).max(160),
  instructions: z.string().trim().max(10_000).optional(),
  dueAt: instant,
  maxPoints: z.number().int().min(1).max(1000),
  classIds: z.array(z.uuid()).max(100).optional(),
});
export const assignmentUpdateSchema = assignmentInputSchema.partial().extend({
  status: z.enum(['DRAFT', 'PUBLISHED']).optional(),
});

export const assignmentSchema = z.object({
  id: z.string(),
  title: z.string(),
  instructions: z.string(),
  dueAt: z.string(),
  maxPoints: z.number(),
  status: z.enum(['DRAFT', 'PUBLISHED']),
  classes: z.array(named),
  submissionCount: z.number(),
  toGradeCount: z.number(),
  /** Images the teacher added to the homework. */
  images: z.array(homeworkImageSchema),
});
export type Assignment = z.infer<typeof assignmentSchema>;
export const assignmentResponseSchema = dataEnvelope(assignmentSchema);
export const assignmentListResponseSchema = listEnvelope(assignmentSchema);

const submissionBody = z.object({
  id: z.string(),
  text: z.string(),
  file: z.object({ name: z.string(), mimeType: z.string(), sizeBytes: z.number() }).nullable(),
  /** Photos of handwritten pages. */
  images: z.array(homeworkImageSchema),
  submittedAt: z.string(),
  /** Handed in after the due time. */
  late: z.boolean(),
  points: z.number().nullable(),
  feedback: z.string(),
  gradedAt: z.string().nullable(),
});
export const submissionSchema = submissionBody.extend({ student: person });
export type Submission = z.infer<typeof submissionSchema>;
export const submissionResponseSchema = dataEnvelope(submissionSchema);
export const submissionListResponseSchema = dataEnvelope(z.array(submissionSchema));

export const gradeSubmissionRequestSchema = z.object({
  points: z.number().int().min(0).max(1000),
  feedback: z.string().trim().max(4_000).optional(),
});
export const submitAssignmentRequestSchema = z.object({ text: z.string().trim().max(20_000) });

export const myAssignmentSchema = z.object({
  id: z.string(),
  title: z.string(),
  instructions: z.string(),
  dueAt: z.string(),
  maxPoints: z.number(),
  /** Images the teacher added to the homework. */
  images: z.array(homeworkImageSchema),
  submission: submissionBody.nullable(),
});
export type MyAssignment = z.infer<typeof myAssignmentSchema>;
export const myAssignmentResponseSchema = dataEnvelope(myAssignmentSchema);
export const myAssignmentListResponseSchema = dataEnvelope(z.array(myAssignmentSchema));

// ---- Calendar ----
export const eventInputSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2_000).optional(),
  startsAt: instant,
  endsAt: instant.nullable().optional(),
  /** Omit or null for an event that concerns the whole academy. */
  classId: z.uuid().nullable().optional(),
});
export const eventSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  startsAt: z.string(),
  endsAt: z.string().nullable(),
  class: named.nullable(),
});
export type CalendarEvent = z.infer<typeof eventSchema>;
export const eventResponseSchema = dataEnvelope(eventSchema);
export const eventListResponseSchema = listEnvelope(eventSchema);

export const CALENDAR_KINDS = ['EVENT', 'ASSIGNMENT', 'ASSESSMENT'] as const;
export const calendarQuerySchema = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() });
/** One dated thing: an event, an assignment's due time, or an assessment's opening. */
export const calendarItemSchema = z.object({
  id: z.string(),
  kind: z.enum(CALENDAR_KINDS),
  title: z.string(),
  startsAt: z.string(),
  endsAt: z.string().nullable(),
  detail: z.string(),
});
export type CalendarItem = z.infer<typeof calendarItemSchema>;
export const calendarResponseSchema = dataEnvelope(z.array(calendarItemSchema));

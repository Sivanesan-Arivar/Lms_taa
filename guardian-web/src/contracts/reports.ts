import { z } from 'zod';
import { ATTEMPT_STATUSES } from './assessments.js';
import { courseSchema } from './courses.js';
import { dataEnvelope } from './envelope.js';
import { attendanceOverviewSchema, calendarItemSchema, myAssignmentSchema } from './schoollife.js';

const person = z.object({ membershipId: z.string(), fullName: z.string(), email: z.string() });

/** One handed-in assessment. The score is present only once fully marked. */
export const resultSchema = z.object({
  attemptId: z.string(),
  title: z.string(),
  status: z.enum(ATTEMPT_STATUSES),
  score: z.number().nullable(),
  maxScore: z.number(),
  submittedAt: z.string().nullable(),
});
export type Result = z.infer<typeof resultSchema>;

/**
 * Everything about one student in one response: used by the student for themselves and by a
 * guardian for a linked child. It never contains answer keys or other students' data.
 */
export const studentOverviewSchema = z.object({
  student: person,
  classes: z.array(z.string()),
  courses: z.array(courseSchema),
  attendance: attendanceOverviewSchema,
  assignments: z.array(myAssignmentSchema),
  results: z.array(resultSchema),
  /** The next 30 days. */
  upcoming: z.array(calendarItemSchema),
});
export type StudentOverview = z.infer<typeof studentOverviewSchema>;
export const studentOverviewResponseSchema = dataEnvelope(studentOverviewSchema);

// ---- Staff reports ----
export const academyStatsSchema = z.object({
  students: z.number(),
  teachers: z.number(),
  guardians: z.number(),
  classes: z.number(),
  publishedCourses: z.number(),
  publishedAssessments: z.number(),
  /** Work waiting for a teacher: written answers and assignment submissions. */
  toMark: z.number(),
  /** Share of "present" or "late" marks in the last 30 days, 0 to 100; null with no marks. */
  attendanceRate: z.number().nullable(),
});
export type AcademyStats = z.infer<typeof academyStatsSchema>;
export const academyStatsResponseSchema = dataEnvelope(academyStatsSchema);

export const classReportRowSchema = z.object({
  student: person,
  attendance: z.object({
    present: z.number(),
    absent: z.number(),
    late: z.number(),
    excused: z.number(),
    total: z.number(),
    rate: z.number().nullable(),
  }),
  assessments: z.object({ taken: z.number(), marked: z.number(), averagePercent: z.number().nullable() }),
  assignments: z.object({ submitted: z.number(), marked: z.number(), averagePercent: z.number().nullable() }),
});
export type ClassReportRow = z.infer<typeof classReportRowSchema>;
export const classReportSchema = z.object({
  class: z.object({ id: z.string(), name: z.string(), academicYearName: z.string() }),
  rows: z.array(classReportRowSchema),
});
export type ClassReport = z.infer<typeof classReportSchema>;
export const classReportResponseSchema = dataEnvelope(classReportSchema);

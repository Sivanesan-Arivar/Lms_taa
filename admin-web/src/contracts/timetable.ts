import { z } from 'zod';
import { dataEnvelope, listEnvelope } from './envelope.js';

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time such as 09:30');

/** Only https links to the live class, so a saved link can never run a script. */
export const meetingUrlSchema = z
  .string()
  .trim()
  .max(500)
  .regex(/^$|^https:\/\/\S+$/i, 'Use the https:// link of the online class');

export const timetableSlotInputSchema = z
  .object({
    classId: z.uuid(),
    /** 1 is Monday, 7 is Sunday. */
    weekday: z.coerce.number().int().min(1).max(7),
    startTime: clock,
    endTime: clock,
    subjectId: z.uuid().nullable().optional(),
    teacherMembershipId: z.uuid().nullable().optional(),
    room: z.string().trim().max(60).optional(),
    meetingUrl: meetingUrlSchema.optional(),
  })
  .refine((slot) => slot.endTime > slot.startTime, { message: 'The end time must be after the start time', path: ['endTime'] });
export const timetableSlotUpdateSchema = z
  .object({
    classId: z.uuid().optional(),
    weekday: z.coerce.number().int().min(1).max(7).optional(),
    startTime: clock.optional(),
    endTime: clock.optional(),
    subjectId: z.uuid().nullable().optional(),
    teacherMembershipId: z.uuid().nullable().optional(),
    room: z.string().trim().max(60).optional(),
    meetingUrl: meetingUrlSchema.optional(),
  });

export const timetableSlotSchema = z.object({
  id: z.string(),
  classId: z.string(),
  className: z.string(),
  weekday: z.number().int(),
  startTime: z.string(),
  endTime: z.string(),
  subject: z.object({ id: z.string(), name: z.string() }).nullable(),
  teacher: z.object({ membershipId: z.string(), fullName: z.string() }).nullable(),
  room: z.string(),
  meetingUrl: z.string(),
});
export type TimetableSlot = z.infer<typeof timetableSlotSchema>;
export const timetableSlotResponseSchema = dataEnvelope(timetableSlotSchema);
export const timetableSlotListResponseSchema = listEnvelope(timetableSlotSchema);
export const myTimetableResponseSchema = dataEnvelope(z.array(timetableSlotSchema));

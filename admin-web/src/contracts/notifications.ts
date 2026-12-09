import { z } from 'zod';
import { dataEnvelope, listEnvelope } from './envelope.js';

// ---------------------------------------------------------------------------
// The student directory: every student with their classes and guardians, so staff can find
// who to contact and see which students still have no guardian linked.
// ---------------------------------------------------------------------------

export const directoryQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  classId: z.uuid().optional(),
  /** `true`: only students with no guardian linked yet. */
  withoutGuardian: z.enum(['true', 'false']).optional(),
});

export const directoryStudentSchema = z.object({
  membershipId: z.string(),
  fullName: z.string(),
  email: z.string(),
  classes: z.array(z.object({ id: z.string(), name: z.string() })),
  guardians: z.array(
    z.object({ membershipId: z.string(), fullName: z.string(), email: z.string(), relationship: z.string() }),
  ),
});
export type DirectoryStudent = z.infer<typeof directoryStudentSchema>;
export const directoryListResponseSchema = listEnvelope(directoryStudentSchema);

// ---------------------------------------------------------------------------
// Notifications staff send to students and their guardians.
// ---------------------------------------------------------------------------

export const MAX_NOTIFICATION_STUDENTS = 1000;

export const notificationSendSchema = z
  .object({
    title: z.string().trim().min(1, 'Give the notification a title').max(120),
    body: z.string().trim().min(1, 'Write the message').max(4_000),
    /** Every student of these classes... */
    classIds: z.array(z.uuid()).max(50).default([]),
    /** ...and these students. */
    studentIds: z.array(z.uuid()).max(MAX_NOTIFICATION_STUDENTS).default([]),
    toStudents: z.boolean().default(true),
    toGuardians: z.boolean().default(true),
    /** Also send it by email (best effort; the in-app notification is always kept). */
    alsoEmail: z.boolean().default(false),
  })
  .refine((input) => input.classIds.length + input.studentIds.length > 0, {
    message: 'Choose at least one class or student',
    path: ['classIds'],
  })
  .refine((input) => input.toStudents || input.toGuardians, {
    message: 'Send it to students, guardians or both',
    path: ['toStudents'],
  });
export type NotificationSend = z.input<typeof notificationSendSchema>;

const personRef = z.object({ membershipId: z.string(), fullName: z.string() });

export const notificationSendResultSchema = dataEnvelope(
  z.object({
    id: z.string(),
    students: z.number().int(),
    guardians: z.number().int(),
    /** Students in the audience whose guardians could not be told: none is linked yet. */
    withoutGuardian: z.array(personRef),
  }),
);

/** A notification as staff see it in the sent list. */
export const sentNotificationSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  sentBy: z.string(),
  createdAt: z.string(),
  recipients: z.number().int(),
  read: z.number().int(),
});
export type SentNotification = z.infer<typeof sentNotificationSchema>;
export const sentNotificationListResponseSchema = listEnvelope(sentNotificationSchema);

/** One notification in a student's or guardian's inbox. `id` is the inbox entry. */
export const myNotificationSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  sentBy: z.string(),
  createdAt: z.string(),
  readAt: z.string().nullable(),
  /** For a guardian: the child it is about. Null for the student's own copy. */
  about: personRef.nullable(),
});
export type MyNotification = z.infer<typeof myNotificationSchema>;
export const myNotificationsResponseSchema = dataEnvelope(
  z.object({ unread: z.number().int(), items: z.array(myNotificationSchema) }),
);

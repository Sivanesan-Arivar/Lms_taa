// Notifications: who a message reaches (students of classes, chosen students, their
// guardians), the directory staff search, and the optional email copy.
import type { Prisma } from '@prisma/client';
import type { DirectoryStudent } from '../../contracts/index.js';
import type { Logger } from '../../lib/logger.js';
import type { Mailer } from '../../lib/mailer.js';
import type { TenantClient } from '../../lib/tenant.js';
import { notFound } from '../shared/errors.js';

export interface Audience {
  classIds: string[];
  studentIds: string[];
  toStudents: boolean;
  toGuardians: boolean;
}

/** The classes and students the sender may reach (a teacher: their own classes only). */
export interface Reach {
  classes: Prisma.ClassGroupWhereInput;
  students: Prisma.AcademyMembershipWhereInput;
}

export interface Recipient {
  membershipId: string;
  studentMembershipId: string;
  email: string;
  kind: 'STUDENT' | 'GUARDIAN';
}

/**
 * Every active student of the chosen classes plus the chosen students, then (if wanted) the
 * students themselves and their linked guardians. A guardian of several students in the
 * audience gets one copy, about the first of them. Unknown classes or students, and ones the
 * sender may not reach, are refused.
 */
export async function resolveAudience(db: TenantClient, audience: Audience, reach: Reach) {
  const classIds = [...new Set(audience.classIds)];
  if (
    classIds.length > 0 &&
    (await db.classGroup.count({ where: { AND: [{ id: { in: classIds } }, reach.classes] } })) !== classIds.length
  ) {
    throw notFound('Class');
  }
  const chosen = [...new Set(audience.studentIds)];
  const students = await db.academyMembership.findMany({
    where: {
      AND: [
        {
          role: 'STUDENT',
          status: 'ACTIVE',
          OR: [
            ...(chosen.length > 0 ? [{ id: { in: chosen } }] : []),
            ...(classIds.length > 0 ? [{ classes: { some: { classGroupId: { in: classIds } } } }] : []),
          ],
        },
        reach.students,
      ],
    },
    include: { user: true },
    orderBy: [{ user: { fullName: 'asc' } }, { id: 'asc' }],
  });
  if (chosen.some((id) => !students.some((student) => student.id === id))) throw notFound('Student');

  const links = audience.toGuardians
    ? await db.guardianLink.findMany({
        where: { studentMembershipId: { in: students.map((student) => student.id) }, guardian: { status: 'ACTIVE' } },
        include: { guardian: { include: { user: true } } },
        orderBy: { createdAt: 'asc' },
      })
    : [];

  const recipients: Recipient[] = [];
  if (audience.toStudents) {
    for (const student of students) {
      recipients.push({ membershipId: student.id, studentMembershipId: student.id, email: student.user.email, kind: 'STUDENT' });
    }
  }
  const guardiansSeen = new Set<string>();
  for (const student of students) {
    for (const link of links.filter((entry) => entry.studentMembershipId === student.id)) {
      if (guardiansSeen.has(link.guardianMembershipId)) continue;
      guardiansSeen.add(link.guardianMembershipId);
      recipients.push({
        membershipId: link.guardianMembershipId,
        studentMembershipId: student.id,
        email: link.guardian.user.email,
        kind: 'GUARDIAN',
      });
    }
  }
  const linked = new Set(links.map((link) => link.studentMembershipId));
  const withoutGuardian = audience.toGuardians
    ? students.filter((student) => !linked.has(student.id)).map((student) => ({ membershipId: student.id, fullName: student.user.fullName }))
    : [];

  return { students, recipients, withoutGuardian };
}

/** Sends the email copies one by one; a failure is logged and never undoes the notification. */
export async function emailCopies(
  mailer: Mailer,
  logger: Logger,
  recipients: Recipient[],
  message: { title: string; body: string; academyName: string; sender: string },
) {
  for (const recipient of recipients) {
    try {
      await mailer.send({
        to: recipient.email,
        subject: `${message.academyName}: ${message.title}`,
        text: `${message.body}\n\n— ${message.sender}, ${message.academyName}\n`,
      });
    } catch (error) {
      logger.warn({ err: error }, 'notification email could not be sent');
    }
  }
}

// ------------------------------------------------------------------ directory

export const directoryInclude = {
  user: true,
  classes: { include: { classGroup: true }, orderBy: { createdAt: 'asc' } },
  guardedBy: { include: { guardian: { include: { user: true } } }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.AcademyMembershipInclude;
type DirectoryRow = Prisma.AcademyMembershipGetPayload<{ include: typeof directoryInclude }>;

export const toDirectoryStudent = (row: DirectoryRow): DirectoryStudent => ({
  membershipId: row.id,
  fullName: row.user.fullName,
  email: row.user.email,
  classes: row.classes.map((link) => ({ id: link.classGroup.id, name: link.classGroup.name })),
  guardians: row.guardedBy.map((link) => ({
    membershipId: link.guardian.id,
    fullName: link.guardian.user.fullName,
    email: link.guardian.user.email,
    relationship: link.relationship,
  })),
});

/** Students matching a name or email (their own or a guardian's), a class, or no guardian yet. */
export function directoryWhere(query: { search?: string; classId?: string; withoutGuardian?: string }): Prisma.AcademyMembershipWhereInput {
  const search = query.search?.trim();
  return {
    role: 'STUDENT',
    status: 'ACTIVE',
    ...(query.classId ? { classes: { some: { classGroupId: query.classId } } } : {}),
    ...(query.withoutGuardian === 'true' ? { guardedBy: { none: {} } } : {}),
    ...(search
      ? {
          OR: [
            { user: { fullName: { contains: search, mode: 'insensitive' } } },
            { user: { email: { contains: search, mode: 'insensitive' } } },
            { guardedBy: { some: { guardian: { user: { fullName: { contains: search, mode: 'insensitive' } } } } } },
          ],
        }
      : {}),
  };
}

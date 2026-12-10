// What a staff member may reach: an administrator every class; a teacher only the classes they
// are assigned to (class teachers) and the students in them. Anything else is "not found".
import type { Prisma } from '@prisma/client';
import type { TenantClient } from '../../lib/tenant.js';
import type { Scoped } from './access.js';
import { notFound } from './errors.js';

/** True when the caller sees only their own classes (a teacher), false for administrators. */
export const limitedToOwnClasses = (auth: Scoped): boolean => auth.membership.role === 'TEACHER';

/** Classes taught by this membership. */
const taughtBy = (membershipId: string): Prisma.ClassGroupWhereInput => ({
  teachers: { some: { teacherMembershipId: membershipId } },
});

/** Filter on classes: the teacher's own, or every class for an administrator. */
export function classesReached(auth: Scoped): Prisma.ClassGroupWhereInput {
  return limitedToOwnClasses(auth) ? taughtBy(auth.membership.id) : {};
}

/** Filter on student memberships: students of the teacher's classes, or every student. */
export function studentsReached(auth: Scoped): Prisma.AcademyMembershipWhereInput {
  return limitedToOwnClasses(auth) ? { classes: { some: { classGroup: taughtBy(auth.membership.id) } } } : {};
}

/**
 * Filter for work set for classes (assessments, homework): set for one of the teacher's classes,
 * or not yet set for any class. Administrators see everything.
 */
export function classWorkReached(auth: Scoped) {
  return limitedToOwnClasses(auth)
    ? { OR: [{ classes: { none: {} } }, { classes: { some: { classGroup: taughtBy(auth.membership.id) } } }] }
    : {};
}

/**
 * Filter for things that belong to the whole academy or to one class (calendar events, study
 * material): academy-wide ones and the teacher's own classes.
 */
export function academyOrOwnClass(auth: Scoped) {
  return limitedToOwnClasses(auth)
    ? { OR: [{ classGroupId: null }, { classGroup: taughtBy(auth.membership.id) }] }
    : {};
}

/** Ids of the teacher's classes, or null for an administrator (every class). */
export async function ownClassIds(db: TenantClient, auth: Scoped): Promise<string[] | null> {
  if (!limitedToOwnClasses(auth)) return null;
  const rows = await db.classTeacher.findMany({
    where: { teacherMembershipId: auth.membership.id },
    select: { classGroupId: true },
  });
  return rows.map((row) => row.classGroupId);
}

/** The class, if it exists in the academy and the caller may reach it; otherwise 404. */
export async function requireReachedClass(db: TenantClient, auth: Scoped, classId: string) {
  const row = await db.classGroup.findFirst({ where: { id: classId, ...classesReached(auth) } });
  if (!row) throw notFound('Class');
  return row;
}

/** Every listed class must be one the caller may reach; returns the distinct ids. */
export async function requireReachedClasses(db: TenantClient, auth: Scoped, classIds: string[]): Promise<string[]> {
  const ids = [...new Set(classIds)];
  if (ids.length > 0 && (await db.classGroup.count({ where: { id: { in: ids }, ...classesReached(auth) } })) !== ids.length) {
    throw notFound('Class');
  }
  return ids;
}

/** The student must be in one of the teacher's classes (any student for administrators). */
export async function requireReachedStudent(db: TenantClient, auth: Scoped, studentMembershipId: string): Promise<void> {
  const found = await db.academyMembership.findFirst({
    where: { id: studentMembershipId, role: 'STUDENT', ...studentsReached(auth) },
    select: { id: true },
  });
  if (!found) throw notFound('Student');
}

/**
 * The classes to store when a teacher changes the classes of shared work: the ones they chose
 * (all must be their own), plus classes already linked that belong to other teachers, which a
 * teacher can neither see nor remove. Administrators set the list as given.
 */
export async function mergeClassChoice(
  db: TenantClient,
  auth: Scoped,
  linkedClassIds: string[],
  chosenClassIds: string[],
): Promise<string[]> {
  const chosen = await requireReachedClasses(db, auth, chosenClassIds);
  const own = await ownClassIds(db, auth);
  if (own === null) return chosen;
  const kept = linkedClassIds.filter((id) => !own.includes(id));
  return [...new Set([...chosen, ...kept])];
}

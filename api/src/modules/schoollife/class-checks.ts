// Class lookups shared by attendance, assignments and calendar: existence checks and membership.
import type { TenantClient } from '../../lib/tenant.js';
import { notFound } from '../shared/errors.js';

/** Classes a student belongs to. */
export async function classIdsOf(db: TenantClient, studentMembershipId: string): Promise<string[]> {
  const rows = await db.classStudent.findMany({ where: { studentMembershipId }, select: { classGroupId: true } });
  return rows.map((row) => row.classGroupId);
}

export async function requireClass(db: TenantClient, id: string) {
  const row = await db.classGroup.findFirst({ where: { id } });
  if (!row) throw notFound('Class');
  return row;
}

/** The distinct ids, after checking every one is a class of the academy. */
export async function checkClasses(db: TenantClient, classIds: string[]): Promise<string[]> {
  const ids = [...new Set(classIds)];
  if (ids.length > 0 && (await db.classGroup.count({ where: { id: { in: ids } } })) !== ids.length) {
    throw notFound('Class');
  }
  return ids;
}

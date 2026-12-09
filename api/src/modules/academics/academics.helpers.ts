// Helpers shared by the academic-structure routes: readers, paging, periods, write errors, lookups.
import { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { ERROR_CODES, paginationQuerySchema, type MembershipRole } from '../../contracts/index.js';
import { AppError } from '../../lib/errors.js';
import type { TenantClient } from '../../lib/tenant.js';
import { notFound } from '../shared/errors.js';

/** Administrators manage the structure; teachers may read it. */
export const READERS: MembershipRole[] = ['ACADEMY_ADMIN', 'TEACHER'];

export function assertPeriod(startsOn: string, endsOn: string): void {
  if (endsOn < startsOn) {
    throw new AppError(400, ERROR_CODES.VALIDATION, 'The end date cannot be before the start date', [
      { path: 'endsOn', message: 'The end date cannot be before the start date' },
    ]);
  }
}

/** Turns database constraint failures into the documented API errors. */
export async function write<T>(what: string, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, `${what} already exists`);
      if (error.code === 'P2003') throw new AppError(409, ERROR_CODES.CONFLICT, `${what} is still in use`);
      if (error.code === 'P2025') throw notFound(what);
    }
    throw error;
  }
}

export function paging(req: Request) {
  const { page, pageSize } = paginationQuerySchema.parse(req.query);
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

/** A membership of the caller's academy holding the given role, or 404. */
export async function memberWithRole(db: TenantClient, id: string, role: MembershipRole, what: string) {
  const member = await db.academyMembership.findFirst({
    where: { id, role, status: 'ACTIVE' },
    include: { user: true },
  });
  if (!member) throw notFound(what);
  return member;
}

export async function yearMustExist(db: TenantClient, id: string): Promise<void> {
  if (!(await db.academicYear.findFirst({ where: { id } }))) throw notFound('Academic year');
}

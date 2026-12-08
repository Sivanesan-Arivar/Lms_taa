import { Prisma, type PrismaClient } from '@prisma/client';
import {
  ERROR_CODES,
  type CreateMemberRequest,
  type Member,
  type MembershipRole,
} from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import { hashPassword } from '../../lib/password.js';
import { generateToken } from '../../lib/tokens.js';
import { forAcademy } from '../../lib/tenant.js';

interface MemberRow {
  id: string;
  userId: string;
  role: MembershipRole;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: Date;
  user: { email: string; fullName: string };
}

function toMember(row: MemberRow): Member {
  return {
    id: row.id,
    userId: row.userId,
    email: row.user.email,
    fullName: row.user.fullName,
    role: row.role,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Who is performing the action. academyId always comes from the session, or a system admin's own action. */
export interface Actor {
  academyId: string;
  userId: string;
  membershipId?: string;
  ip?: string;
}

const notFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Member not found');

export async function listMembers(
  prisma: PrismaClient,
  academyId: string,
  { page, pageSize, role }: { page: number; pageSize: number; role?: MembershipRole },
): Promise<{ data: Member[]; total: number }> {
  const db = forAcademy(prisma, academyId);
  const where = role ? { role } : {};
  const [rows, total] = await Promise.all([
    db.academyMembership.findMany({
      where,
      include: { user: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.academyMembership.count({ where }),
  ]);
  return { data: rows.map(toMember), total };
}

/** A member of another academy is reported as not found, so its existence is not revealed. */
export async function getMember(prisma: PrismaClient, academyId: string, id: string): Promise<Member> {
  const row = await forAcademy(prisma, academyId).academyMembership.findFirst({
    where: { id },
    include: { user: true },
  });
  if (!row) throw notFound();
  return toMember(row);
}

/**
 * Adds a person to the actor's academy. A new email creates a user; an email that already has
 * an account gains a membership here and keeps its existing name and password.
 */
export async function addMember(
  prisma: PrismaClient,
  actor: Actor,
  input: CreateMemberRequest,
): Promise<Member> {
  let user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    // Invited people get a random password nobody knows until they set their own from the email.
    const passwordHash = await hashPassword(input.password ?? generateToken());
    try {
      user = await prisma.user.create({
        data: { email: input.email, fullName: input.fullName, passwordHash },
      });
    } catch (error) {
      // Lost a race with another request creating the same email.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
      user = await prisma.user.findUniqueOrThrow({ where: { email: input.email } });
    }
  }

  const db = forAcademy(prisma, actor.academyId);
  let row: MemberRow;
  try {
    row = await db.academyMembership.create({
      // academyId is stamped by the tenant-scoped client.
      data: { academyId: actor.academyId, userId: user.id, role: input.role },
      include: { user: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'This person already has that role in this academy');
    }
    throw error;
  }

  await recordAudit(prisma, {
    academyId: actor.academyId,
    actorUserId: actor.userId,
    action: 'membership.created',
    entityType: 'AcademyMembership',
    entityId: row.id,
    after: { userId: user.id, role: row.role, status: row.status },
    ip: actor.ip,
  });
  return toMember(row);
}

export async function setMemberStatus(
  prisma: PrismaClient,
  actor: Actor,
  id: string,
  status: 'ACTIVE' | 'SUSPENDED',
): Promise<Member> {
  const db = forAcademy(prisma, actor.academyId);
  const existing = await db.academyMembership.findFirst({ where: { id } });
  if (!existing) throw notFound();
  if (id === actor.membershipId) {
    throw new AppError(409, ERROR_CODES.CONFLICT, 'You cannot change your own membership');
  }

  const row = await db.academyMembership.update({
    where: { id },
    data: { status },
    include: { user: true },
  });

  if (status === 'SUSPENDED') {
    // Sign out every session that was acting under this membership.
    await prisma.session.deleteMany({ where: { activeMembershipId: id } });
  }

  await recordAudit(prisma, {
    academyId: actor.academyId,
    actorUserId: actor.userId,
    action: 'membership.status_changed',
    entityType: 'AcademyMembership',
    entityId: id,
    before: { status: existing.status },
    after: { status },
    ip: actor.ip,
  });
  return toMember(row);
}

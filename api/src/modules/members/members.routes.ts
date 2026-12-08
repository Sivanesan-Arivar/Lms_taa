import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { Env } from '../../config/env.js';
import {
  PORTAL_FOR_ROLE,
  importRequestSchema,
  importStudentRowSchema,
  type ImportResult,
  type Portal,
} from '../../contracts/index.js';
import { AppError } from '../../lib/errors.js';
import { forAcademy } from '../../lib/tenant.js';
import type { Logger } from '../../lib/logger.js';
import type { Mailer } from '../../lib/mailer.js';
import { generateToken, hashToken } from '../../lib/tokens.js';
import { z } from 'zod';
import {
  createMemberRequestSchema,
  membershipRoleSchema,
  paginationQuerySchema,
  updateMemberRequestSchema,
} from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { addMember, getMember, listMembers, setMemberStatus } from './members.service.js';

const idParam = z.object({ id: z.uuid() });

/** How long an invitation link to set a password stays valid. */
const INVITE_HOURS = 72;

const roleNames = { ACADEMY_ADMIN: 'an academy administrator', TEACHER: 'a teacher', STUDENT: 'a student', GUARDIAN: 'a parent' } as const;

interface MembersDeps {
  prisma: PrismaClient;
  mailer: Mailer;
  logger: Pick<Logger, 'error'>;
  env: Pick<Env, 'PORTAL_URL_ADMIN' | 'PORTAL_URL_STUDENT' | 'PORTAL_URL_GUARDIAN'>;
}

/** People in the caller's own academy. Academy administrators only. */
export function membersRouter({ prisma, mailer, logger, env }: MembersDeps): Router {
  const router = Router();
  const portalUrls: Record<Portal, string> = {
    admin: env.PORTAL_URL_ADMIN,
    student: env.PORTAL_URL_STUDENT,
    guardian: env.PORTAL_URL_GUARDIAN,
  };

  /**
   * A new person added without a password is emailed a link to set one (it works once and
   * expires in INVITE_HOURS). Someone who already had an account is told where to sign in.
   */
  async function welcome(userId: string, isNew: boolean, role: keyof typeof roleNames, academyName: string) {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const portal = portalUrls[PORTAL_FOR_ROLE[role]];
    if (!isNew) {
      await mailer.send({
        to: user.email,
        subject: `You have been added to ${academyName}`,
        text:
          `Hello ${user.fullName},\n\n` +
          `You have been added to ${academyName} as ${roleNames[role]}. Sign in with your existing password:\n\n` +
          `${portal}\n`,
      });
      return;
    }
    const token = generateToken();
    await prisma.passwordResetToken.deleteMany({ where: { userId, usedAt: null } });
    await prisma.passwordResetToken.create({
      data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + INVITE_HOURS * 3_600_000) },
    });
    await mailer.send({
      to: user.email,
      subject: `Welcome to ${academyName}: set your password`,
      text:
        `Hello ${user.fullName},\n\n` +
        `${academyName} has added you as ${roleNames[role]}. Choose your password with this link; ` +
        `it works once and expires in ${INVITE_HOURS / 24} days:\n\n` +
        `${portal}/reset-password?token=${token}\n\n` +
        `After that, sign in with ${user.email} and your new password.\n`,
    });
  }

  router.get('/members', async (req, res) => {
    const { membership } = requireRole(req, 'ACADEMY_ADMIN');
    const paging = paginationQuerySchema.parse(req.query);
    const { role } = z.object({ role: membershipRoleSchema.optional() }).parse(req.query);
    const { data, total } = await listMembers(prisma, membership.academyId, { ...paging, role });
    res.json({ data, meta: { ...paging, total } });
  });

  router.post('/members', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const input = createMemberRequestSchema.parse(req.body);
    const existed = (await prisma.user.findUnique({ where: { email: input.email } })) !== null;
    const data = await addMember(
      prisma,
      { academyId: auth.membership.academyId, userId: auth.user.id, membershipId: auth.membership.id, ip: req.ip },
      input,
    );
    if (!input.password || existed) {
      const academy = await prisma.academy.findUniqueOrThrow({ where: { id: auth.membership.academyId } });
      // The membership exists either way; a failed email is logged, not reported as a failed add.
      await welcome(data.userId, !existed, input.role, academy.name).catch((error: unknown) => {
        logger.error({ err: error }, 'Welcome email failed');
      });
    }
    res.status(201).json({ data });
  });

  /**
   * Adds many students at once, from the rows of a spreadsheet. Each row is checked on its own;
   * a row with a problem is skipped and reported, the rest are added (and put in their class).
   */
  router.post('/members/import', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { rows } = importRequestSchema.parse(req.body);
    const academyId = auth.membership.academyId;
    const db = forAcademy(prisma, academyId);
    const academy = await prisma.academy.findUniqueOrThrow({ where: { id: academyId } });
    const classes = await db.classGroup.findMany({ orderBy: { createdAt: 'desc' } });
    const classByName = new Map<string, string>();
    for (const group of classes) {
      const key = group.name.trim().toLowerCase();
      if (!classByName.has(key)) classByName.set(key, group.id);
    }

    const result: ImportResult = { created: 0, skipped: 0, rows: [] };
    for (const [index, raw] of rows.entries()) {
      const row = index + 1;
      const parsed = importStudentRowSchema.safeParse(raw);
      if (!parsed.success) {
        result.skipped += 1;
        result.rows.push({ row, status: 'SKIPPED', message: parsed.error.issues.map((issue) => issue.message).join('; ') });
        continue;
      }
      const input = parsed.data;
      const classId = input.className ? classByName.get(input.className.toLowerCase()) : undefined;
      if (input.className && !classId) {
        result.skipped += 1;
        result.rows.push({ row, status: 'SKIPPED', message: `No class named "${input.className}"` });
        continue;
      }
      try {
        const existed = (await prisma.user.findUnique({ where: { email: input.email } })) !== null;
        const member = await addMember(
          prisma,
          { academyId, userId: auth.user.id, membershipId: auth.membership.id, ip: req.ip },
          { email: input.email, fullName: input.fullName, role: 'STUDENT', password: input.password },
        );
        if (classId) {
          await db.classStudent.create({ data: { academyId, classGroupId: classId, studentMembershipId: member.id } });
        }
        if (!input.password || existed) {
          await welcome(member.userId, !existed, 'STUDENT', academy.name).catch((error: unknown) => {
            logger.error({ err: error }, 'Welcome email failed');
          });
        }
        result.created += 1;
        result.rows.push({ row, status: 'CREATED', message: `${input.fullName} added${classId ? ` to ${input.className}` : ''}` });
      } catch (error) {
        result.skipped += 1;
        result.rows.push({
          row,
          status: 'SKIPPED',
          message: error instanceof AppError ? error.message : 'Could not be added',
        });
      }
    }
    res.json({ data: result });
  });

  router.get('/members/:id', async (req, res) => {
    const { membership } = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    res.json({ data: await getMember(prisma, membership.academyId, id) });
  });

  router.patch('/members/:id', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const { id } = idParam.parse(req.params);
    const { status } = updateMemberRequestSchema.parse(req.body);
    const data = await setMemberStatus(
      prisma,
      { academyId: auth.membership.academyId, userId: auth.user.id, membershipId: auth.membership.id, ip: req.ip },
      id,
      status,
    );
    res.json({ data });
  });

  return router;
}

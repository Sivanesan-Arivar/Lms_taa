import { Prisma, type PrismaClient } from '@prisma/client';
import { Router, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import {
  ERROR_CODES,
  addAdmissionNoteRequestSchema,
  admissionApplyRequestSchema,
  admissionListQuerySchema,
  admissionStatusLabels,
  admitRequestSchema,
  updateAdmissionRequestSchema,
  ADMISSION_STATUSES,
  type AdmissionDetail,
  type AdmissionStatus,
  type AdmissionSummary,
  type MyApplication,
} from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import { hashPassword } from '../../lib/password.js';
import { forAcademy } from '../../lib/tenant.js';
import { requireRole, type AuthContext, type AuthMembership } from '../../middleware/auth.js';

interface AdmissionsDeps {
  prisma: PrismaClient;
  env: Pick<Env, 'ADMISSIONS_ACADEMY_SLUG' | 'LOGIN_RATE_LIMIT_MAX'>;
}

type Staff = AuthContext & { membership: AuthMembership };

const idParam = z.object({ id: z.uuid() });
const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
const fromDate = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);
const notFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

interface ApplicationRow {
  id: string;
  studentName: string;
  grade: string;
  programme: string;
  parentName: string;
  email: string;
  phone: string;
  status: AdmissionStatus;
  nextFollowUpOn: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function toSummary(row: ApplicationRow): AdmissionSummary {
  return {
    id: row.id,
    studentName: row.studentName,
    grade: row.grade,
    programme: row.programme,
    parentName: row.parentName,
    email: row.email,
    phone: row.phone,
    status: row.status,
    nextFollowUpOn: fromDate(row.nextFollowUpOn),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Admissions.
 *
 * - The website may ask whether applications are open and send one. Applying creates the
 *   parent's account (a GUARDIAN membership) in the academy named by ADMISSIONS_ACADEMY_SLUG;
 *   the academy is never taken from the request.
 * - Academy administrators work applications in their own academy only, and admit them,
 *   which creates the student, links them to the parent and optionally places them in a class.
 * - A parent sees the stage of their own applications, never the academy's notes.
 */
export function admissionsRouter({ prisma, env }: AdmissionsDeps): Router {
  const router = Router();

  // Applying creates an account, so it is limited per address like signing in.
  const applyLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: env.LOGIN_RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: () => {
      throw new AppError(429, ERROR_CODES.RATE_LIMITED, 'Too many applications from this address. Try again later.');
    },
  });

  /** The academy that takes applications from the website, or null when none is configured. */
  async function admissionsAcademy() {
    if (!env.ADMISSIONS_ACADEMY_SLUG) return null;
    const academy = await prisma.academy.findUnique({ where: { slug: env.ADMISSIONS_ACADEMY_SLUG } });
    return academy && academy.status === 'ACTIVE' ? academy : null;
  }

  // ------------------------------------------------------------------ website

  router.get('/admissions/form', async (_req, res) => {
    const academy = await admissionsAcademy();
    res.set('Cache-Control', 'no-store');
    res.json({ data: { open: academy !== null, academyName: academy?.name ?? null } });
  });

  router.post('/admissions/apply', applyLimiter, async (req, res) => {
    const input = admissionApplyRequestSchema.parse(req.body);
    const academy = await admissionsAcademy();
    if (!academy) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Online applications are not open. Please contact the academy.');
    }
    if (await prisma.user.findUnique({ where: { email: input.email } })) {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        'An account already uses this email address. Sign in with Parent Login, or use a different email address.',
      );
    }

    const passwordHash = await hashPassword(input.password);
    let created: { applicationId: string; userId: string; membershipId: string };
    try {
      created = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { email: input.email, fullName: input.parentName, passwordHash },
        });
        const membership = await tx.academyMembership.create({
          data: { academyId: academy.id, userId: user.id, role: 'GUARDIAN' },
        });
        const application = await tx.admissionApplication.create({
          data: {
            academyId: academy.id,
            guardianMembershipId: membership.id,
            studentName: input.studentName,
            dateOfBirth: input.dateOfBirth ? toDate(input.dateOfBirth) : null,
            grade: input.grade,
            programme: input.programme,
            currentSchool: input.currentSchool,
            parentName: input.parentName,
            email: input.email,
            phone: input.phone,
            message: input.message,
          },
        });
        await tx.admissionNote.create({
          data: {
            academyId: academy.id,
            applicationId: application.id,
            kind: 'STATUS',
            text: 'Application received from the website.',
          },
        });
        return { applicationId: application.id, userId: user.id, membershipId: membership.id };
      });
    } catch (error) {
      // Lost a race with another request using the same email.
      if (isUniqueViolation(error)) {
        throw new AppError(409, ERROR_CODES.CONFLICT, 'An account already uses this email address. Sign in with Parent Login.');
      }
      throw error;
    }

    await recordAudit(prisma, {
      academyId: academy.id,
      actorUserId: created.userId,
      action: 'admission.applied',
      entityType: 'AdmissionApplication',
      entityId: created.applicationId,
      after: { grade: input.grade, programme: input.programme },
      ip: req.ip,
    });
    res.status(201).json({ data: { id: created.applicationId } });
  });

  // ------------------------------------------------------------------ administration

  const staff = (req: Request): Staff => requireRole(req, 'ACADEMY_ADMIN');

  async function detail(db: ReturnType<typeof forAcademy>, id: string): Promise<AdmissionDetail> {
    const row = await db.admissionApplication.findFirst({
      where: { id },
      include: { notes: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] } },
    });
    if (!row) throw notFound();
    const student = row.studentMembershipId
      ? await db.academyMembership.findFirst({ where: { id: row.studentMembershipId }, include: { user: true } })
      : null;
    return {
      ...toSummary(row),
      dateOfBirth: fromDate(row.dateOfBirth),
      currentSchool: row.currentSchool,
      message: row.message,
      student: student
        ? { membershipId: student.id, fullName: student.user.fullName, email: student.user.email }
        : null,
      notes: row.notes.map((note) => ({
        id: note.id,
        kind: note.kind === 'STATUS' ? 'STATUS' : 'NOTE',
        text: note.text,
        author: note.authorName,
        createdAt: note.createdAt.toISOString(),
      })),
    };
  }

  async function audit(req: Request, auth: Staff, action: string, entityId: string, after?: Prisma.InputJsonValue) {
    await recordAudit(prisma, {
      academyId: auth.membership.academyId,
      actorUserId: auth.user.id,
      action,
      entityType: 'AdmissionApplication',
      entityId,
      after,
      ip: req.ip,
    });
  }

  router.get('/admissions', async (req, res) => {
    const auth = staff(req);
    const query = admissionListQuerySchema.parse(req.query);
    const db = forAcademy(prisma, auth.membership.academyId);
    const search: Prisma.AdmissionApplicationWhereInput = query.q
      ? {
          OR: [
            { studentName: { contains: query.q, mode: 'insensitive' } },
            { parentName: { contains: query.q, mode: 'insensitive' } },
            { email: { contains: query.q, mode: 'insensitive' } },
            { phone: { contains: query.q } },
          ],
        }
      : {};
    const where = { ...search, ...(query.status ? { status: query.status } : {}) };
    const [rows, total, grouped] = await Promise.all([
      db.admissionApplication.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      db.admissionApplication.count({ where }),
      db.admissionApplication.groupBy({ by: ['status'], where: search, _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries(ADMISSION_STATUSES.map((status) => [status, 0])) as Record<AdmissionStatus, number>;
    for (const group of grouped) counts[group.status] = group._count._all;
    res.json({
      data: rows.map(toSummary),
      meta: { page: query.page, pageSize: query.pageSize, total },
      counts,
    });
  });

  router.get('/admissions/:id', async (req, res) => {
    const auth = staff(req);
    const { id } = idParam.parse(req.params);
    res.json({ data: await detail(forAcademy(prisma, auth.membership.academyId), id) });
  });

  router.patch('/admissions/:id', async (req, res) => {
    const auth = staff(req);
    const { id } = idParam.parse(req.params);
    const input = updateAdmissionRequestSchema.parse(req.body);
    const db = forAcademy(prisma, auth.membership.academyId);
    const current = await db.admissionApplication.findFirst({ where: { id } });
    if (!current) throw notFound();
    if (current.status === 'ADMITTED' && input.status) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'This applicant has already been admitted');
    }

    await db.admissionApplication.update({
      where: { id },
      data: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.nextFollowUpOn !== undefined
          ? { nextFollowUpOn: input.nextFollowUpOn ? toDate(input.nextFollowUpOn) : null }
          : {}),
      },
    });
    if (input.status && input.status !== current.status) {
      await db.admissionNote.create({
        data: {
          academyId: auth.membership.academyId,
          applicationId: id,
          kind: 'STATUS',
          text: `Moved from ${admissionStatusLabels[current.status]} to ${admissionStatusLabels[input.status]}.`,
          authorName: auth.user.fullName,
          authorUserId: auth.user.id,
        },
      });
    }
    await audit(req, auth, 'admission.updated', id, input);
    res.json({ data: await detail(db, id) });
  });

  router.post('/admissions/:id/notes', async (req, res) => {
    const auth = staff(req);
    const { id } = idParam.parse(req.params);
    const input = addAdmissionNoteRequestSchema.parse(req.body);
    const db = forAcademy(prisma, auth.membership.academyId);
    if (!(await db.admissionApplication.findFirst({ where: { id } }))) throw notFound();
    await db.admissionNote.create({
      data: {
        academyId: auth.membership.academyId,
        applicationId: id,
        kind: 'NOTE',
        text: input.text,
        authorName: auth.user.fullName,
        authorUserId: auth.user.id,
      },
    });
    // Touch the application so the list shows recent activity first when sorted by update.
    await db.admissionApplication.update({ where: { id }, data: { updatedAt: new Date() } });
    res.status(201).json({ data: await detail(db, id) });
  });

  router.post('/admissions/:id/admit', async (req, res) => {
    const auth = staff(req);
    const academyId = auth.membership.academyId;
    const { id } = idParam.parse(req.params);
    const input = admitRequestSchema.parse(req.body);
    const db = forAcademy(prisma, academyId);

    const application = await db.admissionApplication.findFirst({ where: { id } });
    if (!application) throw notFound();
    if (application.status === 'ADMITTED') {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'This applicant has already been admitted');
    }
    if (input.classId && !(await db.classGroup.findFirst({ where: { id: input.classId } }))) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Class not found');
    }
    if (await prisma.user.findUnique({ where: { email: input.email } })) {
      throw new AppError(409, ERROR_CODES.CONFLICT, "This email already has an account. Use a different email for the student's sign-in.");
    }

    const passwordHash = await hashPassword(input.password);
    let studentMembershipId: string;
    try {
      // Every write names academyId explicitly; it comes from the session above.
      studentMembershipId = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({ data: { email: input.email, fullName: input.studentName, passwordHash } });
        const student = await tx.academyMembership.create({ data: { academyId, userId: user.id, role: 'STUDENT' } });
        await tx.guardianLink.create({
          data: {
            academyId,
            guardianMembershipId: application.guardianMembershipId,
            studentMembershipId: student.id,
            relationship: input.relationship,
          },
        });
        if (input.classId) {
          await tx.classStudent.create({ data: { academyId, classGroupId: input.classId, studentMembershipId: student.id } });
        }
        await tx.admissionApplication.update({
          where: { id },
          data: { status: 'ADMITTED', studentMembershipId: student.id, nextFollowUpOn: null },
        });
        await tx.admissionNote.create({
          data: {
            academyId,
            applicationId: id,
            kind: 'STATUS',
            text: `Admitted. Student account created for ${input.email} and linked to the parent.`,
            authorName: auth.user.fullName,
            authorUserId: auth.user.id,
          },
        });
        return student.id;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, ERROR_CODES.CONFLICT, "This email already has an account. Use a different email for the student's sign-in.");
      }
      throw error;
    }

    await audit(req, auth, 'admission.admitted', id, { studentMembershipId, classId: input.classId ?? null });
    res.json({ data: await detail(db, id) });
  });

  // ------------------------------------------------------------------ parent

  router.get('/guardian/applications', async (req, res) => {
    const auth = requireRole(req, 'GUARDIAN');
    const rows = await forAcademy(prisma, auth.membership.academyId).admissionApplication.findMany({
      where: { guardianMembershipId: auth.membership.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    const data: MyApplication[] = rows.map((row) => ({
      id: row.id,
      studentName: row.studentName,
      grade: row.grade,
      programme: row.programme,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
    res.json({ data });
  });

  return router;
}

// Administrator routes for applications: list, view, change stage, add notes and admit.
import type { Prisma, PrismaClient } from '@prisma/client';
import { Router, type Request } from 'express';
import {
  ADMISSION_STATUSES,
  addAdmissionNoteRequestSchema,
  admissionListQuerySchema,
  admissionStatusLabels,
  admitRequestSchema,
  updateAdmissionRequestSchema,
  type AdmissionStatus,
} from '../../contracts/index.js';
import { hashPassword } from '../../lib/password.js';
import { requireRole } from '../../middleware/auth.js';
import { idParam, tenantTools, type Scoped } from '../shared/access.js';
import { notFound as classNotFound } from '../shared/errors.js';
import { toDate } from '../shared/format.js';
import { admitApplicant, alreadyAdmitted, detail, notFound, studentEmailTaken, toSummary } from './admissions.service.js';

export function admissionsOfficeRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit: auditAction } = tenantTools(prisma);

  const staff = (req: Request): Scoped => requireRole(req, 'ACADEMY_ADMIN');
  const audit = (req: Request, auth: Scoped, action: string, entityId: string, after?: Prisma.InputJsonValue) =>
    auditAction(req, auth, action, 'AdmissionApplication', entityId, after);

  router.get('/admissions', async (req, res) => {
    const auth = staff(req);
    const query = admissionListQuerySchema.parse(req.query);
    const db = scope(auth);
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
    res.json({ data: await detail(scope(auth), id) });
  });

  router.patch('/admissions/:id', async (req, res) => {
    const auth = staff(req);
    const { id } = idParam.parse(req.params);
    const input = updateAdmissionRequestSchema.parse(req.body);
    const db = scope(auth);
    const current = await db.admissionApplication.findFirst({ where: { id } });
    if (!current) throw notFound();
    if (current.status === 'ADMITTED' && input.status) throw alreadyAdmitted();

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
    const db = scope(auth);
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
    const { id } = idParam.parse(req.params);
    const input = admitRequestSchema.parse(req.body);
    const db = scope(auth);

    const application = await db.admissionApplication.findFirst({ where: { id } });
    if (!application) throw notFound();
    if (application.status === 'ADMITTED') throw alreadyAdmitted();
    if (input.classId && !(await db.classGroup.findFirst({ where: { id: input.classId } }))) {
      throw classNotFound('Class');
    }
    if (await prisma.user.findUnique({ where: { email: input.email } })) throw studentEmailTaken();

    const passwordHash = await hashPassword(input.password);
    const studentMembershipId = await admitApplicant(
      prisma,
      { id, academyId: auth.membership.academyId, guardianMembershipId: application.guardianMembershipId },
      input,
      passwordHash,
      auth.user,
    );

    await audit(req, auth, 'admission.admitted', id, { studentMembershipId, classId: input.classId ?? null });
    res.json({ data: await detail(db, id) });
  });

  return router;
}

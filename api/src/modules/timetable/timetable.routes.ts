// The weekly timetable: administrators manage every class's slots, a teacher those of their own
// classes (and sees slots they teach); a student sees their own classes, with the live class link.
import type { Prisma, PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import {
  paginationQuerySchema,
  timetableSlotInputSchema,
  timetableSlotUpdateSchema,
  type TimetableSlot,
} from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import type { Scoped } from '../shared/access.js';
import { invalid, notFound } from '../shared/errors.js';
import { classesReached, limitedToOwnClasses, requireReachedClass } from '../shared/reach.js';

const slotInclude = { classGroup: true } satisfies Prisma.TimetableSlotInclude;
type SlotRow = Prisma.TimetableSlotGetPayload<{ include: typeof slotInclude }>;

export function timetableRouter({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  /** Adds subject and teacher names; both are looked up inside the same academy only. */
  async function present(db: TenantClient, rows: SlotRow[]): Promise<TimetableSlot[]> {
    const subjectIds = [...new Set(rows.flatMap((row) => (row.subjectId ? [row.subjectId] : [])))];
    const teacherIds = [...new Set(rows.flatMap((row) => (row.teacherMembershipId ? [row.teacherMembershipId] : [])))];
    const [subjects, teachers] = await Promise.all([
      subjectIds.length ? db.subject.findMany({ where: { id: { in: subjectIds } } }) : [],
      teacherIds.length ? db.academyMembership.findMany({ where: { id: { in: teacherIds } }, include: { user: true } }) : [],
    ]);
    const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));
    const teacherById = new Map(teachers.map((teacher) => [teacher.id, teacher]));
    return rows.map((row) => {
      const subject = row.subjectId ? subjectById.get(row.subjectId) : undefined;
      const teacher = row.teacherMembershipId ? teacherById.get(row.teacherMembershipId) : undefined;
      return {
        id: row.id,
        classId: row.classGroupId,
        className: row.classGroup.name,
        weekday: row.weekday,
        startTime: row.startTime,
        endTime: row.endTime,
        subject: subject ? { id: subject.id, name: subject.name } : null,
        teacher: teacher ? { membershipId: teacher.id, fullName: teacher.user.fullName } : null,
        room: row.room,
        meetingUrl: row.meetingUrl,
      };
    });
  }

  /** Slots a teacher may see: their own classes' and the ones they teach. Administrators: all. */
  const slotsReached = (auth: Scoped): Prisma.TimetableSlotWhereInput =>
    limitedToOwnClasses(auth)
      ? { OR: [{ classGroup: classesReached(auth) }, { teacherMembershipId: auth.membership.id }] }
      : {};

  async function check(
    db: TenantClient,
    auth: Scoped,
    input: { classId?: string; subjectId?: string | null; teacherMembershipId?: string | null },
  ) {
    if (input.classId) await requireReachedClass(db, auth, input.classId);
    if (input.subjectId && !(await db.subject.findFirst({ where: { id: input.subjectId } }))) throw notFound('Subject');
    if (input.teacherMembershipId) {
      const teacher = await db.academyMembership.findFirst({ where: { id: input.teacherMembershipId } });
      if (!teacher || (teacher.role !== 'TEACHER' && teacher.role !== 'ACADEMY_ADMIN')) throw notFound('Teacher');
    }
  }

  const order: Prisma.TimetableSlotOrderByWithRelationInput[] = [{ weekday: 'asc' }, { startTime: 'asc' }, { id: 'asc' }];

  router.get('/timetable', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const { classId } = z.object({ classId: z.uuid().optional() }).parse(req.query);
    const where: Prisma.TimetableSlotWhereInput = { ...(classId ? { classGroupId: classId } : {}), ...slotsReached(auth) };
    const [rows, total] = await Promise.all([
      db.timetableSlot.findMany({ where, include: slotInclude, orderBy: order, skip: (page - 1) * pageSize, take: pageSize }),
      db.timetableSlot.count({ where }),
    ]);
    res.json({ data: await present(db, rows), meta: { page, pageSize, total } });
  });

  router.post('/timetable', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = timetableSlotInputSchema.parse(req.body);
    const db = scope(auth);
    await check(db, auth, input);
    const row = await db.timetableSlot.create({
      data: {
        academyId: auth.membership.academyId,
        classGroupId: input.classId,
        weekday: input.weekday,
        startTime: input.startTime,
        endTime: input.endTime,
        subjectId: input.subjectId ?? null,
        teacherMembershipId: input.teacherMembershipId ?? null,
        room: input.room ?? '',
        meetingUrl: input.meetingUrl ?? '',
      },
      include: slotInclude,
    });
    await audit(req, auth, 'timetable.created', 'TimetableSlot', row.id);
    res.status(201).json({ data: (await present(db, [row]))[0] });
  });

  router.patch('/timetable/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = timetableSlotUpdateSchema.parse(req.body);
    const db = scope(auth);
    const existing = await db.timetableSlot.findFirst({ where: { id, classGroup: classesReached(auth) } });
    if (!existing) throw notFound('Timetable slot');
    await check(db, auth, input);
    const startTime = input.startTime ?? existing.startTime;
    const endTime = input.endTime ?? existing.endTime;
    if (endTime <= startTime) throw invalid('The end time must be after the start time');
    await db.timetableSlot.updateMany({
      where: { id },
      data: {
        ...(input.classId ? { classGroupId: input.classId } : {}),
        ...(input.weekday ? { weekday: input.weekday } : {}),
        startTime,
        endTime,
        ...(input.subjectId !== undefined ? { subjectId: input.subjectId } : {}),
        ...(input.teacherMembershipId !== undefined ? { teacherMembershipId: input.teacherMembershipId } : {}),
        ...(input.room !== undefined ? { room: input.room } : {}),
        ...(input.meetingUrl !== undefined ? { meetingUrl: input.meetingUrl } : {}),
      },
    });
    await audit(req, auth, 'timetable.updated', 'TimetableSlot', id);
    const row = await db.timetableSlot.findFirstOrThrow({ where: { id }, include: slotInclude });
    res.json({ data: (await present(db, [row]))[0] });
  });

  router.delete('/timetable/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const removed = await db.timetableSlot.deleteMany({ where: { id, classGroup: classesReached(auth) } });
    if (removed.count === 0) throw notFound('Timetable slot');
    await audit(req, auth, 'timetable.deleted', 'TimetableSlot', id);
    res.status(204).end();
  });

  router.get('/student/timetable', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const db = scope(auth);
    const rows = await db.timetableSlot.findMany({
      where: { classGroup: { students: { some: { studentMembershipId: auth.membership.id } } } },
      include: slotInclude,
      orderBy: order,
    });
    res.json({ data: await present(db, rows) });
  });

  return router;
}

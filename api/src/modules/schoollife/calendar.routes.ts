// Calendar routes: staff manage events; staff and students read the calendar for a period.
// A teacher works with academy-wide events and those of their own classes.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { eventInputSchema, paginationQuerySchema } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { notFound } from '../shared/errors.js';
import { calendarFor, calendarRange, eventPeriod, toEvent } from './calendar.service.js';
import { academyOrOwnClass, classWorkReached, requireReachedClass } from '../shared/reach.js';

export function calendarRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/events', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const where = academyOrOwnClass(auth);
    const [rows, total] = await Promise.all([
      db.calendarEvent.findMany({
        where,
        orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { classGroup: true },
      }),
      db.calendarEvent.count({ where }),
    ]);
    res.json({ data: rows.map(toEvent), meta: { page, pageSize, total } });
  });

  router.post('/events', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = eventInputSchema.parse(req.body);
    const db = scope(auth);
    if (input.classId) await requireReachedClass(db, auth, input.classId);
    const created = await db.calendarEvent.create({
      data: {
        academyId: auth.membership.academyId,
        title: input.title,
        description: input.description ?? '',
        classGroupId: input.classId ?? null,
        ...eventPeriod(input.startsAt, input.endsAt),
      },
      include: { classGroup: true },
    });
    await audit(req, auth, 'event.created', 'CalendarEvent', created.id);
    res.status(201).json({ data: toEvent(created) });
  });

  router.patch('/events/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = eventInputSchema.parse(req.body);
    const db = scope(auth);
    if (!(await db.calendarEvent.findFirst({ where: { id, ...academyOrOwnClass(auth) } }))) throw notFound('Event');
    if (input.classId) await requireReachedClass(db, auth, input.classId);
    await db.calendarEvent.updateMany({
      where: { id },
      data: {
        title: input.title,
        description: input.description ?? '',
        classGroupId: input.classId ?? null,
        ...eventPeriod(input.startsAt, input.endsAt),
      },
    });
    await audit(req, auth, 'event.updated', 'CalendarEvent', id);
    const after = await db.calendarEvent.findFirst({ where: { id }, include: { classGroup: true } });
    if (!after) throw notFound('Event');
    res.json({ data: toEvent(after) });
  });

  router.delete('/events/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    if (!(await db.calendarEvent.findFirst({ where: { id, ...academyOrOwnClass(auth) } }))) throw notFound('Event');
    await db.calendarEvent.deleteMany({ where: { id } });
    await audit(req, auth, 'event.deleted', 'CalendarEvent', id);
    res.status(204).end();
  });

  /** Administrators see everything dated; a teacher their classes' and academy-wide items; a student theirs. */
  router.get('/calendar', async (req, res) => {
    const auth = requireRole(req, ...STAFF, 'STUDENT');
    const range = calendarRange(req.query);
    const student = auth.membership.role === 'STUDENT' ? auth.membership.id : undefined;
    const staff = student ? undefined : { events: academyOrOwnClass(auth), work: classWorkReached(auth) };
    res.json({ data: await calendarFor(scope(auth), range, student, staff) });
  });

  return router;
}

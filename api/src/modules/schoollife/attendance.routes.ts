// Attendance routes: a class register for staff to read and save, and a student's own record.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { attendanceQuerySchema, saveAttendanceRequestSchema, type AttendanceRegister } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { invalid } from '../shared/errors.js';
import { DAY_MS, toDate, toPerson } from '../shared/format.js';
import { attendanceOverviewFor } from './attendance.service.js';
import { requireReachedClass } from '../shared/reach.js';

export function attendanceRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/classes/:id/attendance', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { id } = idParam.parse(req.params);
    const { date } = attendanceQuerySchema.parse(req.query);
    await requireReachedClass(db, auth, id);

    const [students, session] = await Promise.all([
      db.classStudent.findMany({
        where: { classGroupId: id },
        include: { student: { include: { user: true } } },
      }),
      db.attendanceSession.findFirst({ where: { classGroupId: id, date: toDate(date) }, include: { records: true } }),
    ]);
    const marks = new Map(session?.records.map((record) => [record.studentMembershipId, record]));
    const data: AttendanceRegister = {
      date,
      taken: session !== null,
      records: students
        .map((row) => ({
          student: toPerson(row.student),
          status: marks.get(row.studentMembershipId)?.status ?? null,
          note: marks.get(row.studentMembershipId)?.note ?? '',
        }))
        .sort((a, b) => a.student.fullName.localeCompare(b.student.fullName)),
    };
    res.json({ data });
  });

  /** Saves the register of one class for one day. Saving again corrects it. */
  router.put('/classes/:id/attendance', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = saveAttendanceRequestSchema.parse(req.body);
    const db = scope(auth);
    await requireReachedClass(db, auth, id);

    const date = toDate(input.date);
    if (date.getTime() > Date.now() + DAY_MS) throw invalid('Attendance cannot be recorded for a future day');

    const inClass = new Set(await db.classStudent
      .findMany({ where: { classGroupId: id }, select: { studentMembershipId: true } })
      .then((rows) => rows.map((row) => row.studentMembershipId)));
    if (input.records.some((record) => !inClass.has(record.membershipId))) {
      throw invalid('A listed student is not in this class');
    }

    const academyId = auth.membership.academyId;
    const existing = await db.attendanceSession.findFirst({ where: { classGroupId: id, date } });
    const session =
      existing ??
      (await db.attendanceSession.create({ data: { academyId, classGroupId: id, date, takenBy: auth.user.id } }));
    if (existing) {
      await db.attendanceSession.updateMany({ where: { id: existing.id }, data: { takenBy: auth.user.id } });
    }
    for (const record of input.records) {
      await db.attendanceRecord.upsert({
        where: { sessionId_studentMembershipId: { sessionId: session.id, studentMembershipId: record.membershipId } },
        create: {
          academyId,
          sessionId: session.id,
          studentMembershipId: record.membershipId,
          status: record.status,
          note: record.note ?? '',
        },
        update: { status: record.status, note: record.note ?? '' },
      });
    }
    await audit(req, auth, 'attendance.recorded', 'AttendanceSession', session.id);
    res.status(204).end();
  });

  router.get('/student/attendance', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    res.json({ data: await attendanceOverviewFor(scope(auth), auth.membership.id) });
  });

  return router;
}

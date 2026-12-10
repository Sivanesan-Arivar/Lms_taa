// Doubts: a student asks a question on a lesson of a course they can see; staff answer it.
// Answered doubts are shared with every student of the lesson, without the asker's name.
import type { Prisma, PrismaClient } from '@prisma/client';
import { Router } from 'express';
import {
  MAX_OPEN_DOUBTS,
  doubtAnswerSchema,
  doubtListQuerySchema,
  doubtQuestionSchema,
  paginationQuerySchema,
} from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { requireRole } from '../../middleware/auth.js';
import { visibleTo } from '../courses/courses.service.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { conflict, notFound } from '../shared/errors.js';
import { studentsReached } from '../shared/reach.js';
import { answererNames, doubtInclude, doubtOrder, toDoubt, toLessonDoubt } from './doubts.service.js';

export function doubtRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  /** A lesson of a published course in one of the student's classes, or 404. */
  async function lessonForStudent(db: TenantClient, lessonId: string, studentMembershipId: string) {
    const lesson = await db.lesson.findFirst({ where: { id: lessonId, course: visibleTo(studentMembershipId) } });
    if (!lesson) throw notFound('Lesson');
    return lesson;
  }

  // ------------------------------------------------------------------ staff

  router.get('/doubts', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const { status, courseId, classId, search, mine } = doubtListQuerySchema.parse(req.query);
    const where: Prisma.DoubtWhereInput = {
      AND: [
        // A teacher sees doubts from students of their own classes only.
        { student: studentsReached(auth) },
        status === 'open' ? { answer: null } : status === 'answered' ? { answer: { not: null } } : {},
        courseId ? { lesson: { courseId } } : {},
        classId ? { student: { classes: { some: { classGroupId: classId } } } } : {},
        mine === 'true'
          ? { lesson: { course: { classes: { some: { classGroup: { teachers: { some: { teacherMembershipId: auth.membership.id } } } } } } } }
          : {},
        search
          ? {
              OR: [
                { question: { contains: search, mode: 'insensitive' } },
                { student: { user: { fullName: { contains: search, mode: 'insensitive' } } } },
              ],
            }
          : {},
      ],
    };
    const [rows, total] = await Promise.all([
      db.doubt.findMany({ where, include: doubtInclude, orderBy: doubtOrder(status), skip: (page - 1) * pageSize, take: pageSize }),
      db.doubt.count({ where }),
    ]);
    const names = await answererNames(db, rows);
    res.json({ data: rows.map((row) => toDoubt(row, names)), meta: { page, pageSize, total } });
  });

  /** Answer a doubt, or change the answer already given. */
  router.put('/doubts/:id/answer', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const { answer } = doubtAnswerSchema.parse(req.body);
    const db = scope(auth);
    const updated = await db.doubt.updateMany({
      where: { id, student: studentsReached(auth) },
      data: { answer, answeredByMembershipId: auth.membership.id, answeredAt: new Date() },
    });
    if (updated.count === 0) throw notFound('Doubt');
    await audit(req, auth, 'doubt.answered', 'Doubt', id);
    const row = await db.doubt.findFirstOrThrow({ where: { id }, include: doubtInclude });
    res.json({ data: toDoubt(row, await answererNames(db, [row])) });
  });

  router.delete('/doubts/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const removed = await scope(auth).doubt.deleteMany({ where: { id, student: studentsReached(auth) } });
    if (removed.count === 0) throw notFound('Doubt');
    await audit(req, auth, 'doubt.deleted', 'Doubt', id);
    res.status(204).end();
  });

  // ------------------------------------------------------------------ students

  /** My doubts on this lesson, and classmates' answered ones. */
  router.get('/student/lessons/:id/doubts', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const me = auth.membership.id;
    await lessonForStudent(db, id, me);
    const rows = await db.doubt.findMany({
      where: { lessonId: id, OR: [{ studentMembershipId: me }, { answer: { not: null } }] },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const names = await answererNames(db, rows);
    res.json({ data: rows.map((row) => toLessonDoubt(row, names, me)) });
  });

  router.post('/student/lessons/:id/doubts', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const { question } = doubtQuestionSchema.parse(req.body);
    const db = scope(auth);
    const me = auth.membership.id;
    await lessonForStudent(db, id, me);
    const waiting = await db.doubt.count({ where: { studentMembershipId: me, answer: null } });
    if (waiting >= MAX_OPEN_DOUBTS) {
      throw conflict(`You already have ${MAX_OPEN_DOUBTS} doubts waiting for an answer. Ask more once some are answered.`);
    }
    const row = await db.doubt.create({
      data: { academyId: auth.membership.academyId, lessonId: id, studentMembershipId: me, question },
    });
    await audit(req, auth, 'doubt.asked', 'Doubt', row.id);
    res.status(201).json({ data: toLessonDoubt(row, new Map(), me) });
  });

  /** A student may take back their own doubt until it is answered. */
  router.delete('/student/doubts/:id', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const row = await db.doubt.findFirst({ where: { id, studentMembershipId: auth.membership.id } });
    if (!row) throw notFound('Doubt');
    if (row.answer !== null) throw conflict('An answered doubt stays, so classmates can read the answer');
    await db.doubt.deleteMany({ where: { id } });
    await audit(req, auth, 'doubt.withdrawn', 'Doubt', id);
    res.status(204).end();
  });

  return router;
}

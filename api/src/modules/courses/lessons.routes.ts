// Staff routes for lessons: add to a course, change (incl. reorder) and delete.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { lessonInputSchema, lessonUpdateSchema } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { conflict } from '../shared/errors.js';
import { loadCourse, loadLesson, toLesson } from './courses.service.js';

export function lessonRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.post('/courses/:id/lessons', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = lessonInputSchema.parse(req.body);
    const db = scope(auth);
    await loadCourse(db, id);

    const last = await db.lesson.aggregate({ where: { courseId: id }, _max: { position: true } });
    const created = await db.lesson.create({
      data: {
        academyId: auth.membership.academyId,
        courseId: id,
        title: input.title,
        content: input.content ?? '',
        position: (last._max.position ?? 0) + 1,
      },
    });
    await audit(req, auth, 'lesson.created', 'Lesson', created.id);
    res.status(201).json({ data: toLesson(await loadLesson(db, created.id)) });
  });

  router.patch('/lessons/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = lessonUpdateSchema.parse(req.body);
    const db = scope(auth);
    const lesson = await loadLesson(db, id);

    await db.lesson.updateMany({ where: { id }, data: { title: input.title, content: input.content } });

    if (input.position !== undefined && input.position !== lesson.position) {
      const siblings = await db.lesson.findMany({
        where: { courseId: lesson.courseId },
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        select: { id: true },
      });
      const order = siblings.map((row) => row.id).filter((other) => other !== id);
      order.splice(Math.min(input.position, order.length + 1) - 1, 0, id);
      await db.$transaction(
        order.map((lessonId, index) =>
          db.lesson.updateMany({ where: { id: lessonId }, data: { position: index + 1 } }),
        ),
      );
    }
    await audit(req, auth, 'lesson.updated', 'Lesson', id);
    res.json({ data: toLesson(await loadLesson(db, id)) });
  });

  router.delete('/lessons/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const lesson = await loadLesson(db, id);
    if (lesson.files.length > 0) {
      throw conflict('Remove the files before deleting the lesson');
    }
    await db.lesson.deleteMany({ where: { id } });
    await audit(req, auth, 'lesson.deleted', 'Lesson', id);
    res.status(204).end();
  });

  return router;
}

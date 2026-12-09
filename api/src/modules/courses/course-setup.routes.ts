// Staff routes for courses: list, create, view with lessons, change (incl. publish) and delete.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { courseInputSchema, courseUpdateSchema, paginationQuerySchema } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { conflict } from '../shared/errors.js';
import { checkReferences, courseInclude, detail, loadCourse, toCourse } from './courses.service.js';

export function courseSetupRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/courses', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const [rows, total] = await Promise.all([
      db.course.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: courseInclude,
      }),
      db.course.count(),
    ]);
    res.json({ data: rows.map(toCourse), meta: { page, pageSize, total } });
  });

  router.post('/courses', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = courseInputSchema.parse(req.body);
    const db = scope(auth);
    await checkReferences(db, input.subjectId, input.classIds);

    const academyId = auth.membership.academyId;
    const created = await db.course.create({
      data: {
        academyId,
        title: input.title,
        description: input.description ?? '',
        subjectId: input.subjectId ?? null,
      },
    });
    if (input.classIds?.length) {
      await db.courseClass.createMany({
        data: [...new Set(input.classIds)].map((classGroupId) => ({ academyId, courseId: created.id, classGroupId })),
      });
    }
    await audit(req, auth, 'course.created', 'Course', created.id);
    res.status(201).json({ data: toCourse(await loadCourse(db, created.id)) });
  });

  router.get('/courses/:id', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { id } = idParam.parse(req.params);
    res.json({ data: await detail(db, await loadCourse(db, id)) });
  });

  router.patch('/courses/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = courseUpdateSchema.parse(req.body);
    const db = scope(auth);
    const existing = await loadCourse(db, id);
    await checkReferences(db, input.subjectId, input.classIds);

    await db.course.updateMany({
      where: { id },
      data: {
        title: input.title,
        description: input.description,
        status: input.status,
        ...(input.subjectId !== undefined ? { subjectId: input.subjectId } : {}),
      },
    });
    if (input.classIds) {
      const academyId = auth.membership.academyId;
      await db.courseClass.deleteMany({ where: { courseId: id } });
      if (input.classIds.length > 0) {
        await db.courseClass.createMany({
          data: [...new Set(input.classIds)].map((classGroupId) => ({ academyId, courseId: id, classGroupId })),
        });
      }
    }
    const action =
      input.status && input.status !== existing.status
        ? input.status === 'PUBLISHED'
          ? 'course.published'
          : 'course.unpublished'
        : 'course.updated';
    await audit(req, auth, action, 'Course', id);
    res.json({ data: toCourse(await loadCourse(db, id)) });
  });

  router.delete('/courses/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    await loadCourse(db, id);
    if ((await db.lesson.count({ where: { courseId: id } })) > 0) {
      throw conflict('Remove the lessons before deleting the course');
    }
    await db.course.deleteMany({ where: { id } });
    await audit(req, auth, 'course.deleted', 'Course', id);
    res.status(204).end();
  });

  return router;
}

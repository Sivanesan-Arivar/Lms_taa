// Student routes for courses: the published courses of my classes, and one with its lessons.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { requireRole } from '../../middleware/auth.js';
import { idParam, tenantTools } from '../shared/access.js';
import { coursesFor, detail, loadCourse, visibleTo } from './courses.service.js';

export function studentCourseRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope } = tenantTools(prisma);

  router.get('/student/courses', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    res.json({ data: await coursesFor(scope(auth), auth.membership.id) });
  });

  router.get('/student/courses/:id', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    res.json({ data: await detail(db, await loadCourse(db, id, visibleTo(auth.membership.id))) });
  });

  return router;
}

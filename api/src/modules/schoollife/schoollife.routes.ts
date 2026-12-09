// Mounts the school-life routes: attendance, homework (staff, student, downloads) and calendar.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { Env } from '../../config/env.js';
import type { Storage } from '../../lib/storage.js';
import { assignmentRoutes } from './assignments.routes.js';
import { attendanceRoutes } from './attendance.routes.js';
import { calendarRoutes } from './calendar.routes.js';
import { homeworkFileRoutes } from './homework-files.routes.js';
import { studentHomeworkRoutes } from './student-homework.routes.js';

interface Deps {
  prisma: PrismaClient;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

export function schoolLifeRouter({ prisma, storage, env }: Deps): Router {
  const router = Router();
  router.use(attendanceRoutes({ prisma }));
  router.use(assignmentRoutes({ prisma, storage, env }));
  router.use(homeworkFileRoutes({ prisma, storage }));
  router.use(studentHomeworkRoutes({ prisma, storage, env }));
  router.use(calendarRoutes({ prisma }));
  return router;
}

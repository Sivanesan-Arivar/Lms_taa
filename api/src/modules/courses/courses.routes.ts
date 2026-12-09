// Mounts the course routes. Administrators and teachers build courses; students read what is
// published for their classes.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { Env } from '../../config/env.js';
import type { Storage } from '../../lib/storage.js';
import { courseSetupRoutes } from './course-setup.routes.js';
import { lessonFileRoutes } from './lesson-files.routes.js';
import { lessonRoutes } from './lessons.routes.js';
import { studentCourseRoutes } from './student-courses.routes.js';

interface Deps {
  prisma: PrismaClient;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

export function coursesRouter({ prisma, storage, env }: Deps): Router {
  const router = Router();
  router.use(courseSetupRoutes({ prisma }));
  router.use(lessonRoutes({ prisma }));
  router.use(lessonFileRoutes({ prisma, storage, env }));
  router.use(studentCourseRoutes({ prisma }));
  return router;
}

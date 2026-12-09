// Mounts the academic-structure routes: years, terms, subjects, classes, guardian links, own records.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { academicYearRoutes } from './academic-years.routes.js';
import { classRoutes } from './classes.routes.js';
import { guardianLinkRoutes } from './guardian-links.routes.js';
import { ownRecordRoutes } from './own-records.routes.js';
import { subjectRoutes } from './subjects.routes.js';
import { termRoutes } from './terms.routes.js';

export function academicsRouter({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  router.use(academicYearRoutes({ prisma }));
  router.use(termRoutes({ prisma }));
  router.use(subjectRoutes({ prisma }));
  router.use(classRoutes({ prisma }));
  router.use(guardianLinkRoutes({ prisma }));
  router.use(ownRecordRoutes({ prisma }));
  return router;
}

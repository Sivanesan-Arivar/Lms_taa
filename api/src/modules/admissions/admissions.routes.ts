// Mounts the admissions routes: public website, the academy's admissions office, and parents.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { Env } from '../../config/env.js';
import type { Logger } from '../../lib/logger.js';
import { admissionFormRoutes } from './admission-form.routes.js';
import { admissionsOfficeRoutes } from './admissions-office.routes.js';
import { admissionsWebsiteRoutes } from './admissions-website.routes.js';
import { guardianApplicationRoutes } from './guardian-applications.routes.js';

interface AdmissionsDeps {
  prisma: PrismaClient;
  env: Pick<Env, 'ADMISSIONS_ACADEMY_SLUG' | 'LOGIN_RATE_LIMIT_MAX' | 'ADMISSION_MIN_FILL_SECONDS'>;
  logger?: Pick<Logger, 'warn'>;
}

/**
 * Admissions.
 *
 * - The website may ask whether applications are open and send one. Applying creates the
 *   parent's account (a GUARDIAN membership) in the academy named by ADMISSIONS_ACADEMY_SLUG;
 *   the academy is never taken from the request. A signed, timed form token and a hidden trap
 *   field keep bots out.
 * - Academy administrators work applications in their own academy only, and admit them,
 *   which creates the student, links them to the parent and optionally places them in a class.
 * - A parent sees the stage of their own applications, never the academy's notes.
 */
export function admissionsRouter({ prisma, env, logger }: AdmissionsDeps): Router {
  const router = Router();
  router.use(admissionsWebsiteRoutes({ prisma, env, logger }));
  router.use(admissionFormRoutes({ prisma }));
  router.use(admissionsOfficeRoutes({ prisma }));
  router.use(guardianApplicationRoutes({ prisma }));
  return router;
}

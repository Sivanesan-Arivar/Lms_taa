// Mounts the assessment routes: question bank, assessment setup, review and marking, students,
// practice and the weak-topic list.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { Env } from '../../config/env.js';
import type { Storage } from '../../lib/storage.js';
import { assessmentSetupRoutes } from './assessment-setup.routes.js';
import { attemptReviewRoutes } from './attempt-review.routes.js';
import { questionBankRoutes } from './question-bank.routes.js';
import { practiceRoutes } from './practice.routes.js';
import { studentAttemptRoutes } from './student-attempts.routes.js';

interface Deps {
  prisma: PrismaClient;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

export function assessmentsRouter({ prisma, storage, env }: Deps): Router {
  const router = Router();
  router.use(questionBankRoutes({ prisma, storage, env }));
  router.use(practiceRoutes({ prisma }));
  router.use(assessmentSetupRoutes({ prisma }));
  router.use(attemptReviewRoutes({ prisma }));
  router.use(studentAttemptRoutes({ prisma }));
  return router;
}

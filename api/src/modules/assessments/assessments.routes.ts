// Mounts the assessment routes: question bank, assessment setup, review and marking, students.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { assessmentSetupRoutes } from './assessment-setup.routes.js';
import { attemptReviewRoutes } from './attempt-review.routes.js';
import { questionBankRoutes } from './question-bank.routes.js';
import { studentAttemptRoutes } from './student-attempts.routes.js';

export function assessmentsRouter({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  router.use(questionBankRoutes({ prisma }));
  router.use(assessmentSetupRoutes({ prisma }));
  router.use(attemptReviewRoutes({ prisma }));
  router.use(studentAttemptRoutes({ prisma }));
  return router;
}

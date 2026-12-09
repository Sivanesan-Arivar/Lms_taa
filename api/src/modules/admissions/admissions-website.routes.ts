// Public website routes: whether applications are open, and applying (which creates the parent's account).
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Env } from '../../config/env.js';
import { ERROR_CODES, admissionApplyRequestSchema } from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import { hashPassword } from '../../lib/password.js';
import { checkApplication, loadFormSettings } from './admission-form.service.js';
import { createApplication } from './admissions.service.js';

interface Deps {
  prisma: PrismaClient;
  env: Pick<Env, 'ADMISSIONS_ACADEMY_SLUG' | 'LOGIN_RATE_LIMIT_MAX'>;
}

export function admissionsWebsiteRoutes({ prisma, env }: Deps): Router {
  const router = Router();

  // Applying creates an account, so it is limited per address like signing in.
  const applyLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: env.LOGIN_RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: () => {
      throw new AppError(429, ERROR_CODES.RATE_LIMITED, 'Too many applications from this address. Try again later.');
    },
  });

  /** The academy that takes applications from the website, or null when none is configured. */
  async function admissionsAcademy() {
    if (!env.ADMISSIONS_ACADEMY_SLUG) return null;
    const academy = await prisma.academy.findUnique({ where: { slug: env.ADMISSIONS_ACADEMY_SLUG } });
    return academy && academy.status === 'ACTIVE' ? academy : null;
  }

  router.get('/admissions/form', async (_req, res) => {
    const academy = await admissionsAcademy();
    const form = academy ? await loadFormSettings(prisma, academy.id) : null;
    res.set('Cache-Control', 'no-store');
    res.json({ data: { open: academy !== null && form !== null && form.open, academyName: academy?.name ?? null, form } });
  });

  router.post('/admissions/apply', applyLimiter, async (req, res) => {
    const input = admissionApplyRequestSchema.parse(req.body);
    const academy = await admissionsAcademy();
    const form = academy ? await loadFormSettings(prisma, academy.id) : null;
    if (!academy || !form?.open) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Online applications are not open. Please contact the academy.');
    }
    const answers = checkApplication(form, input);
    if (await prisma.user.findUnique({ where: { email: input.email } })) {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        'An account already uses this email address. Sign in with Parent Login, or use a different email address.',
      );
    }

    const passwordHash = await hashPassword(input.password);
    const created = await createApplication(prisma, academy.id, input, passwordHash, answers);

    await recordAudit(prisma, {
      academyId: academy.id,
      actorUserId: created.userId,
      action: 'admission.applied',
      entityType: 'AdmissionApplication',
      entityId: created.applicationId,
      after: { grade: input.grade, programme: input.programme },
      ip: req.ip,
    });
    res.status(201).json({ data: { id: created.applicationId } });
  });

  return router;
}

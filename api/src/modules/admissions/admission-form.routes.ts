// The academy administrator's set-up of the website admission form: wording, open or closed,
// programme choices, optional built-in questions and the academy's own questions.
import type { Prisma, PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { admissionFormSettingsSchema } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { tenantTools } from '../shared/access.js';
import { loadFormSettings } from './admission-form.service.js';

export function admissionFormRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/admissions/form/settings', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    res.json({ data: await loadFormSettings(scope(auth), auth.membership.academyId) });
  });

  router.put('/admissions/form/settings', async (req, res) => {
    const auth = requireRole(req, 'ACADEMY_ADMIN');
    const settings = admissionFormSettingsSchema.parse(req.body);
    const academyId = auth.membership.academyId;
    const json = settings as unknown as Prisma.InputJsonValue;
    await scope(auth).admissionForm.upsert({
      where: { academyId },
      create: { academyId, settings: json },
      update: { settings: json },
    });
    await audit(req, auth, 'admission_form.updated', 'AdmissionForm', academyId, {
      open: settings.open,
      questions: settings.questions.length,
    });
    res.json({ data: settings });
  });

  return router;
}

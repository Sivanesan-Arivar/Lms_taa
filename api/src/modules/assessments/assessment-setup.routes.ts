// Staff routes that build assessments: list, create, view, change (incl. publish) and delete.
// A teacher works only with assessments for their own classes (or not yet set for a class).
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import {
  assessmentInputSchema,
  assessmentUpdateSchema,
  paginationQuerySchema,
  type AssessmentDetail,
} from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { conflict, invalid } from '../shared/errors.js';
import {
  assessmentInclude,
  checkWindow,
  loadAssessment,
  setClasses,
  setQuestions,
  summarise,
  toAssessment,
  toGradeCounts,
  toInstant,
} from './assessments.service.js';
import { classWorkReached, mergeClassChoice, requireReachedClasses } from '../shared/reach.js';
import { toQuestion } from './questions.service.js';

export function assessmentSetupRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/assessments', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const where = classWorkReached(auth);
    const [rows, total] = await Promise.all([
      db.assessment.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: assessmentInclude,
      }),
      db.assessment.count({ where }),
    ]);
    const counts = await toGradeCounts(db, rows.map((row) => row.id));
    res.json({
      data: rows.map((row) => toAssessment(row, counts.get(row.id) ?? 0)),
      meta: { page, pageSize, total },
    });
  });

  router.post('/assessments', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = assessmentInputSchema.parse(req.body);
    const db = scope(auth);
    const academyId = auth.membership.academyId;
    const opensAt = toInstant(input.opensAt) ?? null;
    const closesAt = toInstant(input.closesAt) ?? null;
    checkWindow(opensAt, closesAt);
    if (input.classIds) await requireReachedClasses(db, auth, input.classIds);

    const created = await db.assessment.create({
      data: {
        academyId,
        title: input.title,
        instructions: input.instructions ?? '',
        durationMinutes: input.durationMinutes,
        opensAt,
        closesAt,
      },
    });
    try {
      if (input.classIds) await setClasses(db, academyId, created.id, input.classIds);
      if (input.questionIds) await setQuestions(db, academyId, created.id, input.questionIds);
    } catch (error) {
      await db.assessment.deleteMany({ where: { id: created.id } });
      throw error;
    }
    await audit(req, auth, 'assessment.created', 'Assessment', created.id);
    res.status(201).json({ data: await summarise(db, await loadAssessment(db, created.id)) });
  });

  router.get('/assessments/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { id } = idParam.parse(req.params);
    const row = await loadAssessment(db, id, classWorkReached(auth));
    const detail: AssessmentDetail = {
      ...(await summarise(db, row)),
      questions: row.questions.map((link) => toQuestion(link.question, link.points)),
    };
    res.json({ data: detail });
  });

  router.patch('/assessments/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = assessmentUpdateSchema.parse(req.body);
    const db = scope(auth);
    const existing = await loadAssessment(db, id, classWorkReached(auth));
    const academyId = auth.membership.academyId;

    const started = existing._count.attempts > 0;
    if (
      started &&
      (input.questionIds !== undefined ||
        input.status === 'DRAFT' ||
        (input.durationMinutes !== undefined && input.durationMinutes !== existing.durationMinutes))
    ) {
      throw conflict('Students have already started this assessment, so its questions, time limit and status are fixed');
    }
    const opensAt = input.opensAt === undefined ? existing.opensAt : toInstant(input.opensAt) ?? null;
    const closesAt = input.closesAt === undefined ? existing.closesAt : toInstant(input.closesAt) ?? null;
    checkWindow(opensAt, closesAt);

    if (input.questionIds) await setQuestions(db, academyId, id, input.questionIds);
    if (input.classIds) {
      const linked = existing.classes.map((link) => link.classGroupId);
      await setClasses(db, academyId, id, await mergeClassChoice(db, auth, linked, input.classIds));
    }

    const questionCount = input.questionIds ? new Set(input.questionIds).size : existing.questions.length;
    const status = input.status ?? existing.status;
    if (status === 'PUBLISHED' && questionCount === 0) {
      throw invalid('Add at least one question before publishing');
    }

    await db.assessment.updateMany({
      where: { id },
      data: {
        title: input.title,
        instructions: input.instructions,
        durationMinutes: input.durationMinutes,
        opensAt,
        closesAt,
        status: input.status,
      },
    });
    const action =
      input.status && input.status !== existing.status
        ? input.status === 'PUBLISHED'
          ? 'assessment.published'
          : 'assessment.unpublished'
        : 'assessment.updated';
    await audit(req, auth, action, 'Assessment', id);
    res.json({ data: await summarise(db, await loadAssessment(db, id)) });
  });

  router.delete('/assessments/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const existing = await loadAssessment(db, id, classWorkReached(auth));
    if (existing._count.attempts > 0) throw conflict('Students have already taken this assessment');
    await db.assessment.deleteMany({ where: { id } });
    await audit(req, auth, 'assessment.deleted', 'Assessment', id);
    res.status(204).end();
  });

  return router;
}

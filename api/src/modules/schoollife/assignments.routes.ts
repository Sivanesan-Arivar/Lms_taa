// Staff routes for homework: assignments, their pictures, the hand-ins and marking them.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import {
  MAX_HOMEWORK_IMAGES,
  assignmentInputSchema,
  assignmentUpdateSchema,
  gradeSubmissionRequestSchema,
  paginationQuerySchema,
} from '../../contracts/index.js';
import type { Storage } from '../../lib/storage.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { conflict, invalid, notFound } from '../shared/errors.js';
import { receiveUpload } from '../shared/uploads.js';
import {
  assignmentInclude,
  loadAssignment,
  present,
  setAssignmentClasses,
  submissionInclude,
  toAssignment,
  toSubmission,
  ungraded,
} from './assignments.service.js';
import { checkClasses } from './class-checks.js';
import { IMAGE_RULES } from './homework-uploads.js';

interface Deps {
  prisma: PrismaClient;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

export function assignmentRoutes({ prisma, storage, env }: Deps): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/assignments', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const [rows, total] = await Promise.all([
      db.assignment.findMany({
        orderBy: [{ dueAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: assignmentInclude,
      }),
      db.assignment.count(),
    ]);
    const counts = await ungraded(db, rows.map((row) => row.id));
    res.json({
      data: rows.map((row) => toAssignment(row, counts.get(row.id) ?? 0)),
      meta: { page, pageSize, total },
    });
  });

  router.post('/assignments', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = assignmentInputSchema.parse(req.body);
    const db = scope(auth);
    const academyId = auth.membership.academyId;
    if (input.classIds) await checkClasses(db, input.classIds);
    const created = await db.assignment.create({
      data: {
        academyId,
        title: input.title,
        instructions: input.instructions ?? '',
        dueAt: new Date(input.dueAt),
        maxPoints: input.maxPoints,
      },
    });
    if (input.classIds) await setAssignmentClasses(db, academyId, created.id, input.classIds);
    await audit(req, auth, 'assignment.created', 'Assignment', created.id);
    res.status(201).json({ data: await present(db, await loadAssignment(db, created.id)) });
  });

  router.get('/assignments/:id', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { id } = idParam.parse(req.params);
    res.json({ data: await present(db, await loadAssignment(db, id)) });
  });

  router.patch('/assignments/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = assignmentUpdateSchema.parse(req.body);
    const db = scope(auth);
    const existing = await loadAssignment(db, id);

    if (input.maxPoints !== undefined && input.maxPoints !== existing.maxPoints) {
      const highest = await db.submission.aggregate({ where: { assignmentId: id }, _max: { points: true } });
      if ((highest._max.points ?? 0) > input.maxPoints) {
        throw conflict('A mark already given is higher than the new maximum');
      }
    }
    if (input.classIds) await setAssignmentClasses(db, auth.membership.academyId, id, input.classIds);
    await db.assignment.updateMany({
      where: { id },
      data: {
        title: input.title,
        instructions: input.instructions,
        dueAt: input.dueAt ? new Date(input.dueAt) : undefined,
        maxPoints: input.maxPoints,
        status: input.status,
      },
    });
    await audit(req, auth, 'assignment.updated', 'Assignment', id);
    res.json({ data: await present(db, await loadAssignment(db, id)) });
  });

  router.delete('/assignments/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const existing = await loadAssignment(db, id);
    if (existing._count.submissions > 0) throw conflict('Students have already handed in work for this assignment');
    await db.assignment.deleteMany({ where: { id } });
    await audit(req, auth, 'assignment.deleted', 'Assignment', id);
    res.status(204).end();
  });

  router.get('/assignments/:id/submissions', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { id } = idParam.parse(req.params);
    await loadAssignment(db, id);
    const rows = await db.submission.findMany({
      where: { assignmentId: id },
      orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      include: submissionInclude,
    });
    res.json({ data: rows.map(toSubmission) });
  });

  router.post('/submissions/:id/grade', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = gradeSubmissionRequestSchema.parse(req.body);
    const db = scope(auth);
    const row = await db.submission.findFirst({ where: { id }, include: submissionInclude });
    if (!row) throw notFound('Submission');
    if (input.points > row.assignment.maxPoints) {
      throw invalid(`This assignment is worth at most ${row.assignment.maxPoints} points`);
    }
    await db.submission.updateMany({
      where: { id },
      data: { points: input.points, feedback: input.feedback ?? '', gradedAt: new Date() },
    });
    await audit(req, auth, 'submission.graded', 'Submission', id);
    const after = await db.submission.findFirst({ where: { id }, include: submissionInclude });
    res.json({ data: toSubmission(after ?? row) });
  });

  /** A teacher adds a picture to the homework (a diagram, a photo of the question). */
  router.post('/assignments/:id/images', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    await loadAssignment(db, id);
    if ((await db.assignmentImage.count({ where: { assignmentId: id } })) >= MAX_HOMEWORK_IMAGES) {
      throw invalid(`At most ${MAX_HOMEWORK_IMAGES} images on one assignment`);
    }
    const academyId = auth.membership.academyId;
    const image = await receiveUpload(storage, req, academyId, env.MAX_UPLOAD_MB, IMAGE_RULES);
    try {
      await db.assignmentImage.create({ data: { academyId, assignmentId: id, ...image } });
    } catch (error) {
      await storage.remove(academyId, image.storedName);
      throw error;
    }
    await audit(req, auth, 'assignment.image_added', 'Assignment', id);
    res.status(201).json({ data: await present(db, await loadAssignment(db, id)) });
  });

  router.delete('/assignments/:id/images/:imageId', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id, imageId } = z.object({ id: z.uuid(), imageId: z.uuid() }).parse(req.params);
    const db = scope(auth);
    const image = await db.assignmentImage.findFirst({ where: { id: imageId, assignmentId: id } });
    if (!image) throw notFound('Image');
    await db.assignmentImage.deleteMany({ where: { id: imageId } });
    await storage.remove(auth.membership.academyId, image.storedName);
    await audit(req, auth, 'assignment.image_removed', 'Assignment', id);
    res.status(204).end();
  });

  return router;
}

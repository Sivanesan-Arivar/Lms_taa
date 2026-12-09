// Student routes for homework: my assignments, and handing in text, a file or photos.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import { MAX_HOMEWORK_IMAGES, submitAssignmentRequestSchema } from '../../contracts/index.js';
import type { Storage } from '../../lib/storage.js';
import { requireRole } from '../../middleware/auth.js';
import { idParam, tenantTools } from '../shared/access.js';
import { invalid, notFound } from '../shared/errors.js';
import { FILE_RULES, receiveUpload } from '../shared/uploads.js';
import { assignmentsFor, myAssignment, ownSubmission } from './assignments.service.js';
import { IMAGE_RULES } from './homework-uploads.js';

interface Deps {
  prisma: PrismaClient;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

export function studentHomeworkRoutes({ prisma, storage, env }: Deps): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/student/assignments', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    res.json({ data: await assignmentsFor(scope(auth), auth.membership.id) });
  });

  router.post('/student/assignments/:id/submission', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const input = submitAssignmentRequestSchema.parse(req.body);
    const db = scope(auth);
    const { existing, key } = await ownSubmission(db, auth, id);
    if (!existing && input.text === '') throw invalid('Write your answer or attach a file before handing in');

    if (existing) {
      await db.submission.updateMany({ where: { id: existing.id }, data: { text: input.text, submittedAt: new Date() } });
    } else {
      await db.submission.create({ data: { ...key, academyId: auth.membership.academyId, text: input.text } });
    }
    await audit(req, auth, 'submission.saved', 'Assignment', id);
    res.json({ data: await myAssignment(db, auth, id) });
  });

  /** Attaches one file (replacing any earlier one). The body is the file, as for lesson files. */
  router.post('/student/assignments/:id/submission/file', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const { existing, key } = await ownSubmission(db, auth, id);

    const academyId = auth.membership.academyId;
    const saved = await receiveUpload(storage, req, academyId, env.MAX_UPLOAD_MB, FILE_RULES);
    const file = {
      fileStoredName: saved.storedName,
      fileOriginalName: saved.originalName,
      fileMimeType: saved.mimeType,
      fileSizeBytes: saved.sizeBytes,
      submittedAt: new Date(),
    };
    try {
      if (existing) await db.submission.updateMany({ where: { id: existing.id }, data: file });
      else await db.submission.create({ data: { ...key, academyId, ...file } });
    } catch (error) {
      // Never leave bytes on disk without a row that owns them.
      await storage.remove(academyId, saved.storedName);
      throw error;
    }
    if (existing?.fileStoredName) await storage.remove(academyId, existing.fileStoredName);
    await audit(req, auth, 'submission.file_attached', 'Assignment', id);
    res.status(201).json({ data: await myAssignment(db, auth, id) });
  });

  /** A student adds a photo of their written work (up to MAX_HOMEWORK_IMAGES); this hands the work in. */
  router.post('/student/assignments/:id/submission/images', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const { existing, key } = await ownSubmission(db, auth, id);
    if (existing && (await db.submissionImage.count({ where: { submissionId: existing.id } })) >= MAX_HOMEWORK_IMAGES) {
      throw invalid(`At most ${MAX_HOMEWORK_IMAGES} photos in one hand-in`);
    }
    const academyId = auth.membership.academyId;
    const image = await receiveUpload(storage, req, academyId, env.MAX_UPLOAD_MB, IMAGE_RULES);
    try {
      const submission = existing
        ? await db.submission.update({ where: { id: existing.id }, data: { submittedAt: new Date() } })
        : await db.submission.create({ data: { ...key, academyId } });
      await db.submissionImage.create({ data: { academyId, submissionId: submission.id, ...image } });
    } catch (error) {
      await storage.remove(academyId, image.storedName);
      throw error;
    }
    await audit(req, auth, 'submission.image_added', 'Assignment', id);
    res.status(201).json({ data: await myAssignment(db, auth, id) });
  });

  router.delete('/student/assignments/:id/submission/images/:imageId', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id, imageId } = z.object({ id: z.uuid(), imageId: z.uuid() }).parse(req.params);
    const db = scope(auth);
    const { existing } = await ownSubmission(db, auth, id);
    const image = existing ? await db.submissionImage.findFirst({ where: { id: imageId, submissionId: existing.id } }) : null;
    if (!image) throw notFound('Image');
    await db.submissionImage.deleteMany({ where: { id: imageId } });
    await storage.remove(auth.membership.academyId, image.storedName);
    await audit(req, auth, 'submission.image_removed', 'Assignment', id);
    res.json({ data: await myAssignment(db, auth, id) });
  });

  return router;
}

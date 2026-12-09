// Lesson files: staff upload and delete them; staff and students of visible courses download them.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { sendStoredFile, type Storage } from '../../lib/storage.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { notFound } from '../shared/errors.js';
import { FILE_RULES, receiveUpload } from '../shared/uploads.js';
import { loadLesson, toFile, visibleTo } from './courses.service.js';

interface Deps {
  prisma: PrismaClient;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

export function lessonFileRoutes({ prisma, storage, env }: Deps): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  /** Upload: the request body is the file itself (see receiveUpload). */
  router.post('/lessons/:id/files', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    await loadLesson(db, id);

    const academyId = auth.membership.academyId;
    const saved = await receiveUpload(storage, req, academyId, env.MAX_UPLOAD_MB, FILE_RULES);
    try {
      const created = await db.mediaFile.create({
        data: {
          academyId,
          lessonId: id,
          originalName: saved.originalName,
          storedName: saved.storedName,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          uploadedBy: auth.user.id,
        },
      });
      await audit(req, auth, 'file.uploaded', 'MediaFile', created.id);
      res.status(201).json({ data: toFile(created) });
    } catch (error) {
      // Never leave bytes on disk without a row that owns them.
      await storage.remove(academyId, saved.storedName);
      throw error;
    }
  });

  router.delete('/files/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const file = await db.mediaFile.findFirst({ where: { id } });
    if (!file) throw notFound('File');
    await db.mediaFile.deleteMany({ where: { id } });
    await storage.remove(auth.membership.academyId, file.storedName);
    await audit(req, auth, 'file.deleted', 'MediaFile', id);
    res.status(204).end();
  });

  /** Download. Staff may read any file of their academy; a student only files of visible courses. */
  router.get('/files/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const file = await db.mediaFile.findFirst({
      where: {
        id,
        ...(auth.membership.role === 'STUDENT' ? { lesson: { course: visibleTo(auth.membership.id) } } : {}),
      },
    });
    if (!file) throw notFound('File');

    try {
      await sendStoredFile(res, storage.resolve(auth.membership.academyId, file.storedName), {
        mimeType: file.mimeType,
        name: file.originalName,
      });
    } catch {
      throw notFound('File');
    }
  });

  return router;
}

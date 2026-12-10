// Downloads of homework files and pictures, for staff and for the student they belong to.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { sendStoredFile, type Storage } from '../../lib/storage.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { notFound } from '../shared/errors.js';
import { classWorkReached, studentsReached } from '../shared/reach.js';
import { assignmentVisibleTo } from './assignments.service.js';

export function homeworkFileRoutes({ prisma, storage }: { prisma: PrismaClient; storage: Storage }): Router {
  const router = Router();
  const { scope } = tenantTools(prisma);

  /** The attached file: staff of the academy, or the student who handed it in. */
  router.get('/submissions/:id/file', async (req, res) => {
    const auth = requireRole(req, ...STAFF, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const row = await scope(auth).submission.findFirst({
      where: {
        id,
        ...(auth.membership.role === 'STUDENT' ? { studentMembershipId: auth.membership.id } : { student: studentsReached(auth) }),
      },
    });
    if (!row?.fileStoredName || !row.fileMimeType || !row.fileOriginalName) throw notFound('File');
    try {
      await sendStoredFile(res, storage.resolve(auth.membership.academyId, row.fileStoredName), {
        mimeType: row.fileMimeType,
        name: row.fileOriginalName,
      });
    } catch {
      throw notFound('File');
    }
  });

  /**
   * One homework image. Staff: any in their academy. A student: images on homework set for
   * their classes, and photos in their own hand-in only.
   */
  router.get('/homework-images/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const student = auth.membership.role === 'STUDENT' ? auth.membership.id : null;
    const onAssignment = await db.assignmentImage.findFirst({
      where: { id, assignment: student ? assignmentVisibleTo(student) : classWorkReached(auth) },
    });
    const image =
      onAssignment ??
      (await db.submissionImage.findFirst({
        where: { id, submission: student ? { studentMembershipId: student } : { student: studentsReached(auth) } },
      }));
    if (!image) throw notFound('Image');
    try {
      await sendStoredFile(res, storage.resolve(auth.membership.academyId, image.storedName), {
        mimeType: image.mimeType,
        name: image.originalName,
      });
    } catch {
      throw notFound('Image');
    }
  });

  return router;
}

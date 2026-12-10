// Study material library: staff upload, edit and remove notes and previous-year papers;
// students list and download those for the academy and for their own classes. A teacher works
// with academy-wide items and those of their own classes.
import type { Prisma, PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { Env } from '../../config/env.js';
import {
  materialListQuerySchema,
  materialUpdateSchema,
  materialUploadQuerySchema,
  paginationQuerySchema,
} from '../../contracts/index.js';
import { sendStoredFile, type Storage } from '../../lib/storage.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { notFound } from '../shared/errors.js';
import { academyOrOwnClass, requireReachedClass } from '../shared/reach.js';
import { receiveUpload } from '../shared/uploads.js';
import {
  MATERIAL_RULES,
  checkMaterialReferences,
  materialInclude,
  materialOrder,
  toMaterial,
  visibleToStudent,
} from './materials.service.js';

interface Deps {
  prisma: PrismaClient;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

/** Most items a student's library lists at once. */
const STUDENT_LIST_LIMIT = 500;

export function materialRoutes({ prisma, storage, env }: Deps): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  /** Filters shared by the staff and student lists. */
  const filters = (query: unknown): Prisma.StudyMaterialWhereInput => {
    const { subjectId, classId, kind } = materialListQuerySchema.parse(query);
    return {
      ...(subjectId ? { subjectId } : {}),
      ...(classId ? { classGroupId: classId } : {}),
      ...(kind ? { kind } : {}),
    };
  };

  router.get('/materials', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const where: Prisma.StudyMaterialWhereInput = { AND: [filters(req.query), academyOrOwnClass(auth)] };
    const [rows, total] = await Promise.all([
      db.studyMaterial.findMany({ where, include: materialInclude, orderBy: materialOrder, skip: (page - 1) * pageSize, take: pageSize }),
      db.studyMaterial.count({ where }),
    ]);
    res.json({ data: rows.map(toMaterial), meta: { page, pageSize, total } });
  });

  /** Upload: the body is the file; title, subject, class, kind and year come in the query string. */
  router.post('/materials', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = materialUploadQuerySchema.parse(req.query);
    const db = scope(auth);
    // Check everything before reading the body, so a refused request stores nothing.
    await checkMaterialReferences(db, input);
    if (input.classId) await requireReachedClass(db, auth, input.classId);

    const academyId = auth.membership.academyId;
    const saved = await receiveUpload(storage, req, academyId, env.MAX_UPLOAD_MB, MATERIAL_RULES);
    try {
      const row = await db.studyMaterial.create({
        data: {
          academyId,
          subjectId: input.subjectId,
          classGroupId: input.classId ?? null,
          kind: input.kind,
          title: input.title,
          year: input.year ?? null,
          storedName: saved.storedName,
          originalName: saved.originalName,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          uploadedBy: auth.user.id,
        },
        include: materialInclude,
      });
      await audit(req, auth, 'material.uploaded', 'StudyMaterial', row.id);
      res.status(201).json({ data: toMaterial(row) });
    } catch (error) {
      // Never leave bytes on disk without a row that owns them.
      await storage.remove(academyId, saved.storedName);
      throw error;
    }
  });

  router.patch('/materials/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = materialUpdateSchema.parse(req.body);
    const db = scope(auth);
    if (!(await db.studyMaterial.findFirst({ where: { id, ...academyOrOwnClass(auth) } }))) throw notFound('Study material');
    await checkMaterialReferences(db, input);
    if (input.classId) await requireReachedClass(db, auth, input.classId);
    await db.studyMaterial.updateMany({
      where: { id },
      data: {
        ...(input.subjectId ? { subjectId: input.subjectId } : {}),
        ...(input.classId !== undefined ? { classGroupId: input.classId } : {}),
        ...(input.kind ? { kind: input.kind } : {}),
        ...(input.title ? { title: input.title } : {}),
        ...(input.year !== undefined ? { year: input.year } : {}),
      },
    });
    await audit(req, auth, 'material.updated', 'StudyMaterial', id);
    const row = await db.studyMaterial.findFirstOrThrow({ where: { id }, include: materialInclude });
    res.json({ data: toMaterial(row) });
  });

  router.delete('/materials/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const row = await db.studyMaterial.findFirst({ where: { id, ...academyOrOwnClass(auth) } });
    if (!row) throw notFound('Study material');
    await db.studyMaterial.deleteMany({ where: { id } });
    await storage.remove(auth.membership.academyId, row.storedName);
    await audit(req, auth, 'material.deleted', 'StudyMaterial', id);
    res.status(204).end();
  });

  /** Download. Staff: academy-wide items and their classes' (administrators: all); a student only the ones they can see. */
  router.get('/materials/:id/file', async (req, res) => {
    const auth = requireRole(req, ...STAFF, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const row = await db.studyMaterial.findFirst({
      where: { id, ...(auth.membership.role === 'STUDENT' ? visibleToStudent(auth.membership.id) : academyOrOwnClass(auth)) },
    });
    if (!row) throw notFound('Study material');
    try {
      await sendStoredFile(res, storage.resolve(auth.membership.academyId, row.storedName), {
        mimeType: row.mimeType,
        name: row.originalName,
      });
    } catch {
      throw notFound('Study material');
    }
  });

  router.get('/student/materials', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const db = scope(auth);
    const rows = await db.studyMaterial.findMany({
      where: { AND: [filters(req.query), visibleToStudent(auth.membership.id)] },
      include: materialInclude,
      orderBy: materialOrder,
      take: STUDENT_LIST_LIMIT,
    });
    res.json({ data: rows.map(toMaterial) });
  });

  return router;
}

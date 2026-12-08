import { Prisma, type PrismaClient } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import {
  ERROR_CODES,
  FILE_NAME_HEADER,
  UPLOAD_TYPES,
  courseInputSchema,
  courseUpdateSchema,
  lessonInputSchema,
  lessonUpdateSchema,
  paginationQuerySchema,
  type Course,
  type CourseDetail,
  type Lesson,
  type MediaFileInfo,
  type MembershipRole,
} from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import { DRAIN_BYTES, FileTooLargeError, displayFileName, sendStoredFile, type Storage } from '../../lib/storage.js';
import { forAcademy, type TenantClient } from '../../lib/tenant.js';
import { requireRole, type AuthContext, type AuthMembership } from '../../middleware/auth.js';

/** Administrators and teachers build courses; students read what is published for their classes. */
const STAFF: MembershipRole[] = ['ACADEMY_ADMIN', 'TEACHER'];
const idParam = z.object({ id: z.uuid() });

const notFound = (what: string) => new AppError(404, ERROR_CODES.NOT_FOUND, `${what} not found`);

const courseInclude = {
  subject: true,
  classes: { include: { classGroup: true }, orderBy: { createdAt: 'asc' } },
  _count: { select: { lessons: true } },
} satisfies Prisma.CourseInclude;
type CourseRow = Prisma.CourseGetPayload<{ include: typeof courseInclude }>;

const lessonInclude = { files: { orderBy: { createdAt: 'asc' } } } satisfies Prisma.LessonInclude;
type LessonRow = Prisma.LessonGetPayload<{ include: typeof lessonInclude }>;

const toFile = (row: { id: string; originalName: string; mimeType: string; sizeBytes: number }): MediaFileInfo => ({
  id: row.id,
  name: row.originalName,
  mimeType: row.mimeType,
  sizeBytes: row.sizeBytes,
});

const toLesson = (row: LessonRow): Lesson => ({
  id: row.id,
  title: row.title,
  content: row.content,
  position: row.position,
  files: row.files.map(toFile),
});

const toCourse = (row: CourseRow): Course => ({
  id: row.id,
  title: row.title,
  description: row.description,
  status: row.status,
  subject: row.subject ? { id: row.subject.id, name: row.subject.name } : null,
  classes: row.classes.map((link) => ({ id: link.classGroup.id, name: link.classGroup.name })),
  lessonCount: row._count.lessons,
});

/** The courses one student may see: published, and assigned to a class the student is in. */
const visibleTo = (studentMembershipId: string): Prisma.CourseWhereInput => ({
  status: 'PUBLISHED',
  classes: { some: { classGroup: { students: { some: { studentMembershipId } } } } },
});

/** The published courses of a student's classes. Shared with the student and guardian overviews. */
export async function coursesFor(db: TenantClient, studentMembershipId: string): Promise<Course[]> {
  const rows = await db.course.findMany({
    where: visibleTo(studentMembershipId),
    orderBy: [{ title: 'asc' }, { id: 'asc' }],
    include: courseInclude,
  });
  return rows.map(toCourse);
}

interface Deps {
  prisma: PrismaClient;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

export function coursesRouter({ prisma, storage, env }: Deps): Router {
  const router = Router();
  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;

  type Scoped = AuthContext & { membership: AuthMembership };
  /** Every query below goes through this: the academy comes from the session only. */
  const scope = (auth: Scoped): TenantClient => forAcademy(prisma, auth.membership.academyId);

  const audit = (req: Request, auth: Scoped, action: string, entityType: string, entityId: string) =>
    recordAudit(prisma, {
      academyId: auth.membership.academyId,
      actorUserId: auth.user.id,
      action,
      entityType,
      entityId,
      ip: req.ip,
    });

  /** Subject and classes named in the request must belong to the caller's academy. */
  async function checkReferences(db: TenantClient, subjectId?: string | null, classIds?: string[]) {
    if (subjectId) {
      if (!(await db.subject.findFirst({ where: { id: subjectId } }))) throw notFound('Subject');
    }
    if (classIds && classIds.length > 0) {
      const found = await db.classGroup.count({ where: { id: { in: classIds } } });
      if (found !== new Set(classIds).size) throw notFound('Class');
    }
  }

  async function loadCourse(db: TenantClient, id: string, where: Prisma.CourseWhereInput = {}) {
    const row = await db.course.findFirst({ where: { ...where, id }, include: courseInclude });
    if (!row) throw notFound('Course');
    return row;
  }

  async function detail(db: TenantClient, row: CourseRow): Promise<CourseDetail> {
    const lessons = await db.lesson.findMany({
      where: { courseId: row.id },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      include: lessonInclude,
    });
    return { ...toCourse(row), lessons: lessons.map(toLesson) };
  }

  // ------------------------------------------------------------------ courses (staff)
  router.get('/courses', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const [rows, total] = await Promise.all([
      db.course.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: courseInclude,
      }),
      db.course.count(),
    ]);
    res.json({ data: rows.map(toCourse), meta: { page, pageSize, total } });
  });

  router.post('/courses', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = courseInputSchema.parse(req.body);
    const db = scope(auth);
    await checkReferences(db, input.subjectId, input.classIds);

    const academyId = auth.membership.academyId;
    const created = await db.course.create({
      data: {
        academyId,
        title: input.title,
        description: input.description ?? '',
        subjectId: input.subjectId ?? null,
      },
    });
    if (input.classIds?.length) {
      await db.courseClass.createMany({
        data: [...new Set(input.classIds)].map((classGroupId) => ({ academyId, courseId: created.id, classGroupId })),
      });
    }
    await audit(req, auth, 'course.created', 'Course', created.id);
    res.status(201).json({ data: toCourse(await loadCourse(db, created.id)) });
  });

  router.get('/courses/:id', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { id } = idParam.parse(req.params);
    res.json({ data: await detail(db, await loadCourse(db, id)) });
  });

  router.patch('/courses/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = courseUpdateSchema.parse(req.body);
    const db = scope(auth);
    const existing = await loadCourse(db, id);
    await checkReferences(db, input.subjectId, input.classIds);

    await db.course.updateMany({
      where: { id },
      data: {
        title: input.title,
        description: input.description,
        status: input.status,
        ...(input.subjectId !== undefined ? { subjectId: input.subjectId } : {}),
      },
    });
    if (input.classIds) {
      const academyId = auth.membership.academyId;
      await db.courseClass.deleteMany({ where: { courseId: id } });
      if (input.classIds.length > 0) {
        await db.courseClass.createMany({
          data: [...new Set(input.classIds)].map((classGroupId) => ({ academyId, courseId: id, classGroupId })),
        });
      }
    }
    const action =
      input.status && input.status !== existing.status
        ? input.status === 'PUBLISHED'
          ? 'course.published'
          : 'course.unpublished'
        : 'course.updated';
    await audit(req, auth, action, 'Course', id);
    res.json({ data: toCourse(await loadCourse(db, id)) });
  });

  router.delete('/courses/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    await loadCourse(db, id);
    if ((await db.lesson.count({ where: { courseId: id } })) > 0) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'Remove the lessons before deleting the course');
    }
    await db.course.deleteMany({ where: { id } });
    await audit(req, auth, 'course.deleted', 'Course', id);
    res.status(204).end();
  });

  // ------------------------------------------------------------------ lessons (staff)
  async function loadLesson(db: TenantClient, id: string) {
    const row = await db.lesson.findFirst({ where: { id }, include: lessonInclude });
    if (!row) throw notFound('Lesson');
    return row;
  }

  router.post('/courses/:id/lessons', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = lessonInputSchema.parse(req.body);
    const db = scope(auth);
    await loadCourse(db, id);

    const last = await db.lesson.aggregate({ where: { courseId: id }, _max: { position: true } });
    const created = await db.lesson.create({
      data: {
        academyId: auth.membership.academyId,
        courseId: id,
        title: input.title,
        content: input.content ?? '',
        position: (last._max.position ?? 0) + 1,
      },
    });
    await audit(req, auth, 'lesson.created', 'Lesson', created.id);
    res.status(201).json({ data: toLesson(await loadLesson(db, created.id)) });
  });

  router.patch('/lessons/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = lessonUpdateSchema.parse(req.body);
    const db = scope(auth);
    const lesson = await loadLesson(db, id);

    await db.lesson.updateMany({ where: { id }, data: { title: input.title, content: input.content } });

    if (input.position !== undefined && input.position !== lesson.position) {
      const siblings = await db.lesson.findMany({
        where: { courseId: lesson.courseId },
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        select: { id: true },
      });
      const order = siblings.map((row) => row.id).filter((other) => other !== id);
      order.splice(Math.min(input.position, order.length + 1) - 1, 0, id);
      await db.$transaction(
        order.map((lessonId, index) =>
          db.lesson.updateMany({ where: { id: lessonId }, data: { position: index + 1 } }),
        ),
      );
    }
    await audit(req, auth, 'lesson.updated', 'Lesson', id);
    res.json({ data: toLesson(await loadLesson(db, id)) });
  });

  router.delete('/lessons/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const lesson = await loadLesson(db, id);
    if (lesson.files.length > 0) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'Remove the files before deleting the lesson');
    }
    await db.lesson.deleteMany({ where: { id } });
    await audit(req, auth, 'lesson.deleted', 'Lesson', id);
    res.status(204).end();
  });

  // ------------------------------------------------------------------ files
  /**
   * Upload: the request body is the file itself. Content-Type must be an allowed type and
   * the display name travels URI-encoded in X-File-Name. The body is streamed to disk and
   * cut off at the size limit; nothing is buffered in memory.
   */
  router.post('/lessons/:id/files', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    await loadLesson(db, id);

    const mimeType = (req.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
    const extension = UPLOAD_TYPES[mimeType];
    if (!extension) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'This type of file cannot be uploaded');
    }
    const tooLarge = () =>
      new AppError(413, ERROR_CODES.VALIDATION, `Files can be at most ${env.MAX_UPLOAD_MB} MB`);
    // Far past the limit: refuse without reading the body at all.
    if (Number(req.headers['content-length'] ?? 0) > maxBytes + DRAIN_BYTES) throw tooLarge();

    const academyId = auth.membership.academyId;
    let saved: { storedName: string; sizeBytes: number };
    try {
      saved = await storage.save(academyId, extension, req, maxBytes);
    } catch (error) {
      if (error instanceof FileTooLargeError) throw tooLarge();
      throw error;
    }
    if (saved.sizeBytes === 0) {
      await storage.remove(academyId, saved.storedName);
      throw new AppError(400, ERROR_CODES.VALIDATION, 'The file is empty');
    }

    try {
      const created = await db.mediaFile.create({
        data: {
          academyId,
          lessonId: id,
          originalName: displayFileName(req.headers[FILE_NAME_HEADER], extension),
          storedName: saved.storedName,
          mimeType,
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

  // ------------------------------------------------------------------ student view
  router.get('/student/courses', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    res.json({ data: await coursesFor(scope(auth), auth.membership.id) });
  });

  router.get('/student/courses/:id', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    res.json({ data: await detail(db, await loadCourse(db, id, visibleTo(auth.membership.id))) });
  });

  return router;
}

import { Prisma, type PrismaClient } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import {
  ERROR_CODES,
  FILE_NAME_HEADER,
  MAX_HOMEWORK_IMAGES,
  UPLOAD_TYPES,
  assignmentInputSchema,
  assignmentUpdateSchema,
  attendanceQuerySchema,
  calendarQuerySchema,
  eventInputSchema,
  gradeSubmissionRequestSchema,
  paginationQuerySchema,
  saveAttendanceRequestSchema,
  submitAssignmentRequestSchema,
  type Assignment,
  type AttendanceOverview,
  type AttendanceRegister,
  type CalendarEvent,
  type CalendarItem,
  type MembershipRole,
  type MyAssignment,
  type Submission,
} from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import {
  DRAIN_BYTES,
  FileTooLargeError,
  displayFileName,
  sendStoredFile,
  type Storage,
} from '../../lib/storage.js';
import { forAcademy, type TenantClient } from '../../lib/tenant.js';
import { requireRole, type AuthContext, type AuthMembership } from '../../middleware/auth.js';

const STAFF: MembershipRole[] = ['ACADEMY_ADMIN', 'TEACHER'];
const idParam = z.object({ id: z.uuid() });
const DAY_MS = 86_400_000;

const notFound = (what: string) => new AppError(404, ERROR_CODES.NOT_FOUND, `${what} not found`);
const invalid = (message: string) => new AppError(400, ERROR_CODES.VALIDATION, message);
const conflict = (message: string) => new AppError(409, ERROR_CODES.CONFLICT, message);

const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
const fromDate = (value: Date) => value.toISOString().slice(0, 10);
const iso = (value: Date | null) => (value ? value.toISOString() : null);

type MemberRow = { id: string; user: { fullName: string; email: string } };
const toPerson = (member: MemberRow) => ({
  membershipId: member.id,
  fullName: member.user.fullName,
  email: member.user.email,
});

/** Classes a student belongs to. */
async function classIdsOf(db: TenantClient, studentMembershipId: string): Promise<string[]> {
  const rows = await db.classStudent.findMany({ where: { studentMembershipId }, select: { classGroupId: true } });
  return rows.map((row) => row.classGroupId);
}

// ---------------------------------------------------------------------------------------------
// Readers for one student. The student's own endpoints use them here; the guardian endpoints
// use them for a linked child, after checking the link.
// ---------------------------------------------------------------------------------------------

export async function attendanceOverviewFor(db: TenantClient, studentMembershipId: string): Promise<AttendanceOverview> {
  const rows = await db.attendanceRecord.findMany({
    where: { studentMembershipId },
    orderBy: { session: { date: 'desc' } },
    take: 400,
    include: { session: { include: { classGroup: true } } },
  });
  const count = (status: string) => rows.filter((row) => row.status === status).length;
  return {
    summary: {
      present: count('PRESENT'),
      absent: count('ABSENT'),
      late: count('LATE'),
      excused: count('EXCUSED'),
      total: rows.length,
    },
    records: rows.map((row) => ({
      date: fromDate(row.session.date),
      className: row.session.classGroup.name,
      status: row.status,
      note: row.note,
    })),
  };
}

type SubmissionRow = Prisma.SubmissionGetPayload<object> & { images?: { id: string; originalName: string }[] };
const toImages = (images: { id: string; originalName: string }[] | undefined) =>
  (images ?? []).map((image) => ({ id: image.id, name: image.originalName }));
const imageOrder = { orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }] };

/** Image types a homework picture may have. */
const IMAGE_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

const toSubmissionBody = (row: SubmissionRow, dueAt: Date) => ({
  id: row.id,
  text: row.text,
  images: toImages(row.images),
  file:
    row.fileStoredName && row.fileOriginalName && row.fileMimeType && row.fileSizeBytes !== null
      ? { name: row.fileOriginalName, mimeType: row.fileMimeType, sizeBytes: row.fileSizeBytes }
      : null,
  submittedAt: row.submittedAt.toISOString(),
  late: row.submittedAt > dueAt,
  points: row.points,
  feedback: row.feedback,
  gradedAt: iso(row.gradedAt),
});

/** Published assignments given to a class the student is in. */
const assignmentVisibleTo = (studentMembershipId: string): Prisma.AssignmentWhereInput => ({
  status: 'PUBLISHED',
  classes: { some: { classGroup: { students: { some: { studentMembershipId } } } } },
});

export async function assignmentsFor(db: TenantClient, studentMembershipId: string): Promise<MyAssignment[]> {
  const rows = await db.assignment.findMany({
    where: assignmentVisibleTo(studentMembershipId),
    orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
    include: { images: imageOrder, submissions: { where: { studentMembershipId }, include: { images: imageOrder } } },
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    instructions: row.instructions,
    dueAt: row.dueAt.toISOString(),
    maxPoints: row.maxPoints,
    images: toImages(row.images),
    submission: row.submissions[0] ? toSubmissionBody(row.submissions[0], row.dueAt) : null,
  }));
}

/**
 * Everything dated between two instants. With a student, only what concerns that student:
 * academy-wide events, events of the student's classes, and published work for those classes.
 */
export async function calendarFor(
  db: TenantClient,
  range: { from: Date; to: Date },
  studentMembershipId?: string,
): Promise<CalendarItem[]> {
  const within = { gte: range.from, lt: range.to };
  const classIds = studentMembershipId ? await classIdsOf(db, studentMembershipId) : null;
  const forClasses = classIds ? { classes: { some: { classGroupId: { in: classIds } } } } : {};
  const publishedOnly = classIds ? { status: 'PUBLISHED' as const } : {};

  const [events, assignments, assessments] = await Promise.all([
    db.calendarEvent.findMany({
      where: {
        startsAt: within,
        ...(classIds ? { OR: [{ classGroupId: null }, { classGroupId: { in: classIds } }] } : {}),
      },
      include: { classGroup: true },
    }),
    db.assignment.findMany({ where: { dueAt: within, ...publishedOnly, ...forClasses } }),
    db.assessment.findMany({ where: { opensAt: within, ...publishedOnly, ...forClasses } }),
  ]);

  const items: CalendarItem[] = [
    ...events.map((event) => ({
      id: event.id,
      kind: 'EVENT' as const,
      title: event.title,
      startsAt: event.startsAt.toISOString(),
      endsAt: iso(event.endsAt),
      detail: [event.classGroup?.name ?? 'Whole academy', event.description].filter(Boolean).join(' · '),
    })),
    ...assignments.map((assignment) => ({
      id: assignment.id,
      kind: 'ASSIGNMENT' as const,
      title: assignment.title,
      startsAt: assignment.dueAt.toISOString(),
      endsAt: null,
      detail: '',
    })),
    ...assessments.map((assessment) => ({
      id: assessment.id,
      kind: 'ASSESSMENT' as const,
      title: assessment.title,
      startsAt: (assessment.opensAt ?? assessment.createdAt).toISOString(),
      endsAt: iso(assessment.closesAt),
      detail: `${assessment.durationMinutes} minutes`,
    })),
  ];
  return items.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** The requested window, or by default from a week ago to two months ahead. At most a year. */
export function calendarRange(query: unknown): { from: Date; to: Date } {
  const { from, to } = calendarQuerySchema.parse(query);
  const start = from ? toDate(from) : new Date(Date.now() - 7 * DAY_MS);
  const end = to ? new Date(toDate(to).getTime() + DAY_MS) : new Date(start.getTime() + 67 * DAY_MS);
  if (end <= start) throw invalid('The end of the period must be after its start');
  if (end.getTime() - start.getTime() > 366 * DAY_MS) throw invalid('Ask for at most one year at a time');
  return { from: start, to: end };
}

interface Deps {
  prisma: PrismaClient;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

export function schoolLifeRouter({ prisma, storage, env }: Deps): Router {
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

  async function requireClass(db: TenantClient, id: string) {
    const row = await db.classGroup.findFirst({ where: { id } });
    if (!row) throw notFound('Class');
    return row;
  }

  async function checkClasses(db: TenantClient, classIds: string[]): Promise<string[]> {
    const ids = [...new Set(classIds)];
    if (ids.length > 0 && (await db.classGroup.count({ where: { id: { in: ids } } })) !== ids.length) {
      throw notFound('Class');
    }
    return ids;
  }

  // ------------------------------------------------------------------ attendance
  router.get('/classes/:id/attendance', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { id } = idParam.parse(req.params);
    const { date } = attendanceQuerySchema.parse(req.query);
    await requireClass(db, id);

    const [students, session] = await Promise.all([
      db.classStudent.findMany({
        where: { classGroupId: id },
        include: { student: { include: { user: true } } },
      }),
      db.attendanceSession.findFirst({ where: { classGroupId: id, date: toDate(date) }, include: { records: true } }),
    ]);
    const marks = new Map(session?.records.map((record) => [record.studentMembershipId, record]));
    const data: AttendanceRegister = {
      date,
      taken: session !== null,
      records: students
        .map((row) => ({
          student: toPerson(row.student),
          status: marks.get(row.studentMembershipId)?.status ?? null,
          note: marks.get(row.studentMembershipId)?.note ?? '',
        }))
        .sort((a, b) => a.student.fullName.localeCompare(b.student.fullName)),
    };
    res.json({ data });
  });

  /** Saves the register of one class for one day. Saving again corrects it. */
  router.put('/classes/:id/attendance', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = saveAttendanceRequestSchema.parse(req.body);
    const db = scope(auth);
    await requireClass(db, id);

    const date = toDate(input.date);
    if (date.getTime() > Date.now() + DAY_MS) throw invalid('Attendance cannot be recorded for a future day');

    const inClass = new Set(await db.classStudent
      .findMany({ where: { classGroupId: id }, select: { studentMembershipId: true } })
      .then((rows) => rows.map((row) => row.studentMembershipId)));
    if (input.records.some((record) => !inClass.has(record.membershipId))) {
      throw invalid('A listed student is not in this class');
    }

    const academyId = auth.membership.academyId;
    const existing = await db.attendanceSession.findFirst({ where: { classGroupId: id, date } });
    const session =
      existing ??
      (await db.attendanceSession.create({ data: { academyId, classGroupId: id, date, takenBy: auth.user.id } }));
    if (existing) {
      await db.attendanceSession.updateMany({ where: { id: existing.id }, data: { takenBy: auth.user.id } });
    }
    for (const record of input.records) {
      await db.attendanceRecord.upsert({
        where: { sessionId_studentMembershipId: { sessionId: session.id, studentMembershipId: record.membershipId } },
        create: {
          academyId,
          sessionId: session.id,
          studentMembershipId: record.membershipId,
          status: record.status,
          note: record.note ?? '',
        },
        update: { status: record.status, note: record.note ?? '' },
      });
    }
    await audit(req, auth, 'attendance.recorded', 'AttendanceSession', session.id);
    res.status(204).end();
  });

  router.get('/student/attendance', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    res.json({ data: await attendanceOverviewFor(scope(auth), auth.membership.id) });
  });

  // ------------------------------------------------------------------ assignments (staff)
  const assignmentInclude = {
    classes: { include: { classGroup: true } },
    images: imageOrder,
    _count: { select: { submissions: true } },
  } satisfies Prisma.AssignmentInclude;
  type AssignmentRow = Prisma.AssignmentGetPayload<{ include: typeof assignmentInclude }>;

  const toAssignment = (row: AssignmentRow, toGradeCount: number): Assignment => ({
    id: row.id,
    title: row.title,
    instructions: row.instructions,
    dueAt: row.dueAt.toISOString(),
    maxPoints: row.maxPoints,
    status: row.status,
    classes: row.classes.map((link) => ({ id: link.classGroup.id, name: link.classGroup.name })),
    submissionCount: row._count.submissions,
    toGradeCount,
    images: toImages(row.images),
  });

  async function ungraded(db: TenantClient, ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const groups = await db.submission.groupBy({
      by: ['assignmentId'],
      where: { assignmentId: { in: ids }, gradedAt: null },
      _count: { _all: true },
    });
    return new Map(groups.map((group) => [group.assignmentId, group._count._all]));
  }

  async function loadAssignment(db: TenantClient, id: string, where: Prisma.AssignmentWhereInput = {}) {
    const row = await db.assignment.findFirst({ where: { ...where, id }, include: assignmentInclude });
    if (!row) throw notFound('Assignment');
    return row;
  }
  const present = async (db: TenantClient, row: AssignmentRow) =>
    toAssignment(row, (await ungraded(db, [row.id])).get(row.id) ?? 0);

  async function setAssignmentClasses(db: TenantClient, academyId: string, assignmentId: string, classIds: string[]) {
    const ids = await checkClasses(db, classIds);
    await db.assignmentClass.deleteMany({ where: { assignmentId } });
    if (ids.length > 0) {
      await db.assignmentClass.createMany({
        data: ids.map((classGroupId) => ({ academyId, assignmentId, classGroupId })),
      });
    }
  }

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

  const submissionInclude = {
    assignment: true,
    student: { include: { user: true } },
    images: imageOrder,
  } satisfies Prisma.SubmissionInclude;
  type FullSubmission = Prisma.SubmissionGetPayload<{ include: typeof submissionInclude }>;
  const toSubmission = (row: FullSubmission): Submission => ({
    ...toSubmissionBody(row, row.assignment.dueAt),
    student: toPerson(row.student),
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

  /** The attached file: staff of the academy, or the student who handed it in. */
  router.get('/submissions/:id/file', async (req, res) => {
    const auth = requireRole(req, ...STAFF, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const row = await scope(auth).submission.findFirst({
      where: { id, ...(auth.membership.role === 'STUDENT' ? { studentMembershipId: auth.membership.id } : {}) },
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

  // ------------------------------------------------------------------ assignments (student)
  router.get('/student/assignments', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    res.json({ data: await assignmentsFor(scope(auth), auth.membership.id) });
  });

  /** The student's own submission for a visible assignment, created on first use. */
  async function ownSubmission(db: TenantClient, auth: Scoped, assignmentId: string) {
    const me = auth.membership.id;
    const assignment = await loadAssignment(db, assignmentId, assignmentVisibleTo(me));
    const key = { assignmentId, studentMembershipId: me };
    const existing = await db.submission.findFirst({ where: key });
    if (existing?.gradedAt) throw conflict('This work has already been marked and cannot be changed');
    return { assignment, existing, key };
  }

  async function myAssignment(db: TenantClient, auth: Scoped, assignmentId: string): Promise<MyAssignment> {
    const all = await assignmentsFor(db, auth.membership.id);
    const found = all.find((item) => item.id === assignmentId);
    if (!found) throw notFound('Assignment');
    return found;
  }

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

    const mimeType = (req.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
    const extension = UPLOAD_TYPES[mimeType];
    if (!extension) throw invalid('This type of file cannot be uploaded');
    const tooLarge = () => new AppError(413, ERROR_CODES.VALIDATION, `Files can be at most ${env.MAX_UPLOAD_MB} MB`);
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
      throw invalid('The file is empty');
    }

    const file = {
      fileStoredName: saved.storedName,
      fileOriginalName: displayFileName(req.headers[FILE_NAME_HEADER], extension),
      fileMimeType: mimeType,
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

  // ------------------------------------------------------------------ homework images
  /** Saves one uploaded image (the request body) and returns what describes it. Images only. */
  async function saveImage(req: Request, academyId: string) {
    const mimeType = (req.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
    const extension = IMAGE_TYPES[mimeType];
    if (!extension) throw invalid('Only images can be added here: a photo or a picture (JPG, PNG, WebP or GIF)');
    const tooLarge = () => new AppError(413, ERROR_CODES.VALIDATION, `Images can be at most ${env.MAX_UPLOAD_MB} MB`);
    if (Number(req.headers['content-length'] ?? 0) > maxBytes + DRAIN_BYTES) throw tooLarge();
    let saved: { storedName: string; sizeBytes: number };
    try {
      saved = await storage.save(academyId, extension, req, maxBytes);
    } catch (error) {
      if (error instanceof FileTooLargeError) throw tooLarge();
      throw error;
    }
    if (saved.sizeBytes === 0) {
      await storage.remove(academyId, saved.storedName);
      throw invalid('The image is empty');
    }
    return {
      storedName: saved.storedName,
      sizeBytes: saved.sizeBytes,
      mimeType,
      originalName: displayFileName(req.headers[FILE_NAME_HEADER], extension),
    };
  }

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
    const image = await saveImage(req, academyId);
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
    const image = await saveImage(req, academyId);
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
      where: { id, ...(student ? { assignment: assignmentVisibleTo(student) } : {}) },
    });
    const image =
      onAssignment ??
      (await db.submissionImage.findFirst({
        where: { id, ...(student ? { submission: { studentMembershipId: student } } : {}) },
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

  // ------------------------------------------------------------------ calendar
  const toEvent = (row: Prisma.CalendarEventGetPayload<{ include: { classGroup: true } }>): CalendarEvent => ({
    id: row.id,
    title: row.title,
    description: row.description,
    startsAt: row.startsAt.toISOString(),
    endsAt: iso(row.endsAt),
    class: row.classGroup ? { id: row.classGroup.id, name: row.classGroup.name } : null,
  });

  function eventPeriod(startsAt: string, endsAt: string | null | undefined) {
    const start = new Date(startsAt);
    const end = endsAt ? new Date(endsAt) : null;
    if (end && end < start) throw invalid('The end cannot be before the start');
    return { startsAt: start, endsAt: end };
  }

  router.get('/events', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const [rows, total] = await Promise.all([
      db.calendarEvent.findMany({
        orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { classGroup: true },
      }),
      db.calendarEvent.count(),
    ]);
    res.json({ data: rows.map(toEvent), meta: { page, pageSize, total } });
  });

  router.post('/events', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = eventInputSchema.parse(req.body);
    const db = scope(auth);
    if (input.classId) await requireClass(db, input.classId);
    const created = await db.calendarEvent.create({
      data: {
        academyId: auth.membership.academyId,
        title: input.title,
        description: input.description ?? '',
        classGroupId: input.classId ?? null,
        ...eventPeriod(input.startsAt, input.endsAt),
      },
      include: { classGroup: true },
    });
    await audit(req, auth, 'event.created', 'CalendarEvent', created.id);
    res.status(201).json({ data: toEvent(created) });
  });

  router.patch('/events/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = eventInputSchema.parse(req.body);
    const db = scope(auth);
    if (!(await db.calendarEvent.findFirst({ where: { id } }))) throw notFound('Event');
    if (input.classId) await requireClass(db, input.classId);
    await db.calendarEvent.updateMany({
      where: { id },
      data: {
        title: input.title,
        description: input.description ?? '',
        classGroupId: input.classId ?? null,
        ...eventPeriod(input.startsAt, input.endsAt),
      },
    });
    await audit(req, auth, 'event.updated', 'CalendarEvent', id);
    const after = await db.calendarEvent.findFirst({ where: { id }, include: { classGroup: true } });
    if (!after) throw notFound('Event');
    res.json({ data: toEvent(after) });
  });

  router.delete('/events/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    if (!(await db.calendarEvent.findFirst({ where: { id } }))) throw notFound('Event');
    await db.calendarEvent.deleteMany({ where: { id } });
    await audit(req, auth, 'event.deleted', 'CalendarEvent', id);
    res.status(204).end();
  });

  /** Staff see everything dated in the academy; a student sees what concerns their classes. */
  router.get('/calendar', async (req, res) => {
    const auth = requireRole(req, ...STAFF, 'STUDENT');
    const range = calendarRange(req.query);
    const student = auth.membership.role === 'STUDENT' ? auth.membership.id : undefined;
    res.json({ data: await calendarFor(scope(auth), range, student) });
  });

  return router;
}

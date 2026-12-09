// Courses and lessons: loading, visibility to students, reference checks and API shapes.
import type { Prisma } from '@prisma/client';
import type { Course, CourseDetail, Lesson, MediaFileInfo } from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { notFound } from '../shared/errors.js';

export const courseInclude = {
  subject: true,
  classes: { include: { classGroup: true }, orderBy: { createdAt: 'asc' } },
  _count: { select: { lessons: true } },
} satisfies Prisma.CourseInclude;
type CourseRow = Prisma.CourseGetPayload<{ include: typeof courseInclude }>;

const lessonInclude = { files: { orderBy: { createdAt: 'asc' } } } satisfies Prisma.LessonInclude;
type LessonRow = Prisma.LessonGetPayload<{ include: typeof lessonInclude }>;

export const toFile = (row: { id: string; originalName: string; mimeType: string; sizeBytes: number }): MediaFileInfo => ({
  id: row.id,
  name: row.originalName,
  mimeType: row.mimeType,
  sizeBytes: row.sizeBytes,
});

export const toLesson = (row: LessonRow): Lesson => ({
  id: row.id,
  title: row.title,
  content: row.content,
  position: row.position,
  files: row.files.map(toFile),
});

export const toCourse = (row: CourseRow): Course => ({
  id: row.id,
  title: row.title,
  description: row.description,
  status: row.status,
  subject: row.subject ? { id: row.subject.id, name: row.subject.name } : null,
  classes: row.classes.map((link) => ({ id: link.classGroup.id, name: link.classGroup.name })),
  lessonCount: row._count.lessons,
});

/** The courses one student may see: published, and assigned to a class the student is in. */
export const visibleTo = (studentMembershipId: string): Prisma.CourseWhereInput => ({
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

/** Subject and classes named in the request must belong to the caller's academy. */
export async function checkReferences(db: TenantClient, subjectId?: string | null, classIds?: string[]) {
  if (subjectId) {
    if (!(await db.subject.findFirst({ where: { id: subjectId } }))) throw notFound('Subject');
  }
  if (classIds && classIds.length > 0) {
    const found = await db.classGroup.count({ where: { id: { in: classIds } } });
    if (found !== new Set(classIds).size) throw notFound('Class');
  }
}

export async function loadCourse(db: TenantClient, id: string, where: Prisma.CourseWhereInput = {}) {
  const row = await db.course.findFirst({ where: { ...where, id }, include: courseInclude });
  if (!row) throw notFound('Course');
  return row;
}

/** A course with its lessons in order, each with its files. */
export async function detail(db: TenantClient, row: CourseRow): Promise<CourseDetail> {
  const lessons = await db.lesson.findMany({
    where: { courseId: row.id },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    include: lessonInclude,
  });
  return { ...toCourse(row), lessons: lessons.map(toLesson) };
}

export async function loadLesson(db: TenantClient, id: string) {
  const row = await db.lesson.findFirst({ where: { id }, include: lessonInclude });
  if (!row) throw notFound('Lesson');
  return row;
}

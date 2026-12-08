import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BookOpen, Download, FileText, Layers, PlayCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, apiGet, fileUrl } from '../api/client';
import {
  courseDetailResponseSchema,
  myCourseListResponseSchema,
  type Lesson,
  type MediaFileInfo,
} from '../contracts';

/*
 * Course pages laid out after the supplied UI reference: the lesson being studied on the
 * left, the list of lessons in a rail on the right. Everything shown comes from the API,
 * which returns only published courses of the student's own classes.
 */

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

// ---------------------------------------------------------------- My courses

const covers = [
  'linear-gradient(135deg, #3145c4, #4f6af0)',
  'linear-gradient(135deg, #0f766e, #14b8a6)',
  'linear-gradient(135deg, #6d28d9, #a78bfa)',
  'linear-gradient(135deg, #b45309, #f59e0b)',
  'linear-gradient(135deg, #be185d, #f472b6)',
];
/** A cover colour that stays the same for a course from one visit to the next. */
function coverFor(courseId: string): string {
  let sum = 0;
  for (const character of courseId) sum += character.charCodeAt(0);
  return covers[sum % covers.length] ?? covers[0]!;
}

export function CoursesPage() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-courses'],
    queryFn: ({ signal }) => apiGet('/student/courses', myCourseListResponseSchema, { signal }),
    retry: false,
  });
  const courses = data?.data ?? [];

  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        Your courses could not be loaded. Try again shortly.
      </p>
    );
  }
  if (courses.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <BookOpen size={22} aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-ink">No courses yet</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted">
          Courses appear here when your teachers publish them for your class.
        </p>
      </div>
    );
  }

  return (
    <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((course) => (
        <li key={course.id}>
          <Link
            to={`/courses/${course.id}`}
            className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white"
          >
            <span
              aria-hidden="true"
              className="flex h-28 items-center justify-center text-white"
              style={{ backgroundImage: coverFor(course.id) }}
            >
              <BookOpen size={40} strokeWidth={1.5} />
            </span>
            <span className="flex flex-1 flex-col p-5">
            <h2 className="text-base font-semibold text-ink">{course.title}</h2>
            <p className="mt-0.5 text-xs font-medium text-primary-strong">{course.subject?.name ?? 'General'}</p>
            {course.description && <p className="mt-2 line-clamp-3 text-sm text-muted">{course.description}</p>}
            <p className="mt-auto flex items-center gap-1.5 pt-4 text-xs text-muted">
              <Layers size={14} aria-hidden="true" />
              {course.lessonCount} lesson{course.lessonCount === 1 ? '' : 's'}
            </p>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- One course

/** Shows a file in place when the browser can, otherwise offers it as a download. */
function FileView({ file }: { file: MediaFileInfo }) {
  const url = fileUrl(file.id);
  if (file.mimeType.startsWith('video/')) {
    return (
      <video controls preload="metadata" src={url} className="aspect-video w-full rounded-xl bg-ink">
        <a href={url}>{file.name}</a>
      </video>
    );
  }
  if (file.mimeType.startsWith('audio/')) {
    return (
      <div className="rounded-xl bg-canvas p-4">
        <p className="mb-2 text-sm font-medium text-ink">{file.name}</p>
        <audio controls preload="metadata" src={url} className="w-full" />
      </div>
    );
  }
  if (file.mimeType.startsWith('image/')) {
    return <img src={url} alt={file.name} loading="lazy" className="max-h-[70vh] w-full rounded-xl object-contain" />;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-sm hover:bg-primary-soft"
    >
      <span className="flex min-w-0 items-center gap-2.5 font-medium text-ink">
        <FileText size={18} aria-hidden="true" className="shrink-0 text-primary" />
        <span className="truncate">{file.name}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
        {formatSize(file.sizeBytes)}
        <Download size={16} aria-hidden="true" />
      </span>
    </a>
  );
}

function LessonView({ lesson }: { lesson: Lesson }) {
  return (
    <article className="rounded-2xl border border-line bg-white p-5 lg:p-6">
      <p className="text-xs font-medium uppercase tracking-wide text-primary-strong">Lesson {lesson.position}</p>
      <h2 className="mt-1 text-xl font-semibold text-ink">{lesson.title}</h2>
      {lesson.files.length > 0 && (
        <div className="mt-4 space-y-3">
          {lesson.files.map((file) => (
            <FileView key={file.id} file={file} />
          ))}
        </div>
      )}
      {lesson.content ? (
        <p className="mt-4 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-ink">{lesson.content}</p>
      ) : (
        lesson.files.length === 0 && <p className="mt-4 text-sm text-muted">This lesson has no content yet.</p>
      )}
    </article>
  );
}

export function CoursePage() {
  const { id = '' } = useParams();
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, isPending, error } = useQuery({
    queryKey: ['my-course', id],
    queryFn: ({ signal }) => apiGet(`/student/courses/${id}`, courseDetailResponseSchema, { signal }),
    retry: false,
  });

  const back = (
    <Link to="/courses" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline">
      <ArrowLeft size={16} aria-hidden="true" /> My courses
    </Link>
  );

  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (error || !data) {
    return (
      <div className="space-y-4">
        {back}
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error instanceof ApiError && error.status === 404
            ? 'This course is not available to you.'
            : 'The course could not be loaded. Try again shortly.'}
        </p>
      </div>
    );
  }

  const course = data.data;
  const current = course.lessons.find((lesson) => lesson.id === openId) ?? course.lessons[0];

  return (
    <div className="space-y-5">
      {back}
      <header>
        <h2 className="text-2xl font-semibold text-ink">{course.title}</h2>
        <p className="mt-1 text-sm text-muted">
          {course.subject?.name ?? 'General'} · {course.lessons.length} lesson{course.lessons.length === 1 ? '' : 's'}
        </p>
        {course.description && <p className="mt-2 max-w-3xl text-sm text-ink">{course.description}</p>}
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        {current ? (
          <LessonView lesson={current} />
        ) : (
          <p className="rounded-2xl border border-dashed border-line bg-white px-5 py-12 text-center text-sm text-muted">
            Lessons will appear here when your teacher adds them.
          </p>
        )}

        <nav aria-label="Lessons" className="rounded-2xl border border-line bg-white p-4">
          <h2 className="px-1 text-sm font-semibold text-ink">Course content</h2>
          <ol className="mt-3 space-y-1.5">
            {course.lessons.map((lesson) => {
              const active = lesson.id === current?.id;
              return (
                <li key={lesson.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(lesson.id)}
                    aria-current={active ? 'true' : undefined}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${
                      active ? 'bg-primary text-white' : 'text-ink hover:bg-primary-soft'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        active ? 'bg-white/20' : 'bg-primary-soft text-primary-strong'
                      }`}
                    >
                      {active ? <PlayCircle size={16} aria-hidden="true" /> : lesson.position}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{lesson.title}</span>
                    {lesson.files.length > 0 && (
                      <span className={`shrink-0 text-xs ${active ? '' : 'text-muted'}`}>
                        {lesson.files.length} file{lesson.files.length === 1 ? '' : 's'}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
    </div>
  );
}

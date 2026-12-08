import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowLeft, ArrowUp, FileText, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { z } from 'zod';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiGet, apiSend, apiUpload, fileUrl } from '../api/client';
import { listAll } from '../api/resources';
import { Modal, ModalActions } from '../components/Modal';
import { ResourceSection, smallButton } from '../components/ResourceSection';
import { SetupSteps } from '../components/SetupSteps';
import { showToast } from '../components/Toaster';
import {
  UPLOAD_TYPES,
  classSchema,
  courseDetailResponseSchema,
  courseSchema,
  mediaFileResponseSchema,
  subjectSchema,
  type CourseDetail,
  type Lesson,
  type MediaFileInfo,
} from '../contracts';

const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

function StatusBadge({ status }: { status: 'DRAFT' | 'PUBLISHED' }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        status === 'PUBLISHED' ? 'bg-success-soft text-success' : 'bg-canvas text-muted'
      }`}
    >
      {status === 'PUBLISHED' ? 'Published' : 'Draft'}
    </span>
  );
}

// ---------------------------------------------------------------- Course list

export function CoursesPage() {
  const navigate = useNavigate();
  const { data: subjects } = useQuery({
    queryKey: ['subjects'],
    queryFn: ({ signal }) => listAll('/subjects', subjectSchema, signal),
    retry: false,
  });
  const subjectOptions = [
    { value: '', label: 'No subject' },
    ...(subjects?.rows ?? []).map((subject) => ({ value: subject.id, label: subject.name })),
  ];

  return (
    <ResourceSection
      title="Courses"
      description="Build a course, add its lessons and files, assign it to classes, then publish it."
      path="/courses"
      schema={courseSchema}
      queryKey={['courses']}
      addLabel="Add course"
      createLabel="Create and add lessons"
      onCreated={(id) => navigate(`/courses/${id}`)}
      emptyMessage="No courses yet. Add one to start building lessons."
      fields={[
        { name: 'title', label: 'Title' },
        { name: 'subjectId', label: 'Subject', type: 'select', options: subjectOptions, optional: true },
        { name: 'description', label: 'Short description', optional: true },
      ]}
      toForm={(course) => ({
        title: course.title,
        subjectId: course.subject?.id ?? '',
        description: course.description,
      })}
      toBody={(values) => ({
        title: values.title,
        description: values.description ?? '',
        subjectId: values.subjectId ?? null,
      })}
      columns={[
        {
          header: 'Course',
          cell: (course) => (
            <Link to={`/courses/${course.id}`} className="font-medium text-primary-strong hover:underline">
              {course.title}
            </Link>
          ),
        },
        { header: 'Subject', cell: (course) => course.subject?.name ?? '—' },
        { header: 'Classes', cell: (course) => course.classes.map((group) => group.name).join(', ') || '—' },
        { header: 'Lessons', cell: (course) => course.lessonCount },
        { header: 'Status', cell: (course) => <StatusBadge status={course.status} /> },
      ]}
      rowActions={(course) => (
        <Link to={`/courses/${course.id}`} className={smallButton}>
          <FileText size={14} aria-hidden="true" /> Lessons
        </Link>
      )}
    />
  );
}

// ---------------------------------------------------------------- Course editor

function useCourseActions(courseId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['course', courseId] }),
      queryClient.invalidateQueries({ queryKey: ['courses'] }),
    ]);
}

function ClassesCard({ course }: { course: CourseDetail }) {
  const refresh = useCourseActions(course.id);
  const { data } = useQuery({
    queryKey: ['classes'],
    queryFn: ({ signal }) => listAll('/classes', classSchema, signal),
    retry: false,
  });
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(course.classes.map((group) => group.id)));
  const save = useMutation({
    mutationFn: () => apiSend('PATCH', `/courses/${course.id}`, { classIds: [...chosen] }),
    onSuccess: () => {
      showToast('Classes saved');
      return refresh();
    },
  });
  const saved = new Set(course.classes.map((group) => group.id));
  const changed = saved.size !== chosen.size || [...chosen].some((id) => !saved.has(id));

  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="course-classes">
      <h2 id="course-classes" className="text-base font-semibold text-ink">
        Classes taking this course
      </h2>
      <p className="mt-1 text-sm text-muted">Students of the ticked classes see the course once it is published.</p>
      {data?.rows.length === 0 && (
        <p className="mt-3 text-sm text-muted">
          No classes exist yet. Create one under <Link to="/classes" className="text-primary-strong underline">Classes</Link>.
        </p>
      )}
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {data?.rows.map((group) => (
          <li key={group.id}>
            <label className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={chosen.has(group.id)}
                onChange={(event) => {
                  const next = new Set(chosen);
                  if (event.target.checked) next.add(group.id);
                  else next.delete(group.id);
                  setChosen(next);
                }}
              />
              <span>
                {group.name} <span className="text-muted">· {group.academicYearName}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {save.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      <button
        type="button"
        disabled={!changed || save.isPending}
        onClick={() => save.mutate()}
        className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-50"
      >
        {save.isPending ? 'Saving…' : 'Save classes'}
      </button>
    </section>
  );
}

/** Adding or editing a lesson, in a window over the course page. */
function LessonForm(props: {
  initial?: Lesson;
  /** Title of the window, for example "Add lesson". */
  title: string;
  submitLabel: string;
  /** Offer a file picker, so a new lesson and its video are saved in one step. */
  withFile?: boolean;
  onSubmit: (values: { title: string; content: string }, file: File | null) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(props.initial?.title ?? '');
  const [content, setContent] = useState(props.initial?.content ?? '');
  const [file, setFile] = useState<File | null>(null);
  const save = useMutation({ mutationFn: () => props.onSubmit({ title, content }, file), onSuccess: props.onCancel });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <Modal title={props.title} description={props.initial?.title} onClose={props.onCancel} busy={save.isPending}>
    <form onSubmit={onSubmit} aria-label={props.title}>
      <label className="block text-sm font-medium text-ink">
        Lesson title
        <input
          required
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="mt-3 block text-sm font-medium text-ink">
        Lesson text <span className="font-normal text-muted">(optional)</span>
        <textarea
          rows={5}
          maxLength={20000}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
        />
      </label>
      {props.withFile && (
        <label className="mt-3 block text-sm font-medium text-ink">
          Video or file <span className="font-normal text-muted">(optional, more can be added afterwards)</span>
          <input
            type="file"
            accept={ACCEPTED_TYPES}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-strong"
          />
          <span className="mt-1 block text-xs font-normal text-muted">{ACCEPTED_HINT}</span>
        </label>
      )}
      {save.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      <ModalActions>
        <button type="button" onClick={props.onCancel} disabled={save.isPending} className={smallButton}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={save.isPending}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-60"
        >
          {save.isPending ? (file ? 'Uploading…' : 'Saving…') : props.submitLabel}
        </button>
      </ModalActions>
    </form>
    </Modal>
  );
}

const ACCEPTED_TYPES = Object.keys(UPLOAD_TYPES).join(',');
const ACCEPTED_HINT = 'Video (MP4 or WebM), PDF, images, audio (MP3), Word, PowerPoint, Excel or text.';

/** The answer to "create a lesson": only its id is needed, to attach the file to it. */
const createdLessonSchema = z.object({ data: z.object({ id: z.string() }) });

/** What the teacher uploaded, shown the way students will get it. */
function FilePreview({ file }: { file: MediaFileInfo }) {
  const url = fileUrl(file.id);
  if (file.mimeType.startsWith('video/')) {
    return (
      <video controls preload="metadata" src={url} className="mt-2 aspect-video w-full max-w-xl rounded-xl bg-ink">
        Your browser cannot play this video.
      </video>
    );
  }
  if (file.mimeType.startsWith('audio/')) return <audio controls preload="metadata" src={url} className="mt-2 w-full max-w-xl" />;
  if (file.mimeType.startsWith('image/')) {
    return <img src={url} alt={file.name} className="mt-2 max-h-64 rounded-xl border border-line" />;
  }
  return null;
}

/** A removal button that asks once more before it acts, so a slip of the pointer loses nothing. */
function ConfirmButton(props: { label: string; ariaLabel: string; disabled?: boolean; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <button
        type="button"
        autoFocus
        disabled={props.disabled}
        onBlur={() => setAsking(false)}
        onClick={() => {
          setAsking(false);
          props.onConfirm();
        }}
        className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-60"
      >
        Confirm {props.label.toLowerCase()}
      </button>
    );
  }
  return (
    <button type="button" disabled={props.disabled} onClick={() => setAsking(true)} aria-label={props.ariaLabel} className={smallButton}>
      <Trash2 size={14} aria-hidden="true" /> {props.label}
    </button>
  );
}

function LessonCard({ course, lesson }: { course: CourseDetail; lesson: Lesson }) {
  const refresh = useCourseActions(course.id);
  const [editing, setEditing] = useState(false);
  const [dragging, setDragging] = useState(false);
  /** The file on its way to the server and how much of it has arrived (0 to 1). */
  const [upload, setUpload] = useState<{ name: string; fraction: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const act = useMutation({
    mutationFn: (job: { run: () => Promise<unknown>; done?: string }) => job.run().then(() => job.done),
    onSuccess: (done) => {
      if (done) showToast(done);
      return refresh();
    },
    onSettled: () => setUpload(null),
  });
  const patch = (body: object) => act.mutate({ run: () => apiSend('PATCH', `/lessons/${lesson.id}`, body) });

  function onFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file || act.isPending) return;
    setUpload({ name: file.name, fraction: 0 });
    act.mutate({
      run: () =>
        apiUpload(`/lessons/${lesson.id}/files`, file, mediaFileResponseSchema, (fraction) =>
          setUpload({ name: file.name, fraction }),
        ),
      done: `"${file.name}" uploaded`,
    });
    if (fileInput.current) fileInput.current.value = '';
  }

  return (
    <li className="rounded-2xl border border-line bg-white p-5">
      {editing && (
        <LessonForm
          initial={lesson}
          title="Edit lesson"
          submitLabel="Save lesson"
          onCancel={() => setEditing(false)}
          onSubmit={(values) => apiSend('PATCH', `/lessons/${lesson.id}`, values).then(refresh)}
        />
      )}
      {(
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-ink">
                <span className="text-muted">{lesson.position}.</span> {lesson.title}
              </h3>
              {lesson.content && (
                <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-muted">{lesson.content}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={lesson.position === 1 || act.isPending}
                onClick={() => patch({ position: lesson.position - 1 })}
                aria-label={`Move ${lesson.title} up`}
                className={smallButton}
              >
                <ArrowUp size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={lesson.position === course.lessons.length || act.isPending}
                onClick={() => patch({ position: lesson.position + 1 })}
                aria-label={`Move ${lesson.title} down`}
                className={smallButton}
              >
                <ArrowDown size={14} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => setEditing(true)} className={smallButton}>
                <Pencil size={14} aria-hidden="true" /> Edit
              </button>
              <ConfirmButton
                label="Delete"
                ariaLabel={`Delete lesson ${lesson.title}`}
                disabled={act.isPending}
                onConfirm={() =>
                  act.mutate({ run: () => apiSend('DELETE', `/lessons/${lesson.id}`, undefined), done: 'Lesson deleted' })
                }
              />
            </div>
          </div>

          <ul className="mt-4 divide-y divide-line border-y border-line">
            {lesson.files.length === 0 && <li className="py-3 text-sm text-muted">No files attached.</li>}
            {lesson.files.map((file) => (
              <li key={file.id} className="py-2.5">
                <div className="flex items-center justify-between gap-3">
                <a
                  href={fileUrl(file.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-w-0 items-center gap-2 text-sm text-primary-strong hover:underline"
                >
                  <FileText size={16} aria-hidden="true" className="shrink-0" />
                  <span className="truncate">{file.name}</span>
                  <span className="shrink-0 text-xs text-muted">{formatSize(file.sizeBytes)}</span>
                </a>
                <ConfirmButton
                  label="Remove"
                  ariaLabel={`Remove file ${file.name}`}
                  disabled={act.isPending}
                  onConfirm={() =>
                    act.mutate({ run: () => apiSend('DELETE', `/files/${file.id}`, undefined), done: 'File removed' })
                  }
                />
                </div>
                <FilePreview file={file} />
              </li>
            ))}
          </ul>

          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              onFiles(event.dataTransfer.files);
            }}
            className={`mt-3 rounded-xl border-2 border-dashed px-4 py-4 ${
              dragging ? 'border-primary bg-primary-soft' : 'border-line bg-canvas'
            }`}
          >
            {upload ? (
              <div role="status">
                <p className="flex items-center justify-between gap-3 text-sm text-ink">
                  <span className="min-w-0 truncate">Uploading {upload.name}</span>
                  <span className="shrink-0 font-medium">{Math.round(upload.fraction * 100)}%</span>
                </p>
                <div className="progress-track mt-2">
                  <div className="progress-fill" style={{ width: `${Math.round(upload.fraction * 100)}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted">Keep this page open until the upload finishes.</p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-white hover:bg-primary-strong">
                  <Upload size={16} aria-hidden="true" /> Upload a video or file
                  <input
                    ref={fileInput}
                    type="file"
                    className="sr-only"
                    accept={ACCEPTED_TYPES}
                    disabled={act.isPending}
                    onChange={(event) => onFiles(event.target.files)}
                  />
                </label>
                <span className="text-xs text-muted">or drag it here. {ACCEPTED_HINT}</span>
              </div>
            )}
          </div>
          {act.isError && (
            <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {errorText(act.error)}
            </p>
          )}
        </>
      )}
    </li>
  );
}

export function CourseEditorPage() {
  const { id = '' } = useParams();
  const refresh = useCourseActions(id);
  const [adding, setAdding] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { data, isPending, error } = useQuery({
    queryKey: ['course', id],
    queryFn: ({ signal }) => apiGet(`/courses/${id}`, courseDetailResponseSchema, { signal }),
    retry: false,
  });
  const publish = useMutation({
    mutationFn: (status: 'DRAFT' | 'PUBLISHED') => apiSend('PATCH', `/courses/${id}`, { status }).then(() => status),
    onSuccess: (status) => {
      showToast(
        status === 'PUBLISHED'
          ? 'Published. Students of the ticked classes can see it now.'
          : 'Unpublished. Students no longer see it.',
      );
      return refresh();
    },
  });

  const back = (
    <Link to="/courses" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline">
      <ArrowLeft size={16} aria-hidden="true" /> All courses
    </Link>
  );

  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (error || !data) {
    return (
      <div className="space-y-4">
        {back}
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error instanceof ApiError && error.status === 404 ? 'This course does not exist.' : errorText(error)}
        </p>
      </div>
    );
  }
  const course = data.data;

  return (
    <div className="space-y-6">
      {back}
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-white p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold text-ink">{course.title}</h2>
            <StatusBadge status={course.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {course.subject?.name ?? 'No subject'} · {course.lessons.length} lesson{course.lessons.length === 1 ? '' : 's'}
          </p>
          {course.description && <p className="mt-2 max-w-3xl text-sm text-ink">{course.description}</p>}
          {publish.isError && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {errorText(publish.error)}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={publish.isPending}
          onClick={() => publish.mutate(course.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED')}
          className={
            course.status === 'PUBLISHED'
              ? smallButton
              : 'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-60'
          }
        >
          {course.status === 'PUBLISHED' ? 'Unpublish' : 'Publish to students'}
        </button>
      </section>

      <SetupSteps
        title="To get this course in front of students"
        steps={[
          { label: 'Add a lesson', done: course.lessons.length > 0 },
          { label: 'Upload a video or file', done: course.lessons.some((lesson) => lesson.files.length > 0) },
          { label: 'Tick the classes', done: course.classes.length > 0 },
          { label: 'Publish', done: course.status === 'PUBLISHED' },
        ]}
      />

      <ClassesCard key={course.classes.map((group) => group.id).join()} course={course} />

      <section aria-labelledby="course-lessons" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="course-lessons" className="text-base font-semibold text-ink">
            Lessons
          </h2>
          {(
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-white hover:bg-primary-strong"
            >
              <Plus size={16} aria-hidden="true" /> Add lesson
            </button>
          )}
        </div>
        {adding && (
          <LessonForm
            title="Add lesson"
            submitLabel="Add lesson"
            withFile
            onCancel={() => setAdding(false)}
            onSubmit={async (values, file) => {
              setUploadError(null);
              const created = await apiSend('POST', `/courses/${course.id}/lessons`, values, createdLessonSchema);
              // The lesson exists from here on. A refused upload must not leave the form open,
              // or saving again would add the lesson twice.
              try {
                if (file) await apiUpload(`/lessons/${created.data.id}/files`, file, mediaFileResponseSchema);
                showToast(file ? 'Lesson added with its file' : 'Lesson added');
              } catch (cause) {
                setUploadError(`The lesson was added, but "${file?.name}" was not uploaded: ${errorText(cause)}`);
              }
              await refresh();
            }}
          />
        )}
        {uploadError && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {uploadError}
          </p>
        )}
        {course.lessons.length === 0 && !adding && (
          <p className="rounded-2xl border border-dashed border-line bg-white px-5 py-8 text-center text-sm text-muted">
            This course has no lessons yet. Click "Add lesson" to write the first one and attach its video.
          </p>
        )}
        <ul className="space-y-4">
          {course.lessons.map((lesson) => (
            <LessonCard key={lesson.id} course={course} lesson={lesson} />
          ))}
        </ul>
      </section>
    </div>
  );
}

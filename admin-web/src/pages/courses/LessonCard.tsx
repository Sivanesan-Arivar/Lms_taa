// One lesson in the course editor: reorder, edit, delete, and its files with upload.
import { useMutation } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, FileText, Pencil, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { apiSend, apiUpload, fileUrl } from '../../api/client';
import { smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { mediaFileResponseSchema, type CourseDetail, type Lesson } from '../../contracts';
import { errorText } from '../../lib/errors';
import { ConfirmButton } from './ConfirmButton';
import { FilePreview } from './FilePreview';
import { useCourseActions } from './hooks';
import { LessonForm } from './LessonForm';
import { formatSize } from '../../lib/files';
import { ACCEPTED_HINT, ACCEPTED_TYPES } from './uploads';

export function LessonCard({ course, lesson }: { course: CourseDetail; lesson: Lesson }) {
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
    </li>
  );
}

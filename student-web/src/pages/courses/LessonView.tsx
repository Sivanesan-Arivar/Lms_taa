// The lesson being studied, with each of its files shown in place or offered as a download.
import { Download, FileText } from 'lucide-react';
import { fileUrl } from '../../api/client';
import type { Lesson, MediaFileInfo } from '../../contracts';
import { formatSize } from '../../lib/files';
import { LessonDoubts } from './LessonDoubts';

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

export function LessonView({ lesson }: { lesson: Lesson }) {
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
      <LessonDoubts key={lesson.id} lessonId={lesson.id} />
    </article>
  );
}

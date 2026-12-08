import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Camera, ClipboardList, FileCheck2, Paperclip } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { ApiError, apiGet, apiSend, apiUpload, apiUrl } from '../api/client';
import { Modal, ModalActions } from '../components/Modal';
import { showToast } from '../components/Toaster';
import {
  UPLOAD_TYPES,
  attendanceLabels,
  attendanceOverviewResponseSchema,
  calendarResponseSchema,
  myAssignmentListResponseSchema,
  myAssignmentResponseSchema,
  type AttendanceOverview,
  type AttendanceStatus,
  type CalendarItem,
  type MyAssignment,
  MAX_HOMEWORK_IMAGES,
  type HomeworkImage,
} from '../contracts';

const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

const primaryButton =
  'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-50';
const quietButton =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-primary-soft';
const card = 'rounded-2xl border border-line bg-white';

const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

type Tone = 'good' | 'quiet' | 'warn' | 'info';
function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const tones = {
    good: 'bg-success-soft text-success',
    quiet: 'bg-canvas text-muted',
    warn: 'bg-danger-soft text-danger',
    info: 'bg-primary-soft text-primary-strong',
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

function Loading() {
  return <p className="text-sm text-muted">Loading…</p>;
}
function Failed({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
      {children}
    </p>
  );
}

// ---------------------------------------------------------------- Attendance

const attendanceTone: Record<AttendanceStatus, Tone> = {
  PRESENT: 'good',
  ABSENT: 'warn',
  LATE: 'info',
  EXCUSED: 'quiet',
};

/** Share of marked days on which the student was there (present or late), or null. */
export function attendanceRate(summary: AttendanceOverview['summary']): number | null {
  return summary.total > 0 ? Math.round(((summary.present + summary.late) / summary.total) * 100) : null;
}

export function AttendanceView({ overview }: { overview: AttendanceOverview }) {
  const { summary, records } = overview;
  const rate = attendanceRate(summary);
  const counts: [string, number][] = [
    ['Present', summary.present],
    ['Late', summary.late],
    ['Absent', summary.absent],
    ['Excused', summary.excused],
  ];
  return (
    <div className="space-y-5">
      <dl className="grid gap-4 sm:grid-cols-5">
        <div className="rounded-2xl bg-primary p-4 text-white">
          <dt className="text-xs">Attendance</dt>
          <dd className="mt-1 text-2xl font-semibold">{rate === null ? '—' : `${rate}%`}</dd>
        </div>
        {counts.map(([label, value]) => (
          <div key={label} className={`${card} p-4`}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <section className={card} aria-labelledby="attendance-days">
        <h2 id="attendance-days" className="px-5 pt-5 text-base font-semibold text-ink">
          Day by day
        </h2>
        {records.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">No attendance has been recorded yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {records.map((record) => (
              <li key={`${record.date}-${record.className}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span>
                  <span className="block text-sm font-medium text-ink">
                    {new Date(`${record.date}T00:00:00`).toLocaleDateString(undefined, {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </span>
                  <span className="block text-xs text-muted">
                    {record.className}
                    {record.note && ` · ${record.note}`}
                  </span>
                </span>
                <Pill tone={attendanceTone[record.status]}>{attendanceLabels[record.status]}</Pill>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function AttendancePage() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-attendance'],
    queryFn: ({ signal }) => apiGet('/student/attendance', attendanceOverviewResponseSchema, { signal }),
    retry: false,
  });
  if (isPending) return <Loading />;
  if (isError) return <Failed>Your attendance could not be loaded. Try again shortly.</Failed>;
  return <AttendanceView overview={data.data} />;
}

// ---------------------------------------------------------------- Assignments

export function assignmentStatus(item: MyAssignment): { tone: Tone; label: string } {
  if (item.submission?.gradedAt) return { tone: 'good', label: `Marked ${item.submission.points}/${item.maxPoints}` };
  if (item.submission) return { tone: 'info', label: item.submission.late ? 'Handed in late' : 'Handed in' };
  if (new Date(item.dueAt).getTime() < Date.now()) return { tone: 'warn', label: 'Overdue' };
  return { tone: 'quiet', label: 'To do' };
}

function AssignmentCard({ item }: { item: MyAssignment }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState(item.submission?.text ?? '');
  const [open, setOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const done = () => queryClient.invalidateQueries({ queryKey: ['my-assignments'] });
  const handIn = useMutation({
    mutationFn: () =>
      apiSend('POST', `/student/assignments/${item.id}/submission`, { text }, myAssignmentResponseSchema),
    onSuccess: () => {
      showToast('Handed in. You can change it until it is marked.');
      setOpen(false);
      return done();
    },
  });
  const attach = useMutation({
    mutationFn: (file: File) =>
      apiUpload(`/student/assignments/${item.id}/submission/file`, file, myAssignmentResponseSchema),
    onSuccess: (_data, file) => {
      showToast(`"${file.name}" attached`);
      return done();
    },
  });
  const addPhotos = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        await apiUpload(`/student/assignments/${item.id}/submission/images`, file, myAssignmentResponseSchema);
      }
      return files.length;
    },
    onSuccess: (count) => {
      showToast(`${count} ${count === 1 ? 'photo' : 'photos'} added`);
      return done();
    },
    onSettled: () => done(),
  });
  const removePhoto = useMutation({
    mutationFn: (imageId: string) =>
      apiSend('DELETE', `/student/assignments/${item.id}/submission/images/${imageId}`, undefined, myAssignmentResponseSchema),
    onSuccess: () => {
      showToast('Photo removed');
      return done();
    },
  });
  const photoInput = useRef<HTMLInputElement>(null);
  const status = assignmentStatus(item);
  const submission = item.submission;
  const locked = Boolean(submission?.gradedAt);
  const error = handIn.error ?? attach.error ?? addPhotos.error ?? removePhoto.error;

  return (
    <li className={`${card} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">{item.title}</h2>
          <p className="mt-1 text-sm text-muted">
            Due {formatWhen(item.dueAt)} · {item.maxPoints} points
          </p>
        </div>
        <Pill tone={status.tone}>{status.label}</Pill>
      </div>
      {item.instructions && <p className="mt-3 whitespace-pre-wrap text-sm text-ink">{item.instructions}</p>}
      {item.images.length > 0 && <ImageStrip images={item.images} label="Pictures from your teacher" />}
      {submission && submission.images.length > 0 && <ImageStrip images={submission.images} label="Your photos" />}

      {submission?.file && (
        <a
          href={apiUrl(`/submissions/${submission.id}/file`)}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline"
        >
          <Paperclip size={15} aria-hidden="true" /> {submission.file.name}
        </a>
      )}

      {locked ? (
        <div className="mt-4 space-y-3">
          {submission?.text && (
            <p className="whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">{submission.text}</p>
          )}
          {submission?.feedback && (
            <p className="rounded-xl bg-success-soft p-3 text-sm text-ink">
              <span className="font-medium">Teacher's feedback: </span>
              {submission.feedback}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {submission?.text && (
            <p className="whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">{submission.text}</p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                handIn.reset();
                attach.reset();
                setText(submission?.text ?? '');
                setOpen(true);
              }}
              className={primaryButton}
            >
              {submission ? 'Change your answer' : 'Hand in work'}
            </button>
            {submission && <span className="text-xs text-muted">Last handed in {formatWhen(submission.submittedAt)}</span>}
          </div>
        </div>
      )}

      {open && !locked && (
        <Modal
          title={submission ? 'Change your answer' : 'Hand in work'}
          description={`${item.title} · due ${formatWhen(item.dueAt)}`}
          onClose={() => setOpen(false)}
          busy={handIn.isPending || attach.isPending}
        >
          <form
            aria-label={`Hand in ${item.title}`}
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              handIn.mutate();
            }}
          >
            {item.instructions && (
              <p className="mb-4 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">
                {item.instructions}
              </p>
            )}
            <label className="block text-sm font-medium text-ink">
              Your answer
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                rows={8}
                maxLength={20_000}
                aria-label={`Your answer to ${item.title}`}
                className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
              />
            </label>
            <div className="mt-4 rounded-xl border border-dashed border-line p-3">
              <p className="text-sm font-medium text-ink">Photos of your written pages</p>
              <p className="text-xs text-muted">Take a clear photo of each page. Up to {MAX_HOMEWORK_IMAGES}.</p>
              {(submission?.images.length ?? 0) > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {submission!.images.map((image) => (
                    <li key={image.id} className="relative">
                      <img src={apiUrl(`/homework-images/${image.id}`)} alt={image.name} className="h-20 w-20 rounded-lg border border-line object-cover" />
                      <button
                        type="button"
                        disabled={removePhoto.isPending}
                        onClick={() => removePhoto.mutate(image.id)}
                        aria-label={`Remove ${image.name}`}
                        className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-danger text-xs font-bold text-white"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <label className={`${quietButton} mt-2`}>
                <Camera size={15} aria-hidden="true" />
                {addPhotos.isPending ? 'Uploading…' : 'Add photos of your pages'}
                <input
                  ref={photoInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  className="sr-only"
                  disabled={addPhotos.isPending || (submission?.images.length ?? 0) >= MAX_HOMEWORK_IMAGES}
                  onChange={(event) => {
                    const files = [...(event.target.files ?? [])].slice(0, MAX_HOMEWORK_IMAGES - (submission?.images.length ?? 0));
                    if (files.length > 0) addPhotos.mutate(files);
                    if (photoInput.current) photoInput.current.value = '';
                  }}
                />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className={quietButton}>
                <Paperclip size={15} aria-hidden="true" />
                {attach.isPending ? 'Uploading…' : submission?.file ? 'Replace file' : 'Attach a file'}
                <input
                  ref={fileInput}
                  type="file"
                  accept={Object.keys(UPLOAD_TYPES).join(',')}
                  className="sr-only"
                  disabled={attach.isPending}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) attach.mutate(file);
                    if (fileInput.current) fileInput.current.value = '';
                  }}
                />
              </label>
              {submission?.file && <span className="text-xs text-muted">Attached: {submission.file.name}</span>}
            </div>
            {error && (
              <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                {errorText(error)}
              </p>
            )}
            <ModalActions>
              <button type="button" onClick={() => setOpen(false)} disabled={handIn.isPending} className={quietButton}>
                Cancel
              </button>
              <button type="submit" disabled={handIn.isPending || (!submission && text.trim() === '')} className={primaryButton}>
                {handIn.isPending ? 'Saving…' : submission ? 'Update answer' : 'Hand in'}
              </button>
            </ModalActions>
          </form>
        </Modal>
      )}
    </li>
  );
}

/** Small pictures that open full size in a new tab. */
function ImageStrip({ images, label }: { images: HomeworkImage[]; label: string }) {
  return (
    <div className="mt-3">
      <p className="text-xs font-medium text-muted">{label}</p>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {images.map((image) => (
          <li key={image.id}>
            <a href={apiUrl(`/homework-images/${image.id}`)} target="_blank" rel="noreferrer" title={image.name}>
              <img src={apiUrl(`/homework-images/${image.id}`)} alt={image.name} className="h-20 w-20 rounded-lg border border-line object-cover hover:opacity-90" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AssignmentsPage() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-assignments'],
    queryFn: ({ signal }) => apiGet('/student/assignments', myAssignmentListResponseSchema, { signal }),
    retry: false,
  });
  if (isPending) return <Loading />;
  if (isError) return <Failed>Your assignments could not be loaded. Try again shortly.</Failed>;
  if (data.data.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <ClipboardList size={22} aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-ink">No assignments yet</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted">
          Work appears here when your teachers publish it for your class.
        </p>
      </div>
    );
  }
  return (
    <ul className="grid items-start gap-5 xl:grid-cols-2">
      {data.data.map((item) => (
        <AssignmentCard key={item.id} item={item} />
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- Calendar

const kindLabel: Record<CalendarItem['kind'], string> = {
  EVENT: 'Event',
  ASSIGNMENT: 'Assignment due',
  ASSESSMENT: 'Assessment opens',
};
const kindIcon = { EVENT: CalendarDays, ASSIGNMENT: ClipboardList, ASSESSMENT: FileCheck2 };

/** Dated items grouped by day, in the order given. */
export function Agenda({ items }: { items: CalendarItem[] }) {
  const days = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const day = new Date(item.startsAt).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  return (
    <ol className="space-y-4">
      {[...days.entries()].map(([day, entries]) => (
        <li key={day}>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{day}</h3>
          <ul className="mt-2 space-y-2">
            {entries.map((item) => {
              const Icon = kindIcon[item.kind];
              return (
                <li key={`${item.kind}-${item.id}`} className="flex items-start gap-3 rounded-xl bg-canvas p-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{item.title}</span>
                    <span className="block text-xs text-muted">
                      {kindLabel[item.kind]} ·{' '}
                      {new Date(item.startsAt).toLocaleTimeString(undefined, { timeStyle: 'short' })}
                      {item.detail && item.detail !== kindLabel[item.kind] && ` · ${item.detail}`}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export function CalendarPage() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-calendar'],
    queryFn: ({ signal }) => apiGet('/calendar', calendarResponseSchema, { signal }),
    retry: false,
  });
  if (isPending) return <Loading />;
  if (isError) return <Failed>Your calendar could not be loaded. Try again shortly.</Failed>;
  return (
    <section className={`${card} p-5`} aria-labelledby="calendar-title">
      <h2 id="calendar-title" className="text-base font-semibold text-ink">
        Your calendar
      </h2>
      <p className="mt-1 text-sm text-muted">
        Events, assignment due dates and assessments, from last week to two months ahead.
      </p>
      <div className="mt-4">
        {data.data.length === 0 ? <p className="text-sm text-muted">Nothing is scheduled.</p> : <Agenda items={data.data} />}
      </div>
    </section>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, ClipboardCheck, ClipboardList, FileCheck2, Paperclip } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMarkNext } from '../api/marking';
import { ApiError, apiGet, apiSend, apiUpload, apiUrl } from '../api/client';
import { listAll } from '../api/resources';
import { Modal, ModalActions } from '../components/Modal';
import { ResourceSection, smallButton } from '../components/ResourceSection';
import { showToast } from '../components/Toaster';
import {
  ATTENDANCE_STATUSES,
  assignmentResponseSchema,
  assignmentSchema,
  attendanceLabels,
  attendanceRegisterResponseSchema,
  calendarResponseSchema,
  classSchema,
  eventSchema,
  submissionListResponseSchema,
  type AttendanceRegister,
  type AttendanceStatus,
  type CalendarItem,
  type Submission,
  MAX_HOMEWORK_IMAGES,
  type HomeworkImage,
} from '../contracts';

const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

const primaryButton =
  'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-50';
const inputClass = 'rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink';
const card = 'rounded-2xl border border-line bg-white';

const formatWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

/** <input type="datetime-local"> value for an ISO instant, in the user's own time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
const fromLocalInput = (value: string | undefined) => (value ? new Date(value).toISOString() : null);

/** Today's date as YYYY-MM-DD in the user's own time zone. */
function localToday(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function Pill({ tone, children }: { tone: 'good' | 'quiet' | 'warn' | 'info'; children: React.ReactNode }) {
  const tones = {
    good: 'bg-success-soft text-success',
    quiet: 'bg-canvas text-muted',
    warn: 'bg-danger-soft text-danger',
    info: 'bg-primary-soft text-primary-strong',
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

function useClasses() {
  return useQuery({
    queryKey: ['classes'],
    queryFn: ({ signal }) => listAll('/classes', classSchema, signal),
    retry: false,
  });
}

// ---------------------------------------------------------------- Attendance

type Marks = Record<string, { status: AttendanceStatus | null; note: string }>;

const statusTone: Record<AttendanceStatus, string> = {
  PRESENT: 'border-success bg-success-soft text-success',
  ABSENT: 'border-danger bg-danger-soft text-danger',
  LATE: 'border-star bg-white text-ink',
  EXCUSED: 'border-primary bg-primary-soft text-primary-strong',
};

/** The editable register. Remounted (by key) whenever the class or the day changes. */
function Register({ classId, register }: { classId: string; register: AttendanceRegister }) {
  const queryClient = useQueryClient();
  const [marks, setMarks] = useState<Marks>(() =>
    Object.fromEntries(
      register.records.map((record) => [record.student.membershipId, { status: record.status, note: record.note }]),
    ),
  );
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      apiSend('PUT', `/classes/${classId}/attendance`, {
        date: register.date,
        records: Object.entries(marks).flatMap(([membershipId, mark]) =>
          mark.status ? [{ membershipId, status: mark.status, note: mark.note.trim() || undefined }] : [],
        ),
      }),
    onSuccess: async () => {
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: ['attendance', classId] });
    },
  });

  const change = (id: string, patch: Partial<Marks[string]>) => {
    setSaved(false);
    setMarks((current) => ({ ...current, [id]: { ...current[id]!, ...patch } }));
  };
  const markAllPresent = () => {
    setSaved(false);
    setMarks((current) =>
      Object.fromEntries(Object.entries(current).map(([id, mark]) => [id, { ...mark, status: mark.status ?? 'PRESENT' }])),
    );
  };
  const unmarked = Object.values(marks).filter((mark) => mark.status === null).length;

  if (register.records.length === 0) {
    return (
      <p className="px-5 py-10 text-center text-sm text-muted">
        This class has no students yet. Add them under Classes first.
      </p>
    );
  }

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <p className="text-sm text-muted">
          {register.taken ? 'This register has been taken. Saving again corrects it.' : 'Not taken yet.'}
          {unmarked > 0 && ` ${unmarked} student${unmarked === 1 ? '' : 's'} not marked.`}
        </p>
        <button type="button" onClick={markAllPresent} className={smallButton}>
          <ClipboardCheck size={14} aria-hidden="true" /> Mark the rest present
        </button>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {register.records.map(({ student }) => {
          const mark = marks[student.membershipId]!;
          return (
            <li key={student.membershipId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
              <span className="min-w-48 flex-1">
                <span className="block text-sm font-medium text-ink">{student.fullName}</span>
                <span className="block text-xs text-muted">{student.email}</span>
              </span>
              <span role="radiogroup" aria-label={`Attendance of ${student.fullName}`} className="flex flex-wrap gap-1.5">
                {ATTENDANCE_STATUSES.map((status) => {
                  const chosen = mark.status === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      role="radio"
                      aria-checked={chosen}
                      onClick={() => change(student.membershipId, { status })}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        chosen ? statusTone[status] : 'border-line bg-white text-muted hover:bg-canvas'
                      }`}
                    >
                      {attendanceLabels[status]}
                    </button>
                  );
                })}
              </span>
              <input
                value={mark.note}
                onChange={(event) => change(student.membershipId, { note: event.target.value })}
                maxLength={200}
                placeholder="Note (optional)"
                aria-label={`Note for ${student.fullName}`}
                className={`${inputClass} w-full sm:w-56`}
              />
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4">
        <button type="submit" disabled={save.isPending} className={primaryButton}>
          {save.isPending ? 'Saving…' : 'Save register'}
        </button>
        {saved && (
          <p role="status" className="text-sm text-success">
            Register saved.
          </p>
        )}
        {save.isError && (
          <p role="alert" className="text-sm text-danger">
            {errorText(save.error)}
          </p>
        )}
      </div>
    </form>
  );
}

export function AttendancePage() {
  const classes = useClasses();
  const [chosenClass, setChosenClass] = useState('');
  const [date, setDate] = useState(localToday);
  const classId = chosenClass || classes.data?.rows[0]?.id || '';

  const register = useQuery({
    queryKey: ['attendance', classId, date],
    queryFn: ({ signal }) =>
      apiGet(`/classes/${classId}/attendance?date=${date}`, attendanceRegisterResponseSchema, { signal }),
    enabled: classId !== '' && date !== '',
    retry: false,
    // Never start the form from a remembered copy of the register.
    gcTime: 0,
  });

  return (
    <section className={card} aria-labelledby="attendance-title">
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-5">
        <div>
          <h2 id="attendance-title" className="text-base font-semibold text-ink">
            Attendance
          </h2>
          <p className="mt-1 text-sm text-muted">Take the register of one class for one day.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="text-xs font-medium text-muted">
            Class
            <select
              value={classId}
              onChange={(event) => setChosenClass(event.target.value)}
              className={`${inputClass} mt-1 block`}
            >
              {(classes.data?.rows ?? []).map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} · {group.academicYearName}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-muted">
            Day
            <input
              type="date"
              value={date}
              max={localToday()}
              onChange={(event) => setDate(event.target.value)}
              className={`${inputClass} mt-1 block`}
            />
          </label>
        </div>
      </div>

      <div className="mt-4 border-t border-line">
        {classes.isPending && <p className="px-5 py-10 text-center text-sm text-muted">Loading…</p>}
        {classes.isError && (
          <p role="alert" className="px-5 py-10 text-center text-sm text-danger">
            {errorText(classes.error)}
          </p>
        )}
        {classes.data && classes.data.rows.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-muted">Create a class first, under Classes.</p>
        )}
        {classId !== '' && register.isPending && <p className="px-5 py-10 text-center text-sm text-muted">Loading…</p>}
        {register.isError && (
          <p role="alert" className="px-5 py-10 text-center text-sm text-danger">
            {errorText(register.error)}
          </p>
        )}
        {register.data && (
          <Register key={`${classId}:${date}`} classId={classId} register={register.data.data} />
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Assignments

export function AssignmentsPage() {
  return (
    <ResourceSection
      title="Assignments"
      description="Work that students hand in. Create one, choose its classes, then publish it."
      path="/assignments"
      schema={assignmentSchema}
      queryKey={['assignments']}
      addLabel="Add assignment"
      emptyMessage="No assignments yet."
      fields={[
        { name: 'title', label: 'Title' },
        { name: 'instructions', label: 'Instructions', optional: true },
        { name: 'dueAt', label: 'Due', type: 'datetime-local' },
        { name: 'maxPoints', label: 'Points', type: 'number' },
      ]}
      toForm={(assignment) => ({
        title: assignment.title,
        instructions: assignment.instructions,
        dueAt: toLocalInput(assignment.dueAt),
        maxPoints: String(assignment.maxPoints),
      })}
      toBody={(values) => ({
        title: values.title,
        instructions: values.instructions ?? '',
        dueAt: fromLocalInput(values.dueAt),
        maxPoints: Number(values.maxPoints),
      })}
      columns={[
        {
          header: 'Assignment',
          cell: (assignment) => (
            <Link to={`/assignments/${assignment.id}`} className="font-medium text-primary-strong hover:underline">
              {assignment.title}
            </Link>
          ),
        },
        { header: 'Due', cell: (assignment) => formatWhen(assignment.dueAt) },
        {
          header: 'Classes',
          cell: (assignment) => assignment.classes.map((group) => group.name).join(', ') || '—',
        },
        {
          header: 'Handed in',
          cell: (assignment) =>
            assignment.toGradeCount > 0
              ? `${assignment.submissionCount} (${assignment.toGradeCount} to mark)`
              : assignment.submissionCount,
        },
        {
          header: 'Status',
          cell: (assignment) =>
            assignment.status === 'PUBLISHED' ? <Pill tone="good">Published</Pill> : <Pill tone="quiet">Draft</Pill>,
        },
      ]}
      rowActions={(assignment) => (
        <Link to={`/assignments/${assignment.id}`} className={smallButton}>
          <ClipboardList size={14} aria-hidden="true" /> Open
        </Link>
      )}
    />
  );
}

function SubmissionCard({
  submission,
  maxPoints,
  assignmentId,
  autoOpen = false,
}: {
  submission: Submission;
  maxPoints: number;
  assignmentId: string;
  /** Opened from the marking queue: show the marking window straight away. */
  autoOpen?: boolean;
}) {
  const queryClient = useQueryClient();
  const [points, setPoints] = useState(submission.points === null ? '' : String(submission.points));
  const [feedback, setFeedback] = useState(submission.feedback);
  const [marking, setMarking] = useState(autoOpen);
  const markNext = useMarkNext();
  const grade = useMutation({
    mutationFn: (_next: boolean) =>
      apiSend('POST', `/submissions/${submission.id}/grade`, {
        points: Number(points),
        feedback: feedback.trim() || undefined,
      }),
    onSuccess: async (_data, next) => {
      showToast(`Mark saved for ${submission.student.fullName}`);
      setMarking(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['assignment', assignmentId] }),
        queryClient.invalidateQueries({ queryKey: ['assignments'] }),
        queryClient.invalidateQueries({ queryKey: ['marking-queue'] }),
      ]);
      if (next) await markNext(submission.id);
    },
  });
  const name = submission.student.fullName;

  function openMarking() {
    grade.reset();
    setPoints(submission.points === null ? '' : String(submission.points));
    setFeedback(submission.feedback);
    setMarking(true);
  }

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="block text-sm font-medium text-ink">{name}</span>
          <span className="block text-xs text-muted">Handed in {formatWhen(submission.submittedAt)}</span>
        </span>
        <span className="flex gap-2">
          {submission.late && <Pill tone="warn">Late</Pill>}
          {submission.gradedAt ? (
            <Pill tone="good">
              Marked {submission.points}/{maxPoints}
            </Pill>
          ) : (
            <Pill tone="info">To mark</Pill>
          )}
        </span>
      </div>
      {submission.text && (
        <p className="mt-3 whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">{submission.text}</p>
      )}
      {submission.images.length > 0 && <ImageStrip images={submission.images} label={`Photos (${submission.images.length})`} />}
      {submission.file && (
        <a
          href={apiUrl(`/submissions/${submission.id}/file`)}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline"
        >
          <Paperclip size={15} aria-hidden="true" /> {submission.file.name}
        </a>
      )}
      {submission.feedback && submission.gradedAt && (
        <p className="mt-3 rounded-xl bg-success-soft p-3 text-sm text-ink">
          <span className="font-medium">Feedback: </span>
          {submission.feedback}
        </p>
      )}
      <button type="button" onClick={openMarking} className={`${primaryButton} mt-3`}>
        {submission.gradedAt ? 'Change mark' : 'Mark'}
      </button>

      {marking && (
        <Modal title={`Mark ${name}'s work`} description={`Out of ${maxPoints} points`} onClose={() => setMarking(false)} busy={grade.isPending}>
          <form
            aria-label={`Mark ${name}'s work`}
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              grade.mutate((event.nativeEvent as SubmitEvent).submitter?.getAttribute('data-next') === 'true');
            }}
          >
            {submission.images.length > 0 && <ImageStrip images={submission.images} label="Their photos" />}
            {submission.text && (
              <div className="mb-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Their answer</p>
                <p className="mt-1.5 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">
                  {submission.text}
                </p>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
              <label className="block text-sm font-medium text-ink">
                Points
                <input
                  type="number"
                  min={0}
                  max={maxPoints}
                  required
                  value={points}
                  onChange={(event) => setPoints(event.target.value)}
                  aria-label={`Points for ${name}`}
                  className={`${inputClass} mt-1.5 block w-full`}
                />
                <span className="mt-1 block text-xs font-normal text-muted">of {maxPoints}</span>
              </label>
              <label className="block text-sm font-medium text-ink">
                Feedback <span className="font-normal text-muted">(optional)</span>
                <textarea
                  rows={4}
                  value={feedback}
                  onChange={(event) => setFeedback(event.target.value)}
                  maxLength={4000}
                  aria-label={`Feedback for ${name}`}
                  className={`${inputClass} mt-1.5 block w-full`}
                />
              </label>
            </div>
            {grade.isError && (
              <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                {errorText(grade.error)}
              </p>
            )}
            <ModalActions>
              <button type="button" onClick={() => setMarking(false)} disabled={grade.isPending} className={smallButton}>
                Cancel
              </button>
              <button type="submit" data-next="false" disabled={grade.isPending} className={smallButton}>
                Save mark
              </button>
              <button type="submit" data-next="true" disabled={grade.isPending} className={primaryButton}>
                {grade.isPending ? 'Saving…' : 'Save and mark next'}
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
            <a href={apiUrl(`/homework-images/${image.id}`)} target="_blank" rel="noreferrer" title={`${image.name} (opens full size)`}>
              <img src={apiUrl(`/homework-images/${image.id}`)} alt={image.name} className="h-24 w-24 rounded-lg border border-line object-cover hover:opacity-90" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Pictures on the homework itself: diagrams or a photo of the question. */
function AssignmentImages({ assignmentId, images }: { assignmentId: string; images: HomeworkImage[] }) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['assignment', assignmentId] });
  const add = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) await apiUpload(`/assignments/${assignmentId}/images`, file, assignmentResponseSchema);
      return files.length;
    },
    onSuccess: (count) => showToast(`${count} ${count === 1 ? 'picture' : 'pictures'} added`),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (imageId: string) => apiSend('DELETE', `/assignments/${assignmentId}/images/${imageId}`, undefined),
    onSuccess: () => showToast('Picture removed'),
    onSettled: refresh,
  });
  const error = add.error ?? remove.error;
  return (
    <div className="mt-4 rounded-xl border border-dashed border-line p-3">
      <p className="text-sm font-medium text-ink">Pictures</p>
      <p className="text-xs text-muted">Diagrams or a photo of the questions. Students see them with the homework. Up to {MAX_HOMEWORK_IMAGES}.</p>
      {images.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {images.map((image) => (
            <li key={image.id} className="relative">
              <a href={apiUrl(`/homework-images/${image.id}`)} target="_blank" rel="noreferrer">
                <img src={apiUrl(`/homework-images/${image.id}`)} alt={image.name} className="h-24 w-24 rounded-lg border border-line object-cover" />
              </a>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(image.id)}
                aria-label={`Remove ${image.name}`}
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-danger text-xs font-bold text-white"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className={`${smallButton} mt-2 cursor-pointer`}>
        {add.isPending ? 'Uploading…' : 'Add pictures'}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          className="sr-only"
          disabled={add.isPending || images.length >= MAX_HOMEWORK_IMAGES}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])].slice(0, MAX_HOMEWORK_IMAGES - images.length);
            if (files.length > 0) add.mutate(files);
            event.target.value = '';
          }}
        />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errorText(error)}
        </p>
      )}
    </div>
  );
}

/** One assignment: who it is for, whether it is published, and the work handed in. */
export function AssignmentPage() {
  const { id = '' } = useParams();
  const [search] = useSearchParams();
  const markId = search.get('mark');
  const queryClient = useQueryClient();
  const classes = useClasses();
  const assignment = useQuery({
    queryKey: ['assignment', id],
    queryFn: ({ signal }) => apiGet(`/assignments/${id}`, assignmentResponseSchema, { signal }),
    retry: false,
  });
  const submissions = useQuery({
    queryKey: ['assignment', id, 'submissions'],
    queryFn: ({ signal }) => apiGet(`/assignments/${id}/submissions`, submissionListResponseSchema, { signal }),
    retry: false,
  });
  const update = useMutation({
    mutationFn: (body: object) => apiSend('PATCH', `/assignments/${id}`, body),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['assignment', id] }),
        queryClient.invalidateQueries({ queryKey: ['assignments'] }),
      ]),
  });

  const back = (
    <Link to="/assignments" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline">
      <ArrowLeft size={16} aria-hidden="true" /> All assignments
    </Link>
  );
  if (assignment.isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (assignment.isError) {
    return (
      <div className="space-y-4">
        {back}
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(assignment.error)}
        </p>
      </div>
    );
  }

  const item = assignment.data.data;
  const chosen = new Set(item.classes.map((group) => group.id));
  const published = item.status === 'PUBLISHED';
  const toggleClass = (classId: string) => {
    const next = new Set(chosen);
    if (next.has(classId)) next.delete(classId);
    else next.add(classId);
    update.mutate({ classIds: [...next] });
  };
  const handedIn = submissions.data?.data ?? [];

  return (
    <div className="space-y-5">
      {back}
      <section className={`${card} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">{item.title}</h2>
            <p className="mt-1 text-sm text-muted">
              Due {formatWhen(item.dueAt)} · {item.maxPoints} points
            </p>
          </div>
          <div className="flex items-center gap-3">
            {published ? <Pill tone="good">Published</Pill> : <Pill tone="quiet">Draft</Pill>}
            <button
              type="button"
              disabled={update.isPending || (!published && chosen.size === 0)}
              onClick={() => update.mutate({ status: published ? 'DRAFT' : 'PUBLISHED' })}
              className={primaryButton}
            >
              {published ? 'Unpublish' : 'Publish'}
            </button>
          </div>
        </div>
        {item.instructions && <p className="mt-4 whitespace-pre-wrap text-sm text-ink">{item.instructions}</p>}
        <AssignmentImages assignmentId={item.id} images={item.images} />
        {!published && chosen.size === 0 && (
          <p className="mt-3 text-sm text-muted">Choose at least one class before publishing.</p>
        )}
        {update.isError && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {errorText(update.error)}
          </p>
        )}

        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-ink">Classes</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(classes.data?.rows ?? []).map((group) => (
              <label
                key={group.id}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                  chosen.has(group.id) ? 'border-primary bg-primary-soft text-primary-strong' : 'border-line text-ink'
                }`}
              >
                <input
                  type="checkbox"
                  checked={chosen.has(group.id)}
                  disabled={update.isPending}
                  onChange={() => toggleClass(group.id)}
                />
                {group.name}
              </label>
            ))}
            {classes.data?.rows.length === 0 && <p className="text-sm text-muted">No classes yet.</p>}
          </div>
        </fieldset>
      </section>

      <section className={card} aria-labelledby="handed-in">
        <h2 id="handed-in" className="px-5 pt-5 text-base font-semibold text-ink">
          Handed in ({handedIn.length})
        </h2>
        {submissions.isError && (
          <p role="alert" className="px-5 py-4 text-sm text-danger">
            {errorText(submissions.error)}
          </p>
        )}
        {submissions.data && handedIn.length === 0 && (
          <p className="px-5 py-8 text-center text-sm text-muted">No student has handed in work yet.</p>
        )}
        <ul className="mt-3 divide-y divide-line">
          {handedIn.map((submission) => (
            <SubmissionCard
              key={submission.id}
              submission={submission}
              maxPoints={item.maxPoints}
              assignmentId={id}
              autoOpen={submission.id === markId}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- Calendar

const kindLabel: Record<CalendarItem['kind'], string> = {
  EVENT: 'Event',
  ASSIGNMENT: 'Assignment due',
  ASSESSMENT: 'Assessment opens',
};
const kindIcon = { EVENT: CalendarDays, ASSIGNMENT: ClipboardList, ASSESSMENT: FileCheck2 };

/** Dated items grouped by day, oldest first. */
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
  const classes = useClasses();
  const calendar = useQuery({
    queryKey: ['calendar'],
    queryFn: ({ signal }) => apiGet(`/calendar?from=${localToday()}`, calendarResponseSchema, { signal }),
    retry: false,
  });
  const classOptions = [
    { value: '', label: 'Whole academy' },
    ...(classes.data?.rows ?? []).map((group) => ({ value: group.id, label: group.name })),
  ];
  const items = calendar.data?.data ?? [];

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <ResourceSection
        title="Events"
        description="Dates everyone should know about: holidays, meetings, trips. Choose a class to limit an event to it."
        path="/events"
        schema={eventSchema}
        queryKey={['events']}
        alsoRefresh={[['calendar']]}
        addLabel="Add event"
        emptyMessage="No events yet."
        fields={[
          { name: 'title', label: 'Title' },
          { name: 'description', label: 'Details', optional: true },
          { name: 'startsAt', label: 'Starts', type: 'datetime-local' },
          { name: 'endsAt', label: 'Ends', type: 'datetime-local', optional: true },
          { name: 'classId', label: 'For', type: 'select', options: classOptions, optional: true },
        ]}
        toForm={(event) => ({
          title: event.title,
          description: event.description,
          startsAt: toLocalInput(event.startsAt),
          endsAt: toLocalInput(event.endsAt),
          classId: event.class?.id ?? '',
        })}
        toBody={(values) => ({
          title: values.title,
          description: values.description ?? '',
          startsAt: fromLocalInput(values.startsAt),
          endsAt: fromLocalInput(values.endsAt),
          classId: values.classId || null,
        })}
        columns={[
          { header: 'Event', cell: (event) => <span className="font-medium text-ink">{event.title}</span> },
          { header: 'Starts', cell: (event) => formatWhen(event.startsAt) },
          { header: 'Ends', cell: (event) => formatWhen(event.endsAt) },
          { header: 'For', cell: (event) => event.class?.name ?? 'Whole academy' },
        ]}
      />

      <section className={`${card} p-5`} aria-labelledby="agenda-title">
        <h2 id="agenda-title" className="text-base font-semibold text-ink">
          Coming up
        </h2>
        <p className="mt-1 text-sm text-muted">Events, assignment due dates and assessments in the next two months.</p>
        <div className="mt-4">
          {calendar.isPending && <p className="text-sm text-muted">Loading…</p>}
          {calendar.isError && (
            <p role="alert" className="text-sm text-danger">
              {errorText(calendar.error)}
            </p>
          )}
          {calendar.data && items.length === 0 && <p className="text-sm text-muted">Nothing is scheduled.</p>}
          <Agenda items={items} />
        </div>
      </section>
    </div>
  );
}

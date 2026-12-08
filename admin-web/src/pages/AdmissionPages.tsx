import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarClock,
  ExternalLink,
  GraduationCap,
  Mail,
  MessageSquarePlus,
  Phone,
  Search,
  UserPlus,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, apiGet, apiSend } from '../api/client';
import { listAll, listEverything } from '../api/resources';
import { ExportButton } from '../components/ExportButton';
import { Modal, ModalActions } from '../components/Modal';
import { smallButton } from '../components/ResourceSection';
import { showToast } from '../components/Toaster';
import { useMediaQuery, WIDE } from '../components/useMediaQuery';
import { welcomeUrl } from '../config/portals';
import {
  ADMISSION_STATUSES,
  PASSWORD_MIN_LENGTH,
  admissionDetailResponseSchema,
  admissionListResponseSchema,
  admissionSummarySchema,
  admissionStatusLabels,
  classSchema,
  type AdmissionDetail,
  type AdmissionStatus,
} from '../contracts';

const card = 'rounded-2xl border border-line bg-white';
const primaryButton =
  'inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-50';
const inputClass = 'mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink';

/** Stages staff can move an application to by hand. Admitted is reached by admitting. */
const MANUAL_STAGES: AdmissionStatus[] = ['NEW', 'CONTACTED', 'ASSESSMENT', 'NOT_ADMITTED', 'WITHDRAWN'];

const stageTone: Record<AdmissionStatus, string> = {
  NEW: 'bg-primary-soft text-primary-strong',
  CONTACTED: 'bg-[#fff3dc] text-[#b45309]',
  ASSESSMENT: 'bg-[#f1eaff] text-[#6d28d9]',
  ADMITTED: 'bg-success-soft text-success',
  NOT_ADMITTED: 'bg-danger-soft text-danger',
  WITHDRAWN: 'bg-canvas text-muted',
};

function Stage({ status }: { status: AdmissionStatus }) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${stageTone[status]}`}>
      {admissionStatusLabels[status]}
    </span>
  );
}

const formatDay = (value: string | null) =>
  value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—';
const today = () => new Date().toLocaleDateString('en-CA');
const errorText = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
const telHref = (phone: string) => {
  const digits = phone.replace(/[^\d+]/g, '');
  return `tel:${/^\d{10}$/.test(digits) ? `+91${digits}` : digits}`;
};

// ---------------------------------------------------------------- List

/** Every application, by stage, with search. The admissions pipeline. */
export function AdmissionsPage() {
  const [status, setStatus] = useState<AdmissionStatus | null>(null);
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page), pageSize: '25' });
  if (status) params.set('status', status);
  if (query) params.set('q', query);
  const list = useQuery({
    queryKey: ['admissions', status, query, page],
    queryFn: ({ signal }) => apiGet(`/admissions?${params.toString()}`, admissionListResponseSchema, { signal }),
    retry: false,
  });

  const counts = list.data?.counts;
  const total = counts ? Object.values(counts).reduce((sum, value) => sum + value, 0) : null;
  const rows = list.data?.data ?? [];
  const lastPage = list.data ? Math.max(1, Math.ceil(list.data.meta.total / list.data.meta.pageSize)) : 1;
  const due = today();
  const wide = useMediaQuery(WIDE, true);

  const chooseStage = (next: AdmissionStatus | null) => {
    setStatus(next);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <section className={`${card} flex flex-wrap items-start justify-between gap-4 p-5`}>
        <div>
          <h2 className="text-base font-semibold text-ink">Admissions</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Applications from the website. Call or email the family, move each one through the stages, keep notes, and
            admit to create the student's account.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportButton
            fileName="admissions"
            load={async () => [
              ['Student', 'Class', 'Course', 'Parent', 'Mobile', 'Email', 'Stage', 'Follow up', 'Applied'],
              ...(await listEverything('/admissions', admissionSummarySchema)).map((row) => [
                row.studentName,
                row.grade,
                row.programme,
                row.parentName,
                row.phone,
                row.email,
                admissionStatusLabels[row.status],
                row.nextFollowUpOn ?? '',
                row.createdAt.slice(0, 10),
              ]),
            ]}
          />
          <a href={`${welcomeUrl}/admission`} target="_blank" rel="noreferrer" className={smallButton}>
            <ExternalLink size={14} aria-hidden="true" /> Admission form
          </a>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7" role="group" aria-label="Stages">
        {[null, ...ADMISSION_STATUSES].map((stage) => {
          const value = stage ? counts?.[stage] : total;
          const active = status === stage;
          return (
            <button
              key={stage ?? 'all'}
              type="button"
              aria-pressed={active}
              onClick={() => chooseStage(stage)}
              className={`rounded-2xl border p-4 text-left transition-colors ${
                active ? 'border-primary bg-primary text-white' : 'border-line bg-white hover:border-primary'
              }`}
            >
              <span className="block text-2xl font-semibold">{value ?? '–'}</span>
              <span className={`mt-0.5 block text-xs ${active ? 'text-white' : 'text-muted'}`}>
                {stage ? admissionStatusLabels[stage] : 'All applications'}
              </span>
            </button>
          );
        })}
      </div>

      <section className={card}>
        <form
          role="search"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            setQuery(typed.trim());
            setPage(1);
          }}
          className="flex flex-wrap items-center gap-2 border-b border-line p-4"
        >
          <label className="relative min-w-56 flex-1">
            <span className="sr-only">Search applications</span>
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder="Search by student, parent, email or phone"
              className="w-full rounded-lg border border-line bg-white py-2 pl-9 pr-3 text-sm text-ink placeholder:text-muted"
            />
          </label>
          <button type="submit" className={primaryButton}>
            Search
          </button>
          {query && (
            <button
              type="button"
              className={smallButton}
              onClick={() => {
                setTyped('');
                setQuery('');
              }}
            >
              Clear
            </button>
          )}
        </form>

        {list.isError && (
          <p role="alert" className="m-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {errorText(list.error)}
          </p>
        )}

        {wide && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Applications</caption>
            <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">Student</th>
                <th scope="col" className="px-5 py-3 font-medium">Course</th>
                <th scope="col" className="px-5 py-3 font-medium">Parent</th>
                <th scope="col" className="px-5 py-3 font-medium">Applied</th>
                <th scope="col" className="px-5 py-3 font-medium">Follow up</th>
                <th scope="col" className="px-5 py-3 font-medium">Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(list.isPending || rows.length === 0) && !list.isError && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-muted">
                    {list.isPending ? 'Loading…' : query || status ? 'No application matches.' : 'No applications yet. They arrive from the website’s admission form.'}
                  </td>
                </tr>
              )}
              {rows.map((row) => {
                const overdue = row.nextFollowUpOn !== null && row.nextFollowUpOn <= due;
                return (
                  <tr key={row.id}>
                    <td className="px-5 py-3">
                      <Link to={`/admissions/${row.id}`} className="font-medium text-primary-strong hover:underline">
                        {row.studentName}
                      </Link>
                      <span className="block text-xs text-muted">{row.grade}</span>
                    </td>
                    <td className="px-5 py-3 text-ink">{row.programme}</td>
                    <td className="px-5 py-3">
                      <span className="block text-ink">{row.parentName}</span>
                      <a href={telHref(row.phone)} className="text-xs text-primary-strong hover:underline">
                        {row.phone}
                      </a>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-ink">{formatDay(row.createdAt)}</td>
                    <td className={`whitespace-nowrap px-5 py-3 ${overdue ? 'font-medium text-danger' : 'text-ink'}`}>
                      {formatDay(row.nextFollowUpOn)}
                      {overdue && <span className="sr-only"> (due)</span>}
                    </td>
                    <td className="px-5 py-3">
                      <Stage status={row.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
        {!wide && (
          <ul className="divide-y divide-line" aria-label="Applications">
            {(list.isPending || rows.length === 0) && !list.isError && (
              <li className="px-5 py-8 text-center text-sm text-muted">
                {list.isPending ? 'Loading…' : query || status ? 'No application matches.' : 'No applications yet.'}
              </li>
            )}
            {rows.map((row) => {
              const overdue = row.nextFollowUpOn !== null && row.nextFollowUpOn <= due;
              return (
                <li key={row.id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/admissions/${row.id}`} className="min-w-0 font-medium text-primary-strong hover:underline">
                      {row.studentName}
                    </Link>
                    <Stage status={row.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    {row.programme} · {row.grade} · applied {formatDay(row.createdAt)}
                  </p>
                  <p className="mt-2 text-sm text-ink">
                    {row.parentName} ·{' '}
                    <a href={telHref(row.phone)} className="text-primary-strong hover:underline">
                      {row.phone}
                    </a>
                  </p>
                  {row.nextFollowUpOn && (
                    <p className={`mt-1 text-xs ${overdue ? 'font-medium text-danger' : 'text-muted'}`}>
                      Follow up {formatDay(row.nextFollowUpOn)}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-3 text-sm text-muted">
          <span>
            {list.data?.meta.total ?? 0} {list.data?.meta.total === 1 ? 'application' : 'applications'} · page {page} of {lastPage}
          </span>
          <span className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className={smallButton}>
              Previous
            </button>
            <button type="button" disabled={page >= lastPage} onClick={() => setPage(page + 1)} className={smallButton}>
              Next
            </button>
          </span>
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- One application

function useApplication(id: string) {
  return useQuery({
    queryKey: ['admission', id],
    queryFn: ({ signal }) => apiGet(`/admissions/${id}`, admissionDetailResponseSchema, { signal }),
    retry: false,
  });
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink">{children || '—'}</dd>
    </div>
  );
}

/** Creating the student's account, linked to the parent, optionally in a class. */
function AdmitForm({ application, onClose }: { application: AdmissionDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  const classes = useQuery({ queryKey: ['classes'], queryFn: ({ signal }) => listAll('/classes', classSchema, signal), retry: false });
  const [values, setValues] = useState({ studentName: application.studentName, email: '', password: '', classId: '', relationship: 'Parent' });
  const admit = useMutation({
    mutationFn: () =>
      apiSend(
        'POST',
        `/admissions/${application.id}/admit`,
        { ...values, classId: values.classId || undefined },
        admissionDetailResponseSchema,
      ),
    onSuccess: async (result) => {
      queryClient.setQueryData(['admission', application.id], result);
      showToast(`${values.studentName} admitted. They can now sign in with Student Login.`);
      onClose();
      await queryClient.invalidateQueries({ queryKey: ['admissions'] });
    },
  });
  const set = (key: keyof typeof values, value: string) => setValues((current) => ({ ...current, [key]: value }));

  return (
    <Modal
      title="Admit student"
      description={`Creates ${application.studentName}'s Student Login and links it to ${application.parentName}.`}
      onClose={onClose}
      busy={admit.isPending}
      size="lg"
    >
      <form
        aria-label="Admit student"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          admit.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-ink">
            Student's full name
            <input required maxLength={120} value={values.studentName} onChange={(e) => set('studentName', e.target.value)} className={inputClass} />
          </label>
          <label className="block text-sm font-medium text-ink">
            Student's email (their sign-in)
            <input required type="email" autoComplete="off" value={values.email} onChange={(e) => set('email', e.target.value)} className={inputClass} />
          </label>
          <label className="block text-sm font-medium text-ink">
            Initial password
            <input
              required
              type="password"
              autoComplete="new-password"
              minLength={PASSWORD_MIN_LENGTH}
              value={values.password}
              onChange={(e) => set('password', e.target.value)}
              className={inputClass}
            />
            <span className="mt-1 block text-xs font-normal text-muted">At least {PASSWORD_MIN_LENGTH} characters. Share it with the student.</span>
          </label>
          <label className="block text-sm font-medium text-ink">
            Class <span className="font-normal text-muted">(optional)</span>
            <select value={values.classId} onChange={(e) => set('classId', e.target.value)} className={inputClass}>
              <option value="">Not yet</option>
              {(classes.data?.rows ?? []).map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} · {group.academicYearName}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-ink">
            Parent's relationship to the student
            <input required maxLength={40} value={values.relationship} onChange={(e) => set('relationship', e.target.value)} className={inputClass} />
          </label>
        </div>
        {admit.isError && (
          <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {errorText(admit.error)}
          </p>
        )}
        <ModalActions>
          <button type="button" onClick={onClose} disabled={admit.isPending} className={smallButton}>
            Cancel
          </button>
          <button type="submit" disabled={admit.isPending} className={primaryButton}>
            <GraduationCap size={16} aria-hidden="true" /> {admit.isPending ? 'Admitting…' : 'Admit and create account'}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}

export function AdmissionPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const application = useApplication(id);
  const [note, setNote] = useState('');
  const [followUp, setFollowUp] = useState<string | null>(null);
  const [admitting, setAdmitting] = useState(false);

  const saved = async (result: { data: AdmissionDetail }) => {
    queryClient.setQueryData(['admission', id], result);
    await queryClient.invalidateQueries({ queryKey: ['admissions'] });
  };
  const update = useMutation({
    mutationFn: (body: { status?: AdmissionStatus; nextFollowUpOn?: string | null }) =>
      apiSend('PATCH', `/admissions/${id}`, body, admissionDetailResponseSchema),
    onSuccess: async (result, body) => {
      await saved(result);
      setFollowUp(null);
      showToast(body.status ? `Moved to ${admissionStatusLabels[body.status]}` : 'Follow-up date saved');
    },
  });
  const addNote = useMutation({
    mutationFn: () => apiSend('POST', `/admissions/${id}/notes`, { text: note }, admissionDetailResponseSchema),
    onSuccess: async (result) => {
      await saved(result);
      setNote('');
      showToast('Note added');
    },
  });

  if (application.isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (application.isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {application.error instanceof ApiError && application.error.status === 404
          ? 'This application was not found.'
          : errorText(application.error)}
      </p>
    );
  }
  const item = application.data.data;
  const admitted = item.status === 'ADMITTED';
  const followUpValue = followUp ?? item.nextFollowUpOn ?? '';

  return (
    <div className="space-y-5">
      <Link to="/admissions" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline">
        <ArrowLeft size={16} aria-hidden="true" /> All applications
      </Link>

      <section className={`${card} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-ink">{item.studentName}</h2>
              <Stage status={item.status} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {item.programme} · {item.grade} · applied {formatDay(item.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={telHref(item.phone)} className={smallButton}>
              <Phone size={14} aria-hidden="true" /> Call {item.parentName.split(' ')[0]}
            </a>
            <a href={`mailto:${item.email}`} className={smallButton}>
              <Mail size={14} aria-hidden="true" /> Email
            </a>
            {!admitted && (
              <button type="button" onClick={() => setAdmitting(true)} className={primaryButton}>
                <UserPlus size={16} aria-hidden="true" /> Admit student
              </button>
            )}
          </div>
        </div>

        {!admitted && (
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Move to stage</p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Move to stage">
              {MANUAL_STAGES.map((stage) => (
                <button
                  key={stage}
                  type="button"
                  aria-pressed={item.status === stage}
                  disabled={update.isPending || item.status === stage}
                  onClick={() => update.mutate({ status: stage })}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${
                    item.status === stage
                      ? 'border-primary bg-primary text-white'
                      : 'border-line bg-white text-ink hover:border-primary hover:bg-primary-soft'
                  }`}
                >
                  {admissionStatusLabels[stage]}
                </button>
              ))}
            </div>
          </div>
        )}
        {update.isError && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {errorText(update.error)}
          </p>
        )}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-5">
          <section className={`${card} p-5`} aria-labelledby="applicant">
            <h3 id="applicant" className="text-base font-semibold text-ink">
              Application
            </h3>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <Detail label="Student">{item.studentName}</Detail>
              <Detail label="Date of birth">{item.dateOfBirth ? formatDay(item.dateOfBirth) : ''}</Detail>
              <Detail label="Class this year">{item.grade}</Detail>
              <Detail label="Course">{item.programme}</Detail>
              <Detail label="Current school">{item.currentSchool}</Detail>
              <Detail label="Parent or guardian">{item.parentName}</Detail>
              <Detail label="Mobile">
                <a href={telHref(item.phone)} className="text-primary-strong hover:underline">
                  {item.phone}
                </a>
              </Detail>
              <Detail label="Email (parent's sign-in)">
                <a href={`mailto:${item.email}`} className="text-primary-strong [overflow-wrap:anywhere] hover:underline">
                  {item.email}
                </a>
              </Detail>
            </dl>
            {item.message && (
              <div className="mt-4">
                <p className="text-xs text-muted">Message from the family</p>
                <p className="mt-1 whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">{item.message}</p>
              </div>
            )}
          </section>

          {item.student && (
            <section className={`${card} border-success p-5`} aria-labelledby="student-account">
              <h3 id="student-account" className="text-base font-semibold text-ink">
                Student account
              </h3>
              <p className="mt-1 text-sm text-muted">
                {item.student.fullName} signs in with Student Login as{' '}
                <span className="font-medium text-ink">{item.student.email}</span>, and is linked to {item.parentName}.
              </p>
              <Link to="/users" className={`${smallButton} mt-3`}>
                Open Users
              </Link>
            </section>
          )}
        </div>

        <div className="space-y-5">
          {!admitted && (
            <section className={`${card} p-5`} aria-labelledby="follow-up">
              <h3 id="follow-up" className="flex items-center gap-2 text-base font-semibold text-ink">
                <CalendarClock size={18} aria-hidden="true" className="text-primary" /> Follow up
              </h3>
              <form
                className="mt-3 flex flex-wrap items-end gap-2"
                onSubmit={(event: FormEvent) => {
                  event.preventDefault();
                  update.mutate({ nextFollowUpOn: followUpValue || null });
                }}
              >
                <label className="block flex-1 text-sm font-medium text-ink">
                  Next follow-up
                  <input type="date" value={followUpValue} onChange={(e) => setFollowUp(e.target.value)} className={inputClass} />
                </label>
                <button type="submit" disabled={update.isPending || followUpValue === (item.nextFollowUpOn ?? '')} className={primaryButton}>
                  Save
                </button>
              </form>
            </section>
          )}

          <section className={`${card} p-5`} aria-labelledby="history">
            <h3 id="history" className="text-base font-semibold text-ink">
              History and notes
            </h3>
            <form
              className="mt-3"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                addNote.mutate();
              }}
            >
              <label className="block text-sm font-medium text-ink">
                <span className="sr-only">New note</span>
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What happened? For example: called the parent, test on Saturday at 10."
                  className={inputClass}
                />
              </label>
              {addNote.isError && (
                <p role="alert" className="mt-2 text-sm text-danger">
                  {errorText(addNote.error)}
                </p>
              )}
              <button type="submit" disabled={addNote.isPending || note.trim() === ''} className={`${primaryButton} mt-2`}>
                <MessageSquarePlus size={16} aria-hidden="true" /> Add note
              </button>
            </form>
            <ol className="mt-5 space-y-3">
              {item.notes.map((entry) => (
                <li
                  key={entry.id}
                  className={entry.kind === 'STATUS' ? 'border-l-2 border-line pl-3 text-xs text-muted' : 'rounded-xl bg-canvas p-3'}
                >
                  <p className={entry.kind === 'STATUS' ? '' : 'whitespace-pre-wrap text-sm text-ink'}>{entry.text}</p>
                  <p className="mt-1 text-xs text-muted">
                    {entry.author ? `${entry.author} · ` : ''}
                    {new Date(entry.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      {admitting && <AdmitForm application={item} onClose={() => setAdmitting(false)} />}
    </div>
  );
}

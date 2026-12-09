import { useQuery } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { apiGet } from '../../api/client';
import { welcomeUrl } from '../../config/portals';
import {
  admissionStatusForParents,
  admissionStatusLabels,
  myApplicationListResponseSchema,
  type AdmissionStatus,
  type MyApplication,
} from '../../contracts';

const card = 'rounded-2xl border border-line bg-white';

const STEPS: { label: string; reached: AdmissionStatus[] }[] = [
  { label: 'Applied', reached: ['NEW', 'CONTACTED', 'ASSESSMENT', 'ADMITTED', 'NOT_ADMITTED'] },
  { label: 'Contacted', reached: ['CONTACTED', 'ASSESSMENT', 'ADMITTED', 'NOT_ADMITTED'] },
  { label: 'Test / visit', reached: ['ASSESSMENT', 'ADMITTED', 'NOT_ADMITTED'] },
  { label: 'Decision', reached: ['ADMITTED', 'NOT_ADMITTED'] },
];

const finalTone: Partial<Record<AdmissionStatus, string>> = {
  ADMITTED: 'bg-success-soft text-success',
  NOT_ADMITTED: 'bg-danger-soft text-danger',
  WITHDRAWN: 'bg-canvas text-muted',
};

/** Where an application stands, as a row of steps. */
function Progress({ status }: { status: AdmissionStatus }) {
  if (status === 'WITHDRAWN') return null;
  return (
    <ol className="mt-4 grid grid-cols-4 gap-2" aria-label="Progress">
      {STEPS.map((step, index) => {
        const done = step.reached.includes(status);
        const last = index === STEPS.length - 1;
        const refused = last && status === 'NOT_ADMITTED';
        return (
          <li key={step.label} className="flex flex-col items-center gap-1.5 text-center">
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${
                refused ? 'bg-danger text-white' : done ? 'bg-primary text-white' : 'bg-canvas text-muted'
              }`}
            >
              {refused ? <X size={15} aria-hidden="true" /> : done ? <Check size={15} aria-hidden="true" /> : index + 1}
            </span>
            <span className={`text-xs ${done ? 'font-medium text-ink' : 'text-muted'}`}>
              {step.label}
              <span className="sr-only">{done ? ' (done)' : ' (to come)'}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ApplicationCard({ item }: { item: MyApplication }) {
  return (
    <li className={`${card} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">{item.studentName}</h2>
          <p className="mt-0.5 text-sm text-muted">
            {item.programme} · {item.grade} · applied {new Date(item.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${finalTone[item.status] ?? 'bg-primary-soft text-primary-strong'}`}>
          {admissionStatusLabels[item.status]}
        </span>
      </div>
      <Progress status={item.status} />
      <p className="mt-4 rounded-xl bg-canvas px-4 py-3 text-sm text-ink">{admissionStatusForParents[item.status]}</p>
    </li>
  );
}

/** The parent's own admission applications and where each one stands. */
export function AdmissionPage() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-applications'],
    queryFn: ({ signal }) => apiGet('/guardian/applications', myApplicationListResponseSchema, { signal }),
    retry: false,
  });

  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        Your applications could not be loaded. Try again shortly.
      </p>
    );
  }
  const items = data.data;
  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary p-6 text-white">
        <h2 className="text-xl font-semibold">Admission</h2>
        <p className="mt-1 max-w-2xl text-sm">
          Where each application stands. The academy will also contact you by phone or email.
        </p>
      </section>
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <h2 className="text-lg font-semibold text-ink">No applications</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">Applications you send from the academy website appear here.</p>
          <a
            href={`${welcomeUrl}/admission`}
            className="mt-5 inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong"
          >
            Apply for admission
          </a>
        </div>
      ) : (
        <ul className="grid gap-5 lg:grid-cols-2">
          {items.map((item) => (
            <ApplicationCard key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}

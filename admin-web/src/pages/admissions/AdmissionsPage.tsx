// Admissions pipeline page: every application by stage, with search and paging.
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, FileCog, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiGet } from '../../api/client';
import { listEverything } from '../../api/resources';
import { ExportButton } from '../../components/ExportButton';
import { card, primaryIconButton, smallButton } from '../../components/styles';
import { useMediaQuery, WIDE } from '../../components/useMediaQuery';
import { welcomeUrl } from '../../config/portals';
import {
  admissionListResponseSchema,
  admissionSummarySchema,
  admissionStatusLabels,
  type AdmissionStatus,
} from '../../contracts';
import { errorText } from '../../lib/errors';
import { ApplicationCards, ApplicationTable } from './ApplicationRows';
import { today } from './format';
import { StageFilter } from './StageFilter';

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

  const rowsProps = {
    rows,
    showEmpty: (list.isPending || rows.length === 0) && !list.isError,
    loading: list.isPending,
    filtered: Boolean(query || status),
    due,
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
          <Link to="/admissions/form" className={smallButton}>
            <FileCog size={14} aria-hidden="true" /> Application form
          </Link>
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

      <StageFilter counts={counts} total={total} status={status} onChoose={chooseStage} />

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
          <button type="submit" className={primaryIconButton}>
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

        {wide && <ApplicationTable {...rowsProps} />}
        {!wide && <ApplicationCards {...rowsProps} />}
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

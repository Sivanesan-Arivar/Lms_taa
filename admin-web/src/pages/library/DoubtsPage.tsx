// Doubts students asked on lessons. Counters at the top, filters by status, class, course and
// "my classes", a search, and one card per doubt with the student, class, lesson, waiting
// time and the answer box. "Send & next" moves straight to the next waiting doubt.
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Hourglass, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiGet } from '../../api/client';
import { useClasses } from '../../api/queries';
import { listAll } from '../../api/resources';
import { card, inlineInputClass } from '../../components/styles';
import { courseSchema, doubtListResponseSchema, doubtSchema } from '../../contracts';
import { errorText } from '../../lib/errors';
import { DoubtCard } from './DoubtCard';
import { doubtsPath, waitingFor, type DoubtFilters, type DoubtStatus } from './doubtFilters';

const TABS: { value: DoubtStatus; label: string }[] = [
  { value: 'open', label: 'Waiting' },
  { value: 'answered', label: 'Answered' },
  { value: 'all', label: 'All' },
];

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** How many doubts match the filters with the given status (one tiny request). */
function useCount(filters: DoubtFilters, status: 'open' | 'answered') {
  const path = doubtsPath({ ...filters, status });
  return useQuery({
    queryKey: ['doubts', 'count', path],
    queryFn: ({ signal }) => apiGet(`${path}${path.includes('?') ? '&' : '?'}pageSize=1`, doubtListResponseSchema, { signal }),
    retry: false,
  });
}

export function DoubtsPage() {
  const now = useNow();
  const classes = useClasses().data?.rows ?? [];
  const courses = useQuery({ queryKey: ['courses'], queryFn: ({ signal }) => listAll('/courses', courseSchema, signal), retry: false }).data?.rows ?? [];
  const [filters, setFilters] = useState<DoubtFilters>({ status: 'open', classId: '', courseId: '', search: '', mine: false });
  const set = (change: Partial<DoubtFilters>) => setFilters((current) => ({ ...current, ...change }));

  const list = useQuery({
    queryKey: ['doubts', doubtsPath(filters)],
    queryFn: ({ signal }) => listAll(doubtsPath(filters), doubtSchema, signal),
    retry: false,
  });
  const open = useCount(filters, 'open');
  const answered = useCount(filters, 'answered');
  const rows = list.data?.rows ?? [];
  const oldestOpen = filters.status === 'open' ? rows[0] : undefined;

  // "Send & next": once the answered doubt leaves the list, focus the one now in its place.
  const answerBoxes = useRef<(HTMLTextAreaElement | null)[]>([]);
  const [focusNext, setFocusNext] = useState<number | null>(null);
  useEffect(() => {
    if (focusNext === null || list.isFetching) return;
    const box = answerBoxes.current[Math.min(focusNext, rows.length - 1)];
    box?.focus();
    box?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setFocusNext(null);
  }, [focusNext, list.isFetching, rows.length]);

  return (
    <div className="space-y-4">
      <section className={`${card} p-5`}>
        <h2 className="text-base font-semibold text-ink">Doubts</h2>
        <p className="mt-1 text-sm text-muted">
          Questions students asked under lessons. Answer the oldest first; every student of that lesson sees the answer, without the asker's name.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-xl bg-danger-soft/60 p-4">
            <Hourglass size={22} aria-hidden="true" className="text-danger" />
            <div>
              <p className="text-2xl font-bold text-ink">{open.data?.meta.total ?? '…'}</p>
              <p className="text-xs text-muted">
                Waiting for an answer
                {oldestOpen ? ` · oldest ${waitingFor(oldestOpen.askedAt, now).text}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-success-soft/60 p-4">
            <CheckCircle2 size={22} aria-hidden="true" className="text-success" />
            <div>
              <p className="text-2xl font-bold text-ink">{answered.data?.meta.total ?? '…'}</p>
              <p className="text-xs text-muted">Answered</p>
            </div>
          </div>
        </div>
      </section>

      <section className={`${card} flex flex-wrap items-center gap-3 p-4`} aria-label="Filters">
        <div role="tablist" aria-label="Status" className="flex gap-1 rounded-lg bg-canvas p-1">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={filters.status === tab.value}
              onClick={() => set({ status: tab.value })}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${filters.status === tab.value ? 'bg-white text-primary-strong shadow-sm' : 'text-muted hover:text-ink'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={filters.mine} onChange={(event) => set({ mine: event.target.checked })} />
          Only my classes
        </label>
        <select aria-label="Class" value={filters.classId} onChange={(event) => set({ classId: event.target.value })} className={inlineInputClass}>
          <option value="">All classes</option>
          {classes.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </select>
        <select aria-label="Course" value={filters.courseId} onChange={(event) => set({ courseId: event.target.value })} className={inlineInputClass}>
          <option value="">All courses</option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.title}
            </option>
          ))}
        </select>
        <label className="relative min-w-52 flex-1">
          <span className="sr-only">Search doubts</span>
          <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" value={filters.search} onChange={(event) => set({ search: event.target.value })} placeholder="Search a question or student…" className={`${inlineInputClass} w-full pl-9`} />
        </label>
      </section>

      {list.isPending && <p className="text-sm text-muted">Loading…</p>}
      {list.isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(list.error)}
        </p>
      )}
      {list.isSuccess && rows.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center text-sm text-muted">
          {filters.status === 'open' ? 'No doubts waiting. Well done!' : 'No doubts match these filters.'}
        </p>
      )}
      <ul className="space-y-3">
        {rows.map((doubt, index) => (
          <DoubtCard
            key={doubt.id}
            ref={(element) => {
              answerBoxes.current[index] = element;
            }}
            doubt={doubt}
            now={now}
            onAnswered={() => setFocusNext(index)}
          />
        ))}
      </ul>
      {list.data && list.data.total > rows.length && (
        <p className="text-xs text-muted">
          Showing the first {rows.length} of {list.data.total}. Use the filters to narrow the list.
        </p>
      )}
    </div>
  );
}

// Assessment editor panel: each student's attempt and its marking status.
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiGet } from '../../api/client';
import { Pill } from '../../components/Pill';
import { smallButton } from '../../components/styles';
import { attemptSummaryListResponseSchema } from '../../contracts';
import { formatWhen } from '../../lib/dates';

export function AttemptList({ assessmentId }: { assessmentId: string }) {
  const { data, isPending } = useQuery({
    queryKey: ['assessment', assessmentId, 'attempts'],
    queryFn: ({ signal }) => apiGet(`/assessments/${assessmentId}/attempts`, attemptSummaryListResponseSchema, { signal }),
    retry: false,
  });
  const attempts = data?.data ?? [];
  const label = { IN_PROGRESS: 'In progress', SUBMITTED: 'To mark', GRADED: 'Marked' } as const;

  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="assessment-attempts">
      <h2 id="assessment-attempts" className="text-base font-semibold text-ink">
        Students' work
      </h2>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {isPending && <li className="py-4 text-sm text-muted">Loading…</li>}
        {!isPending && attempts.length === 0 && <li className="py-4 text-sm text-muted">Nobody has started yet.</li>}
        {attempts.map((attempt) => (
          <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="text-sm font-medium text-ink">{attempt.student.fullName}</p>
              <p className="text-xs text-muted">
                {attempt.submittedAt ? `Handed in ${formatWhen(attempt.submittedAt)}` : `Started ${formatWhen(attempt.startedAt)}`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {attempt.score !== null && (
                <span className="text-sm font-semibold text-ink">
                  {attempt.score} / {attempt.maxScore}
                </span>
              )}
              <Pill tone={attempt.status === 'GRADED' ? 'good' : attempt.status === 'SUBMITTED' ? 'warn' : 'quiet'}>
                {label[attempt.status]}
              </Pill>
              {attempt.status !== 'IN_PROGRESS' && (
                <Link to={`/attempts/${attempt.id}`} className={smallButton}>
                  {attempt.status === 'SUBMITTED' ? 'Mark' : 'View'}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

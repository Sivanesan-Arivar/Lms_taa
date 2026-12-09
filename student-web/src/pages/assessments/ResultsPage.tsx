// The "My results" page: attempts that have been handed in, with their marks.
import { Link } from 'react-router-dom';
import { Pill } from '../../components/Pill';
import { Failed, Loading } from '../../components/Status';
import { useMyAssessments } from './queries';

/** Work that has been handed in, with the mark once every answer is marked. */
export function ResultsPage() {
  const { data, isPending, isError } = useMyAssessments();
  if (isPending) return <Loading />;
  if (isError) return <Failed>Your results could not be loaded. Try again shortly.</Failed>;
  const taken = data.data.flatMap((item) =>
    item.attempt && item.attempt.status !== 'IN_PROGRESS' ? [{ title: item.title, attempt: item.attempt }] : [],
  );

  return (
    <section className="rounded-2xl border border-line bg-white" aria-labelledby="results">
      <div className="px-5 pt-5">
        <h2 id="results" className="text-base font-semibold text-ink">
          My results
        </h2>
        <p className="mt-1 text-sm text-muted">Marks appear once all of your answers have been marked.</p>
      </div>
      <ul className="mt-4 divide-y divide-line border-t border-line">
        {taken.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted">No results yet.</li>}
        {taken.map(({ title, attempt }) => (
          <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <Link to={`/assessments/attempt/${attempt.id}`} className="text-sm font-medium text-primary-strong hover:underline">
              {title}
            </Link>
            {attempt.status === 'GRADED' ? (
              <span className="text-sm font-semibold text-ink">
                {attempt.score} / {attempt.maxScore}
                <span className="ml-2 font-normal text-muted">
                  {attempt.maxScore > 0 ? Math.round(((attempt.score ?? 0) / attempt.maxScore) * 100) : 0}%
                </span>
              </span>
            ) : (
              <Pill tone="info">Waiting for marks</Pill>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

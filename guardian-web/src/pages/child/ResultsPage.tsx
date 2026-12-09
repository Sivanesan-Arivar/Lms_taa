// The child's exam and quiz results, and the topics they should revise.
import { ChildPage } from '../../components/ChildContext';
import { Empty } from '../../components/Empty';
import { Pill } from '../../components/Pill';
import type { Result } from '../../contracts';
import { card } from '../../lib/styles';
import { TopicsToRevise } from './TopicsToRevise';
import { formatWhen } from './status';

function ResultRow({ result }: { result: Result }) {
  const marked = result.status === 'GRADED' && result.score !== null;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
      <span>
        <span className="block text-sm font-medium text-ink">{result.title}</span>
        <span className="block text-xs text-muted">Handed in {formatWhen(result.submittedAt)}</span>
      </span>
      {marked ? (
        <span className="text-right">
          <span className="block text-base font-semibold text-ink">
            {result.score} / {result.maxScore}
          </span>
          {result.maxScore > 0 && (
            <span className="block text-xs text-muted">{Math.round(((result.score ?? 0) / result.maxScore) * 100)}%</span>
          )}
        </span>
      ) : (
        <Pill tone="info">Waiting to be marked</Pill>
      )}
    </li>
  );
}

export function ResultsPage() {
  return (
    <ChildPage>
      {(overview) => (
        <>
          <section className={card} aria-labelledby="results-title">
            <h2 id="results-title" className="px-5 pt-5 text-base font-semibold text-ink">
              Exams and quizzes
            </h2>
            {overview.results.length === 0 ? (
              <Empty>No exam or quiz has been handed in yet.</Empty>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {overview.results.map((result) => (
                  <ResultRow key={result.attemptId} result={result} />
                ))}
              </ul>
            )}
          </section>
          <TopicsToRevise childId={overview.student.membershipId} />
        </>
      )}
    </ChildPage>
  );
}

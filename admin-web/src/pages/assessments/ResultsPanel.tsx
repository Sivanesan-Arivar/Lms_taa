// Assessment editor panel: rank list, section scores and topic accuracy.
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiGet } from '../../api/client';
import { smallButton } from '../../components/styles';
import { assessmentResultsResponseSchema } from '../../contracts';
import { downloadCsv, fileSafe } from '../../lib/csv';
import { errorText } from '../../lib/errors';

/** Rank list, section scores and topic accuracy for a mock test, with an Excel export. */
export function ResultsPanel({ assessmentId }: { assessmentId: string }) {
  const { data, isPending, error } = useQuery({
    queryKey: ['assessment', assessmentId, 'results'],
    queryFn: ({ signal }) => apiGet(`/assessments/${assessmentId}/results`, assessmentResultsResponseSchema, { signal }),
    retry: false,
  });
  if (isPending) return null;
  if (error) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {errorText(error)}
      </p>
    );
  }
  const results = data.data;
  if (results.rows.length === 0) return null;
  const marked = results.rows.filter((row) => row.rank !== null).length;

  const exportResults = () =>
    downloadCsv(`${fileSafe(results.assessment.title)}-results`, [
      ['Rank', 'Student', 'Email', 'Score', 'Out of', 'Percentile', 'Correct', 'Wrong', 'Blank', ...results.sections, 'Status'],
      ...results.rows.map((row) => [
        row.rank,
        row.student.fullName,
        row.student.email,
        row.score,
        row.maxScore,
        row.percentile,
        row.correct,
        row.wrong,
        row.unanswered,
        ...row.sectionScores,
        row.status === 'GRADED' ? 'Marked' : 'To mark',
      ]),
    ]);

  return (
    <section className="rounded-2xl border border-line bg-white" aria-labelledby="assessment-results">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h2 id="assessment-results" className="text-base font-semibold text-ink">
            Results and ranks
          </h2>
          <p className="mt-1 text-sm text-muted">
            {marked} of {results.rows.length} marked · average {results.average ?? '–'} · highest {results.highest ?? '–'} of{' '}
            {results.assessment.maxScore}
          </p>
        </div>
        <button type="button" onClick={exportResults} className={smallButton}>
          Export to Excel
        </button>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Rank list</caption>
          <thead className="border-y border-line bg-canvas text-xs uppercase tracking-wide text-muted">
            <tr>
              <th scope="col" className="px-5 py-3 font-medium">Rank</th>
              <th scope="col" className="px-5 py-3 font-medium">Student</th>
              <th scope="col" className="px-5 py-3 font-medium">Score</th>
              <th scope="col" className="px-5 py-3 font-medium">Percentile</th>
              <th scope="col" className="px-5 py-3 font-medium">Right / wrong / blank</th>
              {results.sections.map((name) => (
                <th key={name} scope="col" className="px-5 py-3 font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {results.rows.map((row) => (
              <tr key={row.attemptId}>
                <td className="px-5 py-3 font-semibold text-ink">{row.rank ?? '–'}</td>
                <td className="px-5 py-3">
                  <Link to={`/attempts/${row.attemptId}`} className="font-medium text-primary-strong hover:underline">
                    {row.student.fullName}
                  </Link>
                  {row.status !== 'GRADED' && <span className="ml-2 text-xs text-danger">to mark</span>}
                </td>
                <td className="px-5 py-3 text-ink">
                  {row.score ?? '–'} / {row.maxScore}
                </td>
                <td className="px-5 py-3 text-ink">{row.percentile ?? '–'}</td>
                <td className="whitespace-nowrap px-5 py-3 text-ink">
                  <span className="text-success">{row.correct}</span> / <span className="text-danger">{row.wrong}</span> /{' '}
                  <span className="text-muted">{row.unanswered}</span>
                </td>
                {row.sectionScores.map((score, index) => (
                  <td key={results.sections[index]} className="px-5 py-3 text-ink">
                    {score}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {results.topics.length > 0 && (
        <div className="border-t border-line p-5">
          <h3 className="text-sm font-semibold text-ink">Topics, weakest first</h3>
          <p className="mt-0.5 text-xs text-muted">Share of attempted answers that were right, across the class.</p>
          <ul className="mt-3 space-y-2.5">
            {results.topics.map((topic) => (
              <li key={`${topic.subject}-${topic.name}`} className="grid grid-cols-[minmax(0,12rem)_1fr_3rem] items-center gap-3 text-sm">
                <span className="truncate text-ink" title={`${topic.name} · ${topic.subject}`}>
                  {topic.name} <span className="text-xs text-muted">· {topic.subject}</span>
                </span>
                <span className="progress-track" aria-hidden="true">
                  <span
                    className="progress-fill block"
                    style={{
                      width: `${topic.accuracy}%`,
                      backgroundColor: topic.accuracy < 40 ? 'var(--color-danger)' : topic.accuracy < 70 ? 'var(--color-star)' : 'var(--color-success)',
                    }}
                  />
                </span>
                <span className="text-right font-medium text-ink">{topic.accuracy}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

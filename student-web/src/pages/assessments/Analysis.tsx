// The "How you did" panel of a marked attempt.
import type { AttemptAnalysis } from '../../contracts';

/** Rank, percentile, sections and topics of a marked attempt. */
export function Analysis({ analysis }: { analysis: AttemptAnalysis }) {
  const tiles: [string, string | number, string][] = [
    ['Rank', `${analysis.rank} of ${analysis.outOf}`, 'text-primary-strong'],
    ['Percentile', analysis.percentile, 'text-primary-strong'],
    ['Right', analysis.correct, 'text-success'],
    ['Wrong', analysis.wrong, 'text-danger'],
    ['Left blank', analysis.unanswered, 'text-muted'],
  ];
  return (
    <section aria-label="Your analysis" className="space-y-4 rounded-2xl border border-line bg-white p-5">
      <h3 className="text-base font-semibold text-ink">How you did</h3>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {tiles.map(([label, value, tone]) => (
          <div key={label} className="rounded-xl bg-canvas p-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className={`mt-0.5 text-xl font-semibold ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>
      {analysis.sections.length > 1 && (
        <div>
          <h4 className="text-sm font-semibold text-ink">By subject</h4>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">
            {analysis.sections.map((section) => (
              <li key={section.name} className="rounded-xl border border-line p-3 text-sm">
                <span className="font-medium text-ink">{section.name}</span>
                <span className="mt-0.5 block text-ink">
                  {section.score} / {section.maxScore}
                </span>
                <span className="text-xs text-muted">
                  {section.correct} right · {section.wrong} wrong · {section.unanswered} blank
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {analysis.topics.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-ink">Topics to work on first</h4>
          <ul className="mt-2 divide-y divide-line">
            {analysis.topics.slice(0, 8).map((topic) => (
              <li key={`${topic.subject}-${topic.name}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium text-ink">{topic.name}</span>{' '}
                  <span className="text-xs text-muted">· {topic.subject}</span>
                </span>
                <span className={`shrink-0 font-semibold ${topic.score < 0 ? 'text-danger' : 'text-ink'}`}>
                  {topic.score} / {topic.maxScore}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

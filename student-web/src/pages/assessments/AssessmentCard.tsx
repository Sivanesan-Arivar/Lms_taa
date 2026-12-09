// One quiz or examination in the list, with the button to start, continue or review it.
import { Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Pill } from '../../components/Pill';
import type { MyAssessment } from '../../contracts';
import { primaryButton } from '../../lib/styles';
import { formatWhen, quietButton, statusOf } from './helpers';

interface AssessmentCardProps {
  item: MyAssessment;
  starting: boolean;
  onStart: (assessmentId: string) => void;
}

export function AssessmentCard({ item, starting, onStart }: AssessmentCardProps) {
  const status = statusOf(item);
  const opens = formatWhen(item.opensAt);
  const closes = formatWhen(item.closesAt);
  return (
    <li className="flex flex-col rounded-2xl border border-line bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">{item.title}</h2>
        <Pill tone={status.tone}>{status.label}</Pill>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
        <Clock size={15} aria-hidden="true" /> {item.durationMinutes} minutes · {item.questionCount} question
        {item.questionCount === 1 ? '' : 's'} · {item.totalPoints} points
      </p>
      {(opens || closes) && (
        <p className="mt-1 text-xs text-muted">
          {opens && `Opens ${opens}`}
          {opens && closes && ' · '}
          {closes && `Closes ${closes}`}
        </p>
      )}
      {item.attempt?.status === 'GRADED' && (
        <p className="mt-3 text-2xl font-semibold text-ink">
          {item.attempt.score} <span className="text-base font-normal text-muted">/ {item.attempt.maxScore}</span>
        </p>
      )}
      <div className="mt-auto pt-4">
        {item.attempt ? (
          <Link
            to={`/assessments/attempt/${item.attempt.id}`}
            className={`${item.attempt.status === 'IN_PROGRESS' ? primaryButton : quietButton} inline-block`}
          >
            {item.attempt.status === 'IN_PROGRESS'
              ? 'Continue'
              : item.attempt.status === 'GRADED'
                ? 'See my answers'
                : 'See what I handed in'}
          </Link>
        ) : item.state === 'OPEN' ? (
          <button
            type="button"
            disabled={starting}
            onClick={() => onStart(item.id)}
            aria-label={`Start ${item.title}`}
            className={primaryButton}
          >
            Start · the clock begins now
          </button>
        ) : null}
      </div>
    </li>
  );
}

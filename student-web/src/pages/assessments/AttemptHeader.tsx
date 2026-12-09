// The sticky bar above an attempt: title, the clock and "Hand in" while sitting, the mark afterwards.
import { Clock } from 'lucide-react';
import { Pill } from '../../components/Pill';
import type { Attempt } from '../../contracts';
import { primaryButton } from '../../lib/styles';
import { formatClock, quietButton } from './helpers';

interface AttemptHeaderProps {
  attempt: Attempt;
  secondsLeft: number | null;
  handingIn: boolean;
  onHandIn: () => void;
  /** Whether "Hand in" has been pressed once and is waiting to be confirmed. */
  confirming: boolean;
  setConfirming: (confirming: boolean) => void;
}

export function AttemptHeader(props: AttemptHeaderProps) {
  const { attempt, secondsLeft, handingIn, onHandIn, confirming, setConfirming } = props;
  const urgent = secondsLeft !== null && secondsLeft <= 60;

  return (
    <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white px-5 py-4 shadow-sm">
      <div className="min-w-0">
        <h2 className="truncate text-lg font-semibold text-ink">{attempt.assessment.title}</h2>
        <p className="text-xs text-muted">
          {attempt.questions.length} question{attempt.questions.length === 1 ? '' : 's'} · {attempt.maxScore} points
        </p>
      </div>
      {attempt.status === 'IN_PROGRESS' && secondsLeft !== null ? (
        <div className="flex items-center gap-4">
          <p
            role="timer"
            aria-label="Time left"
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-lg font-semibold tabular-nums ${
              urgent ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-primary-strong'
            }`}
          >
            <Clock size={18} aria-hidden="true" /> {formatClock(secondsLeft)}
          </p>
          {confirming ? (
            <span className="flex items-center gap-2">
              <button type="button" disabled={handingIn} onClick={() => onHandIn()} className={primaryButton}>
                Yes, hand in
              </button>
              <button type="button" onClick={() => setConfirming(false)} className={quietButton}>
                Keep working
              </button>
            </span>
          ) : (
            <button type="button" disabled={handingIn} onClick={() => setConfirming(true)} className={primaryButton}>
              Hand in
            </button>
          )}
        </div>
      ) : attempt.status === 'GRADED' ? (
        <p className="text-right">
          <span className="block text-2xl font-semibold text-ink">
            {attempt.score} / {attempt.maxScore}
          </span>
          <span className="text-xs text-muted">Your mark</span>
        </p>
      ) : (
        <Pill tone="info">Handed in · waiting for marks</Pill>
      )}
    </header>
  );
}

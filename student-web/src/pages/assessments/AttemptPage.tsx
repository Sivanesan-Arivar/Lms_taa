// Sitting one attempt, or looking back at it once handed in.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { BackLink } from '../../components/BackLink';
import { Failed, Loading } from '../../components/Status';
import { errorText } from '../../lib/errors';
import { Analysis } from './Analysis';
import { AttemptHeader } from './AttemptHeader';
import { sectionsOf } from './helpers';
import { QuestionCard } from './QuestionCard';
import { QuestionPalette } from './QuestionPalette';
import { useAttempt, useSubmitAttempt } from './queries';
import { useSecondsLeft } from './useSecondsLeft';

export function AttemptPage() {
  const { id = '' } = useParams();
  const { data, isPending, error } = useAttempt(id);
  const attempt = data?.data;
  const secondsLeft = useSecondsLeft(attempt);
  const [confirming, setConfirming] = useState(false);
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const onAnswered = useCallback((questionId: string, value: boolean) => {
    setAnswered((current) => (current[questionId] === value ? current : { ...current, [questionId]: value }));
  }, []);

  const submit = useSubmitAttempt(id);
  const handIn = submit.mutate;

  // When the clock reaches zero the work is handed in without asking.
  const handedInAtZero = useRef(false);
  useEffect(() => {
    if (secondsLeft === 0 && !handedInAtZero.current) {
      handedInAtZero.current = true;
      handIn();
    }
  }, [secondsLeft, handIn]);

  const back = <BackLink to="/assessments">Exams &amp; quizzes</BackLink>;

  if (isPending) return <Loading />;
  if (error || !attempt) {
    return (
      <div className="space-y-4">
        {back}
        <Failed>
          {error instanceof ApiError && error.status === 404 ? 'This attempt is not available to you.' : errorText(error)}
        </Failed>
      </div>
    );
  }

  const open = attempt.status === 'IN_PROGRESS' && !submit.isPending;

  return (
    <div className="space-y-5">
      {attempt.status !== 'IN_PROGRESS' && back}

      <AttemptHeader
        attempt={attempt}
        secondsLeft={secondsLeft}
        handingIn={submit.isPending}
        onHandIn={handIn}
        confirming={confirming}
        setConfirming={setConfirming}
      />

      {submit.isError && <Failed>{errorText(submit.error)}</Failed>}
      {attempt.assessment.instructions && attempt.status === 'IN_PROGRESS' && (
        <p className="whitespace-pre-line rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-strong">
          {attempt.assessment.instructions}
        </p>
      )}

      {attempt.analysis && <Analysis analysis={attempt.analysis} />}

      {attempt.status === 'IN_PROGRESS' && <QuestionPalette questions={attempt.questions} answered={answered} />}

      {sectionsOf(attempt.questions).map((section) => (
        <section key={`${section.name}-${section.start}`} aria-label={section.name ?? 'Questions'} className="space-y-4">
          {section.name && (
            <h3 className="text-sm font-semibold uppercase tracking-wide text-primary-strong">
              {section.name} <span className="font-normal normal-case text-muted">· {section.questions.length} questions</span>
            </h3>
          )}
          <ol className="space-y-4">
            {section.questions.map((question, offset) => (
              <QuestionCard
                key={`${question.id}-${attempt.status}`}
                attemptId={attempt.id}
                question={question}
                index={section.start + offset}
                open={open}
                onAnswered={onAnswered}
              />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

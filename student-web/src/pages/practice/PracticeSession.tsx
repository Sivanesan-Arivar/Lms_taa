// One practice session: a question at a time, checked at once, then the score at the end.
import { Check, CheckCircle2, RotateCcw, X, XCircle } from 'lucide-react';
import { useState } from 'react';
import { QuestionImage } from '../../components/QuestionImage';
import type { PracticeAnswerResult, PracticeQuestion } from '../../contracts';
import { errorText } from '../../lib/errors';
import { card, primaryButton } from '../../lib/styles';
import { quietButton } from '../assessments/helpers';
import { numericText } from './practice';
import { useCheckAnswer } from './queries';

interface SessionProps {
  title: string;
  questions: PracticeQuestion[];
  restarting: boolean;
  onAgain: () => void;
  onBack: () => void;
}

function ChoiceOptions(props: {
  question: PracticeQuestion;
  selected: string[];
  result: PracticeAnswerResult | null;
  onChoose: (optionId: string, checked: boolean) => void;
}) {
  const { question, selected, result } = props;
  const multiple = question.type === 'MULTIPLE_CHOICE';
  return (
    <fieldset className="mt-4 space-y-2" disabled={result !== null}>
      <legend className="sr-only">{multiple ? 'Choose every correct answer' : 'Choose one answer'}</legend>
      {multiple && result === null && <p className="text-xs text-muted">Choose every answer that is correct.</p>}
      {question.options.map((option) => {
        const chosen = selected.includes(option.id);
        const right = result?.correctOptionIds.includes(option.id) ?? false;
        const tone = result
          ? right
            ? 'border-success bg-success-soft'
            : chosen
              ? 'border-danger bg-danger-soft'
              : 'border-line'
          : chosen
            ? 'border-primary bg-primary-soft'
            : 'border-line';
        return (
          <label key={option.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm text-ink ${tone}`}>
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={`practice-${question.id}`}
              checked={chosen}
              onChange={(event) => props.onChoose(option.id, event.target.checked)}
            />
            <span className="flex-1">{option.text}</span>
            {result && right && <Check size={16} aria-label="Correct answer" className="text-success" />}
            {result && chosen && !right && <X size={16} aria-label="Your answer, not correct" className="text-danger" />}
          </label>
        );
      })}
    </fieldset>
  );
}

export function PracticeSession({ title, questions, restarting, onAgain, onBack }: SessionProps) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [result, setResult] = useState<PracticeAnswerResult | null>(null);
  const [right, setRight] = useState(0);
  const [finished, setFinished] = useState(false);
  const check = useCheckAnswer();

  if (finished) {
    return (
      <section className={`${card} p-6 text-center`} aria-labelledby="practice-done">
        <h3 id="practice-done" className="text-lg font-semibold text-ink">
          Practice finished
        </h3>
        <p className="mt-1 text-sm text-muted">{title}</p>
        <p className="mt-4 text-3xl font-semibold text-ink" aria-label="Your score">
          {right} / {questions.length}
        </p>
        <p className="mt-1 text-sm text-muted">answered correctly</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={onAgain} disabled={restarting} className={`${primaryButton} inline-flex items-center gap-2`}>
            <RotateCcw size={16} aria-hidden="true" /> {restarting ? 'Starting…' : 'Practise again'}
          </button>
          <button type="button" onClick={onBack} className={quietButton}>
            Back to topics
          </button>
        </div>
      </section>
    );
  }

  const question = questions[index]!;
  const numeric = question.type === 'NUMERIC';
  const ready = numeric ? text.trim() !== '' : selected.length > 0;
  const last = index === questions.length - 1;

  function choose(optionId: string, checked: boolean) {
    setSelected(
      question.type === 'MULTIPLE_CHOICE'
        ? checked
          ? [...selected, optionId]
          : selected.filter((id) => id !== optionId)
        : [optionId],
    );
  }

  function submit() {
    check.mutate(numeric ? { questionId: question.id, text: text.trim() } : { questionId: question.id, selected }, {
      onSuccess: (response) => {
        setResult(response.data);
        if (response.data.correct) setRight((count) => count + 1);
      },
    });
  }

  function next() {
    if (last) {
      setFinished(true);
      return;
    }
    setIndex(index + 1);
    setSelected([]);
    setText('');
    setResult(null);
    check.reset();
  }

  return (
    <section className={`${card} p-5`} aria-label="Practice question">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-muted">
          Question {index + 1} of {questions.length}
          {question.topic ? ` · ${question.topic}` : ''}
        </p>
        <button type="button" onClick={onBack} className="text-xs font-medium text-primary-strong hover:underline">
          Stop practising
        </button>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-canvas" aria-hidden="true">
        <div className="h-full rounded-full bg-primary" style={{ width: `${(index / questions.length) * 100}%` }} />
      </div>

      <p className="mt-4 whitespace-pre-wrap text-sm font-medium text-ink">{question.text}</p>
      <QuestionImage image={question.image} />

      {numeric ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="text-sm text-ink">
            <span className="sr-only">Your answer</span>
            <input
              inputMode="decimal"
              maxLength={40}
              disabled={result !== null}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && ready && !result && !check.isPending) submit();
              }}
              placeholder="Type a number"
              className="w-48 rounded-lg border border-line px-3 py-2 text-sm tabular-nums disabled:bg-canvas"
            />
          </label>
          {result && !result.correct && (
            <span className="text-sm text-ink">
              Correct answer:{' '}
              <span className="font-semibold text-success">{numericText(result.numericAnswer, result.tolerance)}</span>
            </span>
          )}
        </div>
      ) : (
        <ChoiceOptions question={question} selected={selected} result={result} onChoose={choose} />
      )}

      {result && (
        <p
          role="status"
          className={`mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${result.correct ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}
        >
          {result.correct ? <CheckCircle2 size={18} aria-hidden="true" /> : <XCircle size={18} aria-hidden="true" />}
          {result.correct ? 'Right!' : 'Not quite.'}
          {numeric && result.correct && result.numericAnswer !== null && (
            <span className="font-normal text-ink">The answer is {numericText(result.numericAnswer, result.tolerance)}.</span>
          )}
        </p>
      )}
      {check.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {errorText(check.error)}
        </p>
      )}

      <div className="mt-5 flex justify-end">
        {result ? (
          <button type="button" onClick={next} className={primaryButton}>
            {last ? 'See my score' : 'Next'}
          </button>
        ) : (
          <button type="button" onClick={submit} disabled={!ready || check.isPending} className={primaryButton}>
            {check.isPending ? 'Checking…' : 'Check'}
          </button>
        )}
      </div>
    </section>
  );
}

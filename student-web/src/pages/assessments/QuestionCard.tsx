// One question of an attempt: its answer, saving as the student works, and the marks once revealed.
import { useEffect, useRef, useState } from 'react';
import { QuestionImage } from '../../components/QuestionImage';
import type { AttemptQuestion } from '../../contracts';
import { errorText } from '../../lib/errors';
import { ChoiceAnswer, NumericAnswer, TextAnswer } from './AnswerInputs';
import { isAnswered, isWritten, marking } from './helpers';
import { useSaveAnswer } from './queries';

interface QuestionCardProps {
  attemptId: string;
  question: AttemptQuestion;
  index: number;
  open: boolean;
  onAnswered: (questionId: string, answered: boolean) => void;
}

export function QuestionCard(props: QuestionCardProps) {
  const { question, open, onAnswered } = props;
  const [selected, setSelected] = useState<string[]>(question.response?.selected ?? []);
  const [text, setText] = useState(question.response?.text ?? '');
  const save = useSaveAnswer(props.attemptId, question.id);

  function choose(optionId: string, checked: boolean) {
    const next =
      question.type === 'MULTIPLE_CHOICE'
        ? checked
          ? [...selected, optionId]
          : selected.filter((id) => id !== optionId)
        : [optionId];
    setSelected(next);
    save.mutate({ selected: next });
  }

  // Negative marking makes a blank answer safer than a guess, so a choice can be taken back.
  function clear() {
    setSelected([]);
    save.mutate({ selected: [] });
  }

  const answered = isAnswered(question, selected, text);
  useEffect(() => {
    onAnswered(question.id, answered);
  }, [onAnswered, question.id, answered]);

  // Written answers are saved shortly after the student stops typing, so nothing is lost
  // if the time runs out mid-sentence.
  const savedText = useRef(question.response?.text ?? '');
  const saveText = save.mutate;
  useEffect(() => {
    if (!open || (question.type !== 'SHORT_TEXT' && question.type !== 'NUMERIC') || text === savedText.current) return;
    const timer = window.setTimeout(() => {
      savedText.current = text;
      saveText({ text });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [open, question.type, text, saveText]);

  const revealed = question.correct !== undefined;
  const number = props.index + 1;

  return (
    <li id={`question-${number}`} className="scroll-mt-28 rounded-2xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="min-w-0 flex-1 whitespace-pre-line text-sm font-medium text-ink">
          <span className="text-muted">{number}.</span> {question.text}
        </p>
        <span className="shrink-0 rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold text-ink" title="Marks for a right answer / taken off for a wrong one">
          {revealed && question.awarded !== null && question.awarded !== undefined ? (
            <span className={question.awarded < 0 ? 'text-danger' : question.awarded > 0 ? 'text-success' : 'text-muted'}>
              {question.awarded > 0 ? `+${question.awarded}` : question.awarded} ·{' '}
            </span>
          ) : null}
          {marking(question)}
        </span>
      </div>
      <QuestionImage image={question.image} />

      {question.type === 'NUMERIC' ? (
        <NumericAnswer question={question} number={number} open={open} revealed={revealed} text={text} onText={setText} />
      ) : question.type === 'SHORT_TEXT' ? (
        <TextAnswer number={number} open={open} text={text} onText={setText} />
      ) : (
        <ChoiceAnswer question={question} open={open} revealed={revealed} selected={selected} onChoose={choose} />
      )}

      {open && (
        <div className="mt-2 flex min-h-6 items-center justify-between gap-3">
          <p className="text-xs text-muted" aria-live="polite">
            {save.isPending ? 'Saving…' : save.isSuccess ? 'Saved' : ''}
          </p>
          {!isWritten(question) && selected.length > 0 && (
            <button type="button" onClick={clear} className="text-xs font-medium text-primary-strong hover:underline">
              Clear response
            </button>
          )}
        </div>
      )}
      {save.isError && (
        <p role="alert" className="mt-1 text-xs text-danger">
          Not saved: {errorText(save.error)}
        </p>
      )}
    </li>
  );
}

// The three ways of answering a question: a number, written text, or choosing options.
import { Check, X } from 'lucide-react';
import type { AttemptQuestion } from '../../contracts';

interface WrittenProps {
  question: AttemptQuestion;
  number: number;
  open: boolean;
  revealed: boolean;
  text: string;
  onText: (text: string) => void;
}

export function NumericAnswer({ question, number, open, revealed, text, onText }: WrittenProps) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <label className="text-sm text-ink">
        <span className="sr-only">Your answer to question {number}</span>
        <input
          inputMode="decimal"
          maxLength={40}
          disabled={!open}
          value={text}
          onChange={(event) => onText(event.target.value)}
          placeholder={open ? 'Type a number' : 'No answer given.'}
          className="w-48 rounded-lg border border-line px-3 py-2 text-sm tabular-nums disabled:bg-canvas"
        />
      </label>
      {revealed && question.numericAnswer !== null && question.numericAnswer !== undefined && (
        <span className="text-sm text-ink">
          Correct answer: <span className="font-semibold text-success">{question.numericAnswer}</span>
        </span>
      )}
    </div>
  );
}

export function TextAnswer({ number, open, text, onText }: Omit<WrittenProps, 'question' | 'revealed'>) {
  return (
    <label className="mt-3 block text-sm text-ink">
      <span className="sr-only">Your answer to question {number}</span>
      <textarea
        rows={4}
        maxLength={10000}
        disabled={!open}
        value={text}
        onChange={(event) => onText(event.target.value)}
        placeholder={open ? 'Write your answer here' : 'No answer given.'}
        className="w-full rounded-lg border border-line px-3 py-2 text-sm disabled:bg-canvas"
      />
    </label>
  );
}

interface ChoiceProps {
  question: AttemptQuestion;
  open: boolean;
  revealed: boolean;
  selected: string[];
  onChoose: (optionId: string, checked: boolean) => void;
}

export function ChoiceAnswer({ question, open, revealed, selected, onChoose }: ChoiceProps) {
  return (
    <fieldset className="mt-3 space-y-2" disabled={!open}>
      <legend className="sr-only">
        {question.type === 'MULTIPLE_CHOICE' ? 'Choose every correct answer' : 'Choose one answer'}
      </legend>
      {question.type === 'MULTIPLE_CHOICE' && open && (
        <p className="text-xs text-muted">Choose every answer that is correct.</p>
      )}
      {question.options.map((option) => {
        const chosen = selected.includes(option.id);
        const right = question.correct?.includes(option.id) ?? false;
        const tone = revealed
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
              type={question.type === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
              name={`question-${question.id}`}
              checked={chosen}
              onChange={(event) => onChoose(option.id, event.target.checked)}
            />
            <span className="flex-1">{option.text}</span>
            {revealed && right && <Check size={16} aria-label="Correct answer" className="text-success" />}
            {revealed && chosen && !right && <X size={16} aria-label="Your answer, not correct" className="text-danger" />}
          </label>
        );
      })}
    </fieldset>
  );
}

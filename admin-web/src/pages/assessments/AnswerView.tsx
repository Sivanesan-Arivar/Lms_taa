// A student's answer to one question, with right and chosen options highlighted.
import { Check, X } from 'lucide-react';
import type { AttemptQuestion } from '../../contracts';

export function AnswerView({ question }: { question: AttemptQuestion }) {
  if (question.type === 'SHORT_TEXT') {
    return (
      <p className="mt-2 whitespace-pre-line rounded-lg bg-canvas px-3 py-2 text-sm text-ink">
        {question.response?.text?.trim() || <span className="text-muted">No answer given.</span>}
      </p>
    );
  }
  const selected = question.response?.selected ?? [];
  return (
    <ul className="mt-2 space-y-1.5">
      {question.options.map((option) => {
        const right = question.correct?.includes(option.id) ?? false;
        const chosen = selected.includes(option.id);
        return (
          <li
            key={option.id}
            className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm ${
              right ? 'bg-success-soft text-success' : chosen ? 'bg-danger-soft text-danger' : 'bg-canvas text-ink'
            }`}
          >
            {right ? <Check size={14} aria-hidden="true" /> : chosen ? <X size={14} aria-hidden="true" /> : <span className="w-3.5" />}
            {option.text}
            {chosen && <span className="ml-auto text-xs font-medium">Student's answer</span>}
          </li>
        );
      })}
    </ul>
  );
}

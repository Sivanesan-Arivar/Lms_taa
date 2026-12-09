// Numbered shortcuts to every question of an attempt, marked when answered.
import type { AttemptQuestion } from '../../contracts';

interface QuestionPaletteProps {
  questions: AttemptQuestion[];
  answered: Record<string, boolean>;
}

export function QuestionPalette({ questions, answered }: QuestionPaletteProps) {
  return (
    <nav aria-label="Question palette" className="rounded-2xl border border-line bg-white p-4">
      <p className="text-xs text-muted">
        {Object.values(answered).filter(Boolean).length} of {questions.length} answered. Tap a number to go to it.
      </p>
      <ol className="mt-3 flex flex-wrap gap-2">
        {questions.map((question, index) => (
          <li key={question.id}>
            <a
              href={`#question-${index + 1}`}
              aria-label={`Question ${index + 1}${answered[question.id] ? ', answered' : ', not answered'}`}
              className={`flex h-9 w-9 items-center justify-center rounded-lg text-sm font-semibold ${
                answered[question.id] ? 'bg-success text-white' : 'border border-line bg-white text-ink hover:border-primary'
              }`}
            >
              {index + 1}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

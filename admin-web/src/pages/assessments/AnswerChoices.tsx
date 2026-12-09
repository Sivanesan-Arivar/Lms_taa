// The answer-choices part of the question form: tick the right answer, edit or add choices.
import { Plus, X } from 'lucide-react';
import { smallButton } from '../../components/styles';
import type { QuestionType } from '../../contracts';

export function AnswerChoices(props: {
  type: QuestionType;
  options: string[];
  setOptions: (options: string[]) => void;
  correct: number[];
  toggleCorrect: (index: number) => void;
  removeOption: (index: number) => void;
}) {
  const { type, options, setOptions, correct, toggleCorrect, removeOption } = props;
  const isChoice = type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE';
  const choices = type === 'TRUE_FALSE' ? ['True', 'False'] : options;

  return (
    <fieldset className="mt-4">
      <legend className="text-sm font-medium text-ink">
        Answer choices{' '}
        <span className="font-normal text-muted">
          (tick {type === 'MULTIPLE_CHOICE' ? 'every correct answer' : 'the correct answer'})
        </span>
      </legend>
      <ul className="mt-2 space-y-2">
        {choices.map((choice, index) => (
          <li key={index} className="flex items-center gap-2">
            <input
              type={type === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
              name="correct-answer"
              checked={correct.includes(index)}
              onChange={() => toggleCorrect(index)}
              aria-label={`Choice ${index + 1} is correct`}
            />
            {isChoice ? (
              <>
                <input
                  required
                  maxLength={500}
                  value={choice}
                  onChange={(event) => setOptions(options.map((item, position) => (position === index ? event.target.value : item)))}
                  aria-label={`Choice ${index + 1}`}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={options.length <= 2}
                  onClick={() => removeOption(index)}
                  aria-label={`Remove choice ${index + 1}`}
                  className={smallButton}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </>
            ) : (
              <span className="text-sm text-ink">{choice}</span>
            )}
          </li>
        ))}
      </ul>
      {isChoice && options.length < 8 && (
        <button type="button" onClick={() => setOptions([...options, ''])} className={`${smallButton} mt-2`}>
          <Plus size={14} aria-hidden="true" /> Add a choice
        </button>
      )}
    </fieldset>
  );
}

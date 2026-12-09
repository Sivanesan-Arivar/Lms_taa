import { MAX_FORM_ANSWER, type AdmissionFormQuestion } from '../../contracts';
import { Field, Section, fieldClass } from './Field';

interface CustomQuestionsProps {
  questions: AdmissionFormQuestion[];
  answers: Record<string, string>;
  onChange: (id: string, value: string) => void;
}

/** The academy's own questions, each drawn by its type. Nothing is shown when there are none. */
export function CustomQuestions({ questions, answers, onChange }: CustomQuestionsProps) {
  if (questions.length === 0) return null;
  return (
    <Section title="A few more questions">
      {questions.map((question) => (
        <Field key={question.id} label={question.label} hint={question.help || undefined} optional={!question.required}>
          {(id) => <QuestionInput id={id} question={question} value={answers[question.id] ?? ''} onChange={(value) => onChange(question.id, value)} />}
        </Field>
      ))}
    </Section>
  );
}

function QuestionInput(props: { id: string; question: AdmissionFormQuestion; value: string; onChange: (value: string) => void }) {
  const { id, question, value, onChange } = props;
  const common = { id, required: question.required, value, className: fieldClass };
  switch (question.type) {
    case 'textarea':
      return <textarea {...common} rows={3} maxLength={MAX_FORM_ANSWER} onChange={(e) => onChange(e.target.value)} />;
    case 'select':
      return (
        <select {...common} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {question.options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      );
    case 'date':
      return <input {...common} type="date" onChange={(e) => onChange(e.target.value)} />;
    case 'number':
      return <input {...common} type="number" inputMode="decimal" step="any" onChange={(e) => onChange(e.target.value)} />;
    default:
      return <input {...common} type="text" maxLength={MAX_FORM_ANSWER} onChange={(e) => onChange(e.target.value)} />;
  }
}

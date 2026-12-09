// Assessment editor panel: order, remove, write or add questions from the bank.
import { useMutation } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { apiSend } from '../../api/client';
import { primaryButton, smallButton } from '../../components/styles';
import { questionTypeLabels, type AssessmentDetail } from '../../contracts';
import { errorText } from '../../lib/errors';
import { useAssessmentRefresh, useQuestions } from './hooks';
import { QuestionForm } from './QuestionForm';

export function QuestionPicker({ assessment }: { assessment: AssessmentDetail }) {
  const refresh = useAssessmentRefresh(assessment.id);
  const bank = useQuestions();
  const fixed = assessment.attemptCount > 0;
  const save = useMutation({
    mutationFn: (questionIds: string[]) => apiSend('PATCH', `/assessments/${assessment.id}`, { questionIds }),
    onSuccess: refresh,
  });
  const [writing, setWriting] = useState(false);
  const ids = assessment.questions.map((question) => question.id);
  const available = (bank.data?.rows ?? []).filter((question) => !ids.includes(question.id));

  function move(index: number, by: number) {
    const next = [...ids];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(index + by, 0, moved);
    save.mutate(next);
  }

  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="assessment-questions">
      <h2 id="assessment-questions" className="text-base font-semibold text-ink">
        Questions <span className="font-normal text-muted">· {assessment.totalPoints} points in total</span>
      </h2>
      {fixed && (
        <p className="mt-1 text-sm text-muted">Students have started this assessment, so its questions are fixed.</p>
      )}
      {save.isError && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      <ol className="mt-3 divide-y divide-line border-y border-line">
        {assessment.questions.length === 0 && <li className="py-4 text-sm text-muted">No questions added yet.</li>}
        {assessment.questions.map((question, index) => (
          <li key={question.id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-sm text-ink">
                <span className="text-muted">{index + 1}.</span> {question.text}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {questionTypeLabels[question.type]} · +{question.points}
                {question.negativePoints > 0 ? ` / −${question.negativePoints}` : ''}
              </p>
            </div>
            {!fixed && (
              <div className="flex shrink-0 gap-2">
                <button type="button" disabled={index === 0 || save.isPending} onClick={() => move(index, -1)} aria-label={`Move question ${index + 1} up`} className={smallButton}>
                  <ArrowUp size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={index === ids.length - 1 || save.isPending}
                  onClick={() => move(index, 1)}
                  aria-label={`Move question ${index + 1} down`}
                  className={smallButton}
                >
                  <ArrowDown size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={save.isPending}
                  onClick={() => save.mutate(ids.filter((id) => id !== question.id))}
                  aria-label={`Remove question ${index + 1}`}
                  className={smallButton}
                >
                  <X size={14} aria-hidden="true" /> Remove
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>

      {!fixed && (
        <div className="mt-4">
          {writing && (
            <QuestionForm
              title="Write a new question"
              saveLabel="Save and add to this assessment"
              onDone={() => setWriting(false)}
              onCreated={(question) => save.mutateAsync([...ids, question.id])}
            />
          )}
          {(
            <button type="button" onClick={() => setWriting(true)} className={`${primaryButton} inline-flex items-center gap-2`}>
              <Plus size={16} aria-hidden="true" /> Write a new question
            </button>
          )}
        </div>
      )}

      {!fixed && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-ink">Or add one from the question bank</h3>
          {available.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              {ids.length === 0 ? 'The question bank is empty.' : 'Every question in the bank is already here.'}
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {available.map((question) => (
                <li key={question.id} className="flex items-center justify-between gap-3 rounded-lg bg-canvas px-3 py-2">
                  <span className="min-w-0 truncate text-sm text-ink">{question.text}</span>
                  <button
                    type="button"
                    disabled={save.isPending}
                    onClick={() => save.mutate([...ids, question.id])}
                    aria-label={`Add question: ${question.text.slice(0, 60)}`}
                    className={smallButton}
                  >
                    <Plus size={14} aria-hidden="true" /> Add
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

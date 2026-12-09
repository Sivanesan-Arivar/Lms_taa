// Assessment editor panel: the questions in subject sections; order, remove, write or add from the bank.
import { useMutation } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Layers, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { apiSend } from '../../api/client';
import { primaryButton, smallButton } from '../../components/styles';
import { questionTypeLabels, type AssessmentDetail, type Question } from '../../contracts';
import { errorText } from '../../lib/errors';
import { useAssessmentRefresh, useQuestions } from './hooks';
import { QuestionForm } from './QuestionForm';
import { groupBySubject, insertBySubject, isSplit, sectionsOf, subjectName, subjectTotals } from './sections';

const ALL = '';

const questionCount = (count: number) => `${count} question${count === 1 ? '' : 's'}`;

export function QuestionPicker({ assessment }: { assessment: AssessmentDetail }) {
  const refresh = useAssessmentRefresh(assessment.id);
  const bank = useQuestions();
  const fixed = assessment.attemptCount > 0;
  const save = useMutation({
    mutationFn: (questionIds: string[]) => apiSend('PATCH', `/assessments/${assessment.id}`, { questionIds }),
    onSuccess: refresh,
  });
  const [writing, setWriting] = useState(false);
  const [subject, setSubject] = useState(ALL);
  const questions = assessment.questions;
  const ids = questions.map((question) => question.id);
  const sections = sectionsOf(questions);
  const available = (bank.data?.rows ?? []).filter((question) => !ids.includes(question.id));
  const bankSubjects = [...new Set(available.map(subjectName))].sort((a, b) => a.localeCompare(b));
  const chosen = subject === ALL ? bankSubjects : bankSubjects.filter((name) => name === subject);
  const add = (added: Question[]) => save.mutateAsync(insertBySubject(questions, added));

  function move(index: number, by: number) {
    const next = [...ids];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(index + by, 0, moved);
    save.mutate(next);
  }

  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="assessment-questions">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="assessment-questions" className="text-base font-semibold text-ink">
            Questions <span className="font-normal text-muted">· {assessment.totalPoints} points in total</span>
          </h2>
          <p className="mt-1 text-sm text-muted">
            Questions are kept together by subject. Students see each subject as its own section.
          </p>
        </div>
        {!fixed && isSplit(questions) && (
          <button
            type="button"
            disabled={save.isPending}
            onClick={() => save.mutate(groupBySubject(questions).map((question) => question.id))}
            className={`${smallButton} inline-flex items-center gap-1.5`}
          >
            <Layers size={14} aria-hidden="true" /> Group by subject
          </button>
        )}
      </div>
      {sections.length > 0 && (
        <ul aria-label="Marks by subject" className="mt-3 flex flex-wrap gap-2">
          {subjectTotals(questions).map((total) => (
            <li key={total.name} className="rounded-full bg-primary-soft px-3 py-1 text-xs text-primary">
              <span className="font-semibold">{total.name}</span> · {questionCount(total.count)} · {total.points} points
            </li>
          ))}
        </ul>
      )}
      {fixed && (
        <p className="mt-2 text-sm text-muted">Students have started this assessment, so its questions are fixed.</p>
      )}
      {save.isError && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}

      {questions.length === 0 && <p className="mt-3 border-y border-line py-4 text-sm text-muted">No questions added yet.</p>}
      {sections.map((section) => (
        <section key={`${section.name}-${section.start}`} aria-label={`${section.name} section`} className="mt-4">
          <h3 className="flex items-baseline justify-between gap-3 border-b border-line pb-1.5 text-sm font-semibold text-ink">
            {section.name}
            <span className="text-xs font-normal text-muted">
              {questionCount(section.questions.length)} · {section.points} points
            </span>
          </h3>
          <ol className="divide-y divide-line">
            {section.questions.map((question, offset) => {
              const index = section.start + offset;
              return (
                <li key={question.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm text-ink">
                      <span className="text-muted">{index + 1}.</span> {question.text}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {questionTypeLabels[question.type]} · +{question.points}
                      {question.negativePoints > 0 ? ` / −${question.negativePoints}` : ''}
                      {question.topic ? ` · ${question.topic}` : ''}
                    </p>
                  </div>
                  {!fixed && (
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        disabled={index === 0 || save.isPending}
                        onClick={() => move(index, -1)}
                        aria-label={`Move question ${index + 1} up`}
                        className={smallButton}
                      >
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
              );
            })}
          </ol>
        </section>
      ))}

      {!fixed && (
        <div className="mt-4">
          {writing && (
            <QuestionForm
              title="Write a new question"
              saveLabel="Save and add to this assessment"
              onDone={() => setWriting(false)}
              onCreated={(question) => add([question])}
            />
          )}
          <button type="button" onClick={() => setWriting(true)} className={`${primaryButton} inline-flex items-center gap-2`}>
            <Plus size={16} aria-hidden="true" /> Write a new question
          </button>
        </div>
      )}

      {!fixed && (
        <div className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-ink">Or add from the question bank, subject by subject</h3>
            {bankSubjects.length > 1 && (
              <label className="flex items-center gap-2 text-sm text-muted">
                Subject
                <select
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm text-ink"
                >
                  <option value={ALL}>All subjects</option>
                  {bankSubjects.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {available.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              {ids.length === 0 ? 'The question bank is empty.' : 'Every question in the bank is already here.'}
            </p>
          ) : (
            chosen.map((name) => {
              const rows = available.filter((question) => subjectName(question) === name);
              return (
                <section key={name} aria-label={`Bank: ${name}`} className="mt-3">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {name} · {questionCount(rows.length)}
                    </h4>
                    {rows.length > 1 && (
                      <button type="button" disabled={save.isPending} onClick={() => void add(rows)} className={smallButton}>
                        <Plus size={14} aria-hidden="true" /> Add all {rows.length} {name}
                      </button>
                    )}
                  </div>
                  <ul className="mt-2 space-y-2">
                    {rows.map((question) => (
                      <li key={question.id} className="flex items-center justify-between gap-3 rounded-lg bg-canvas px-3 py-2">
                        <span className="min-w-0 truncate text-sm text-ink">
                          {question.text}
                          {question.topic && <span className="text-xs text-muted"> · {question.topic}</span>}
                        </span>
                        <button
                          type="button"
                          disabled={save.isPending}
                          onClick={() => void add([question])}
                          aria-label={`Add question: ${question.text.slice(0, 60)}`}
                          className={smallButton}
                        >
                          <Plus size={14} aria-hidden="true" /> Add
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}

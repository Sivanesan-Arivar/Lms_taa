// Question bank page: every question, with add, edit, delete and import from Excel.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Dumbbell, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { apiSend, apiUrl } from '../../api/client';
import { ImportDialog, questionImport } from '../../components/ImportDialog';
import { primaryButton, smallButton } from '../../components/styles';
import { questionResponseSchema, questionTypeLabels, type Question } from '../../contracts';
import { errorText } from '../../lib/errors';
import { useQuestions } from './hooks';
import { QuestionForm } from './QuestionForm';

export function QuestionBankPage() {
  const queryClient = useQueryClient();
  const [importing, setImporting] = useState(false);
  const list = useQuestions();
  const [editing, setEditing] = useState<Question | 'new' | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => apiSend('DELETE', `/questions/${id}`, undefined),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['questions'] }),
  });
  // Allowed even while a published test uses the question, to open past papers for practice.
  const practise = useMutation({
    mutationFn: (question: Question) =>
      apiSend('PUT', `/questions/${question.id}/practice`, { practice: !question.practice }, questionResponseSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['questions'] }),
  });
  const rows = list.data?.rows ?? [];

  return (
    <section className="rounded-2xl border border-line bg-white pb-2" aria-labelledby="question-bank">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h2 id="question-bank" className="text-base font-semibold text-ink">
            Question bank
          </h2>
          <p className="mt-1 text-sm text-muted">
            Questions are written once here and reused in assessments. Questions marked for practice appear in the
            students' Practice page.
          </p>
        </div>
        <span className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setImporting(true)} className={`${smallButton} py-2`}>
            Import from Excel
          </button>
          <button type="button" onClick={() => setEditing('new')} className={`${primaryButton} inline-flex items-center gap-2`}>
            <Plus size={16} aria-hidden="true" /> Add question
          </button>
        </span>
      </div>

      {importing && <ImportDialog spec={questionImport} onClose={() => setImporting(false)} />}
      {editing !== null && (
        <QuestionForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? undefined : editing}
          onDone={() => setEditing(null)}
        />
      )}
      {(list.isError || remove.isError || practise.isError) && (
        <p role="alert" className="mx-5 mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(list.error ?? remove.error ?? practise.error)}
        </p>
      )}

      <ul className="mt-4 divide-y divide-line border-t border-line">
        {list.isPending && <li className="px-5 py-8 text-center text-sm text-muted">Loading…</li>}
        {!list.isPending && rows.length === 0 && (
          <li className="px-5 py-8 text-center text-sm text-muted">No questions yet. Add the first one.</li>
        )}
        {rows.map((question) => (
          <li key={question.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-line text-sm font-medium text-ink">{question.text}</p>
              {question.image && (
                <img
                  src={apiUrl(question.image)}
                  alt="Picture for this question"
                  loading="lazy"
                  className="mt-2 max-h-28 max-w-[14rem] rounded-lg border border-line bg-white object-contain"
                />
              )}
              <p className="mt-1 text-xs text-muted">
                {questionTypeLabels[question.type]} · +{question.points}
                {question.negativePoints > 0 ? ` / −${question.negativePoints}` : ''}
                {question.topic ? ` · ${question.topic}` : ''}
                {question.subject ? ` · ${question.subject.name}` : ''}
                {question.practice && (
                  <span className="ml-2 rounded-full bg-success-soft px-2 py-0.5 font-medium text-success">Practice</span>
                )}
              </p>
              {question.options.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {question.options.map((option) => (
                    <li
                      key={option.id}
                      className={`rounded-lg px-2.5 py-1 text-xs ${
                        question.correct.includes(option.id) ? 'bg-success-soft font-medium text-success' : 'bg-canvas text-muted'
                      }`}
                    >
                      {option.text}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {question.type !== 'SHORT_TEXT' && (
                <button
                  type="button"
                  disabled={practise.isPending}
                  onClick={() => practise.mutate(question)}
                  aria-pressed={question.practice}
                  aria-label={`${question.practice ? 'Close practice for' : 'Open for practice'}: ${question.text.slice(0, 60)}`}
                  className={smallButton}
                >
                  <Dumbbell size={14} aria-hidden="true" /> {question.practice ? 'Close practice' : 'Open for practice'}
                </button>
              )}
              {question.locked ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted" title="Used in a published assessment">
                  <Lock size={14} aria-hidden="true" /> In use
                </span>
              ) : (
                <>
                  <button type="button" onClick={() => setEditing(question)} className={smallButton}>
                    <Pencil size={14} aria-hidden="true" /> Edit
                  </button>
                  <button
                    type="button"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(question.id)}
                    aria-label={`Delete question: ${question.text.slice(0, 60)}`}
                    className={smallButton}
                  >
                    <Trash2 size={14} aria-hidden="true" /> Delete
                  </button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

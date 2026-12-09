// The academy administrator's editor for the website admission form: open or closed, wording,
// programme choices, optional built-in questions and the academy's own questions.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiGet, apiSend } from '../../api/client';
import { BackLink } from '../../components/BackLink';
import { card, inputClass, primaryButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { welcomeUrl } from '../../config/portals';
import {
  FORM_QUESTION_TYPES,
  FORM_QUESTION_TYPE_LABELS,
  MAX_FORM_QUESTIONS,
  admissionFormSettingsResponseSchema,
  type AdmissionFormQuestion,
  type AdmissionFormSettings,
  type FormQuestionType,
} from '../../contracts';
import { errorText } from '../../lib/errors';
import { blankQuestion, move, optionsFromText } from './formEditing';

/** Choices are edited as raw lines; blanks and repeats are dropped only when saving. */
const cleaned = (form: AdmissionFormSettings): AdmissionFormSettings => ({
  ...form,
  questions: form.questions.map((question) => ({ ...question, options: optionsFromText(question.options.join('\n')) })),
});

const ALWAYS_ASKED = ["Student's name", 'Class', 'Course', "Parent's name", 'Email (the parent sign-in)', 'Mobile number', 'Password', 'Consent to be contacted'];

function Toggle(props: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3">
      <input type="checkbox" className="mt-1" checked={props.checked} onChange={(event) => props.onChange(event.target.checked)} />
      <span>
        <span className="block text-sm font-medium text-ink">{props.label}</span>
        {props.hint && <span className="block text-xs text-muted">{props.hint}</span>}
      </span>
    </label>
  );
}

export function AdmissionFormEditor() {
  const queryClient = useQueryClient();
  const saved = useQuery({
    queryKey: ['admission-form'],
    queryFn: ({ signal }) => apiGet('/admissions/form/settings', admissionFormSettingsResponseSchema, { signal }),
    retry: false,
  });
  const [form, setForm] = useState<AdmissionFormSettings | null>(null);
  const [newProgramme, setNewProgramme] = useState('');
  useEffect(() => {
    if (saved.data && form === null) setForm(saved.data.data);
  }, [saved.data, form]);

  const save = useMutation({
    mutationFn: (settings: AdmissionFormSettings) =>
      apiSend('PUT', '/admissions/form/settings', settings, admissionFormSettingsResponseSchema),
    onSuccess: async (response) => {
      setForm(response.data);
      showToast('Admission form saved. The website shows it now.');
      await queryClient.invalidateQueries({ queryKey: ['admission-form'] });
    },
  });

  if (saved.isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {errorText(saved.error)}
      </p>
    );
  }
  if (!form) return <p className="text-sm text-muted">Loading…</p>;

  const dirty = JSON.stringify(form) !== JSON.stringify(saved.data?.data);
  const set = (change: Partial<AdmissionFormSettings>) => setForm({ ...form, ...change });
  const setQuestion = (index: number, change: Partial<AdmissionFormQuestion>) =>
    set({ questions: form.questions.map((question, i) => (i === index ? { ...question, ...change } : question)) });
  const addProgramme = () => {
    const name = newProgramme.trim();
    if (name && !form.programmes.includes(name)) set({ programmes: [...form.programmes, name] });
    setNewProgramme('');
  };

  return (
    <div className="space-y-5 pb-24">
      <BackLink to="/admissions">Admissions</BackLink>
      <section className={`${card} flex flex-wrap items-start justify-between gap-4 p-5`}>
        <div>
          <h2 className="text-base font-semibold text-ink">Application form</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            What families see on the website when they apply. Change the wording, the courses offered, and add your own questions.
          </p>
        </div>
        <a href={`${welcomeUrl}/admission`} target="_blank" rel="noreferrer" className={smallButton}>
          <ExternalLink size={14} aria-hidden="true" /> View on website
        </a>
      </section>

      <section className={`${card} space-y-4 p-5`} aria-label="Status and wording">
        <Toggle
          label="Taking applications"
          hint={form.open ? 'The form is open on the website.' : 'Closed: the website asks families to contact the academy.'}
          checked={form.open}
          onChange={(open) => set({ open })}
        />
        <label className="block text-sm font-medium text-ink">
          Title
          <input maxLength={120} value={form.title} onChange={(event) => set({ title: event.target.value })} className={inputClass} />
        </label>
        <label className="block text-sm font-medium text-ink">
          Introduction
          <textarea rows={3} maxLength={1000} value={form.intro} onChange={(event) => set({ intro: event.target.value })} className={inputClass} />
        </label>
        <label className="block text-sm font-medium text-ink">
          Message after sending
          <textarea rows={2} maxLength={500} value={form.successMessage} onChange={(event) => set({ successMessage: event.target.value })} className={inputClass} />
        </label>
      </section>

      <section className={`${card} p-5`} aria-labelledby="programmes-title">
        <h3 id="programmes-title" className="text-sm font-semibold text-ink">
          Courses offered
        </h3>
        <p className="mt-1 text-xs text-muted">Leave empty to offer the courses listed on the website. "Not sure yet" is always offered.</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {form.programmes.map((name, index) => (
            <li key={name} className="flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1 text-sm text-primary-strong">
              {name}
              <button type="button" aria-label={`Move ${name} earlier`} disabled={index === 0} onClick={() => set({ programmes: move(form.programmes, index, -1) })} className="disabled:opacity-30">
                <ArrowUp size={12} aria-hidden="true" className="-rotate-90" />
              </button>
              <button type="button" aria-label={`Remove ${name}`} onClick={() => set({ programmes: form.programmes.filter((item) => item !== name) })}>
                <Trash2 size={12} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={newProgramme}
            maxLength={80}
            onChange={(event) => setNewProgramme(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addProgramme();
              }
            }}
            placeholder="e.g. NEET Crash Course"
            aria-label="New course"
            className="min-w-60 flex-1 rounded-lg border border-line px-3 py-2 text-sm"
          />
          <button type="button" onClick={addProgramme} disabled={!newProgramme.trim() || form.programmes.length >= 30} className={smallButton}>
            <Plus size={14} aria-hidden="true" /> Add course
          </button>
        </div>
      </section>

      <section className={`${card} p-5`} aria-labelledby="builtin-title">
        <h3 id="builtin-title" className="text-sm font-semibold text-ink">
          Standard questions
        </h3>
        <p className="mt-1 text-xs text-muted">Always asked, because they create the parent's account: {ALWAYS_ASKED.join(', ')}.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Toggle label="Date of birth" checked={form.askDateOfBirth} onChange={(askDateOfBirth) => set({ askDateOfBirth })} />
          <Toggle label="Current school" checked={form.askCurrentSchool} onChange={(askCurrentSchool) => set({ askCurrentSchool })} />
          <Toggle label="Message from the family" checked={form.askMessage} onChange={(askMessage) => set({ askMessage })} />
        </div>
      </section>

      <section className={`${card} p-5`} aria-labelledby="questions-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id="questions-title" className="text-sm font-semibold text-ink">
              Your own questions
            </h3>
            <p className="mt-1 text-xs text-muted">
              Asked under "A few more questions". The answers appear on each application. Up to {MAX_FORM_QUESTIONS}.
            </p>
          </div>
          <button
            type="button"
            disabled={form.questions.length >= MAX_FORM_QUESTIONS}
            onClick={() => set({ questions: [...form.questions, blankQuestion(form.questions.map((question) => question.id))] })}
            className={smallButton}
          >
            <Plus size={14} aria-hidden="true" /> Add question
          </button>
        </div>

        {form.questions.length === 0 && (
          <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
            No questions of your own yet. For example: "Class 10 marks (%)" or "Preferred batch".
          </p>
        )}
        <ol className="mt-4 space-y-3">
          {form.questions.map((question, index) => (
            <li key={question.id} className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-start gap-3">
                <span className="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-strong">
                  {index + 1}
                </span>
                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[1fr_200px]">
                  <label className="block text-sm font-medium text-ink">
                    Question
                    <input required maxLength={120} value={question.label} onChange={(event) => setQuestion(index, { label: event.target.value })} className={inputClass} placeholder="e.g. Class 10 marks (%)" />
                  </label>
                  <label className="block text-sm font-medium text-ink">
                    Answer type
                    <select value={question.type} onChange={(event) => setQuestion(index, { type: event.target.value as FormQuestionType })} className={inputClass}>
                      {FORM_QUESTION_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {FORM_QUESTION_TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm font-medium text-ink sm:col-span-2">
                    Help text <span className="font-normal text-muted">(optional)</span>
                    <input maxLength={200} value={question.help} onChange={(event) => setQuestion(index, { help: event.target.value })} className={inputClass} />
                  </label>
                  {question.type === 'select' && (
                    <label className="block text-sm font-medium text-ink sm:col-span-2">
                      Choices, one per line
                      <textarea
                        rows={3}
                        value={question.options.join('\n')}
                        onChange={(event) => setQuestion(index, { options: event.target.value.split('\n') })}
                        className={inputClass}
                      />
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" checked={question.required} onChange={(event) => setQuestion(index, { required: event.target.checked })} /> Required
                  </label>
                </div>
                <div className="flex gap-1">
                  <button type="button" aria-label="Move up" disabled={index === 0} onClick={() => set({ questions: move(form.questions, index, -1) })} className={smallButton}>
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button type="button" aria-label="Move down" disabled={index === form.questions.length - 1} onClick={() => set({ questions: move(form.questions, index, 1) })} className={smallButton}>
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  <button type="button" aria-label={`Delete question ${index + 1}`} onClick={() => set({ questions: form.questions.filter((_, i) => i !== index) })} className={smallButton}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {(dirty || save.isError) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 py-3 shadow-lg backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <p className={`text-sm ${save.isError ? 'text-danger' : 'text-ink'}`} role={save.isError ? 'alert' : undefined}>
              {save.isError ? errorText(save.error) : 'You have unsaved changes.'}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => saved.data && setForm(saved.data.data)} disabled={save.isPending} className={smallButton}>
                Discard
              </button>
              <button type="button" onClick={() => save.mutate(cleaned(form))} disabled={save.isPending} className={primaryButton}>
                {save.isPending ? 'Saving…' : 'Save form'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

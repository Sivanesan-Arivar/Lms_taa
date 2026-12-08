import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowLeft, ArrowUp, Check, ClipboardCheck, Lock, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiGet, apiSend } from '../api/client';
import { listAll } from '../api/resources';
import { Modal, ModalActions } from '../components/Modal';
import { ResourceSection, smallButton } from '../components/ResourceSection';
import { SetupSteps } from '../components/SetupSteps';
import { showToast } from '../components/Toaster';
import {
  QUESTION_TYPES,
  assessmentDetailResponseSchema,
  assessmentSchema,
  assignmentSchema,
  attemptResponseSchema,
  attemptSummaryListResponseSchema,
  classSchema,
  questionResponseSchema,
  questionSchema,
  questionTypeLabels,
  subjectSchema,
  type AssessmentDetail,
  type AttemptQuestion,
  type Question,
  type QuestionType,
} from '../contracts';

const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

const primaryButton =
  'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-50';
const inputClass = 'mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink';

const formatWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

/** <input type="datetime-local"> value for an ISO instant, in the user's own time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
const fromLocalInput = (value: string | undefined) => (value ? new Date(value).toISOString() : null);

function Pill({ tone, children }: { tone: 'good' | 'quiet' | 'warn'; children: React.ReactNode }) {
  const tones = {
    good: 'bg-success-soft text-success',
    quiet: 'bg-canvas text-muted',
    warn: 'bg-danger-soft text-danger',
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

function BackLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline">
      <ArrowLeft size={16} aria-hidden="true" /> {children}
    </Link>
  );
}

function useQuestions() {
  return useQuery({
    queryKey: ['questions'],
    queryFn: ({ signal }) => listAll('/questions', questionSchema, signal),
    retry: false,
  });
}

// ---------------------------------------------------------------- Question bank

function QuestionForm(props: {
  initial?: Question;
  onDone: () => void;
  /** Called with a newly written question before the form closes, for example to add it to an assessment. */
  onCreated?: (question: Question) => Promise<unknown>;
  saveLabel?: string;
  /** Title of the window. Defaults to "Add question" or "Edit question". */
  title?: string;
}) {
  const { initial, onDone } = props;
  const queryClient = useQueryClient();
  const { data: subjects } = useQuery({
    queryKey: ['subjects'],
    queryFn: ({ signal }) => listAll('/subjects', subjectSchema, signal),
    retry: false,
  });
  const [type, setType] = useState<QuestionType>(initial?.type ?? 'SINGLE_CHOICE');
  const [text, setText] = useState(initial?.text ?? '');
  const [subjectId, setSubjectId] = useState(initial?.subject?.id ?? '');
  const [points, setPoints] = useState(String(initial?.points ?? 1));
  const isChoice = type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE';
  const [options, setOptions] = useState<string[]>(() =>
    initial && initial.type !== 'TRUE_FALSE' && initial.options.length > 0
      ? initial.options.map((option) => option.text)
      : ['', ''],
  );
  const [correct, setCorrect] = useState<number[]>(() =>
    initial ? initial.options.flatMap((option, index) => (initial.correct.includes(option.id) ? [index] : [])) : [],
  );

  const save = useMutation({
    mutationFn: () => {
      const body = {
        type,
        text,
        subjectId: subjectId || null,
        points: Number(points),
        ...(isChoice ? { options, correct } : type === 'TRUE_FALSE' ? { correct } : {}),
      };
      if (initial) return apiSend('PATCH', `/questions/${initial.id}`, body);
      return apiSend('POST', '/questions', body, questionResponseSchema).then((created) =>
        props.onCreated?.(created.data),
      );
    },
    onSuccess: async () => {
      showToast(initial ? 'Question saved' : 'Question added');
      await queryClient.invalidateQueries({ queryKey: ['questions'] });
      onDone();
    },
  });

  function changeType(next: QuestionType) {
    setType(next);
    setCorrect([]);
  }
  function toggleCorrect(index: number) {
    if (type === 'MULTIPLE_CHOICE') {
      setCorrect(correct.includes(index) ? correct.filter((item) => item !== index) : [...correct, index]);
    } else {
      setCorrect([index]);
    }
  }
  function removeOption(index: number) {
    setOptions(options.filter((_, position) => position !== index));
    setCorrect(correct.filter((item) => item !== index).map((item) => (item > index ? item - 1 : item)));
  }
  function onSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  const choices = type === 'TRUE_FALSE' ? ['True', 'False'] : options;

  return (
    <Modal
      title={props.title ?? (initial ? 'Edit question' : 'Add question')}
      onClose={onDone}
      busy={save.isPending}
      size="lg"
    >
    <form onSubmit={onSubmit} aria-label={initial ? 'Edit question' : 'Add question'}>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm font-medium text-ink">
          Kind of question
          <select value={type} onChange={(event) => changeType(event.target.value as QuestionType)} className={inputClass}>
            {QUESTION_TYPES.map((value) => (
              <option key={value} value={value}>
                {questionTypeLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          Subject <span className="font-normal text-muted">(optional)</span>
          <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)} className={inputClass}>
            <option value="">No subject</option>
            {subjects?.rows.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          Points
          <input
            type="number"
            min={1}
            max={100}
            required
            value={points}
            onChange={(event) => setPoints(event.target.value)}
            className={inputClass}
          />
        </label>
      </div>
      <label className="mt-4 block text-sm font-medium text-ink">
        Question
        <textarea
          required
          rows={3}
          maxLength={4000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className={inputClass}
        />
      </label>

      {type !== 'SHORT_TEXT' && (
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
      )}

      {save.isError && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      <ModalActions>
        <button type="button" onClick={onDone} disabled={save.isPending} className={smallButton}>
          Cancel
        </button>
        <button type="submit" disabled={save.isPending} className={primaryButton}>
          {save.isPending ? 'Saving…' : (props.saveLabel ?? 'Save question')}
        </button>
      </ModalActions>
    </form>
    </Modal>
  );
}

export function QuestionBankPage() {
  const queryClient = useQueryClient();
  const list = useQuestions();
  const [editing, setEditing] = useState<Question | 'new' | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => apiSend('DELETE', `/questions/${id}`, undefined),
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
          <p className="mt-1 text-sm text-muted">Questions are written once here and reused in assessments.</p>
        </div>
        <button type="button" onClick={() => setEditing('new')} className={`${primaryButton} inline-flex items-center gap-2`}>
          <Plus size={16} aria-hidden="true" /> Add question
        </button>
      </div>

      {editing !== null && (
        <QuestionForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? undefined : editing}
          onDone={() => setEditing(null)}
        />
      )}
      {(list.isError || remove.isError) && (
        <p role="alert" className="mx-5 mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(list.error ?? remove.error)}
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
              <p className="mt-1 text-xs text-muted">
                {questionTypeLabels[question.type]} · {question.points} point{question.points === 1 ? '' : 's'}
                {question.subject ? ` · ${question.subject.name}` : ''}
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
            <div className="flex items-center gap-2">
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

// ---------------------------------------------------------------- Assessment list

export function AssessmentsPage() {
  const navigate = useNavigate();
  return (
    <ResourceSection
      title="Assessments"
      description="Timed quizzes and examinations. Create one, add questions and classes, then publish it."
      path="/assessments"
      schema={assessmentSchema}
      queryKey={['assessments']}
      addLabel="Add assessment"
      createLabel="Create and add questions"
      onCreated={(id) => navigate(`/assessments/${id}`)}
      emptyMessage="No assessments yet."
      fields={[
        { name: 'title', label: 'Title' },
        { name: 'durationMinutes', label: 'Time allowed (minutes)', type: 'number' },
        { name: 'opensAt', label: 'Opens', type: 'datetime-local', optional: true, hint: 'Leave empty to open at once.' },
        { name: 'closesAt', label: 'Closes', type: 'datetime-local', optional: true, hint: 'Leave empty for no closing time.' },
      ]}
      toForm={(assessment) => ({
        title: assessment.title,
        durationMinutes: String(assessment.durationMinutes),
        opensAt: toLocalInput(assessment.opensAt),
        closesAt: toLocalInput(assessment.closesAt),
      })}
      toBody={(values) => ({
        title: values.title,
        durationMinutes: Number(values.durationMinutes),
        opensAt: fromLocalInput(values.opensAt),
        closesAt: fromLocalInput(values.closesAt),
      })}
      columns={[
        {
          header: 'Assessment',
          cell: (assessment) => (
            <Link to={`/assessments/${assessment.id}`} className="font-medium text-primary-strong hover:underline">
              {assessment.title}
            </Link>
          ),
        },
        { header: 'Questions', cell: (assessment) => `${assessment.questionCount} (${assessment.totalPoints} pts)` },
        { header: 'Time', cell: (assessment) => `${assessment.durationMinutes} min` },
        { header: 'Opens', cell: (assessment) => formatWhen(assessment.opensAt) },
        { header: 'Taken', cell: (assessment) => assessment.attemptCount },
        {
          header: 'Status',
          cell: (assessment) =>
            assessment.status === 'PUBLISHED' ? <Pill tone="good">Published</Pill> : <Pill tone="quiet">Draft</Pill>,
        },
      ]}
      rowActions={(assessment) => (
        <Link to={`/assessments/${assessment.id}`} className={smallButton}>
          <ClipboardCheck size={14} aria-hidden="true" /> Open
        </Link>
      )}
    />
  );
}

/** Assessments with handed-in work, most urgent first. */
/**
 * Everything waiting to be marked, in one place: written answers in exams and quizzes (choice
 * questions are marked automatically) and handed-in homework.
 */
export function GradingPage() {
  const assessments = useQuery({
    queryKey: ['assessments'],
    queryFn: ({ signal }) => listAll('/assessments', assessmentSchema, signal),
    retry: false,
  });
  const assignments = useQuery({
    queryKey: ['assignments'],
    queryFn: ({ signal }) => listAll('/assignments', assignmentSchema, signal),
    retry: false,
  });
  const taken = (assessments.data?.rows ?? [])
    .filter((assessment) => assessment.attemptCount > 0)
    .sort((a, b) => b.toGradeCount - a.toGradeCount);
  const handedIn = (assignments.data?.rows ?? [])
    .filter((assignment) => assignment.submissionCount > 0)
    .sort((a, b) => b.toGradeCount - a.toGradeCount);
  const waiting =
    taken.reduce((sum, item) => sum + item.toGradeCount, 0) + handedIn.reduce((sum, item) => sum + item.toGradeCount, 0);

  const section = (props: {
    id: string;
    title: string;
    text: string;
    pending: boolean;
    error: unknown;
    empty: string;
    children: React.ReactNode;
  }) => (
    <section className="rounded-2xl border border-line bg-white" aria-labelledby={props.id}>
      <div className="px-5 pt-5">
        <h3 id={props.id} className="text-base font-semibold text-ink">
          {props.title}
        </h3>
        <p className="mt-1 text-sm text-muted">{props.text}</p>
      </div>
      {props.error ? (
        <p role="alert" className="mx-5 mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(props.error)}
        </p>
      ) : null}
      <ul className="mt-4 divide-y divide-line border-t border-line">
        {props.pending && <li className="px-5 py-8 text-center text-sm text-muted">Loading…</li>}
        {!props.pending && !props.children && <li className="px-5 py-8 text-center text-sm text-muted">{props.empty}</li>}
        {props.children}
      </ul>
    </section>
  );

  const row = (item: { id: string; title: string; detail: string; toGradeCount: number; to: string; action: string }) => (
    <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div className="min-w-0">
        <Link to={item.to} className="text-sm font-medium text-primary-strong hover:underline">
          {item.title}
        </Link>
        <p className="mt-0.5 text-xs text-muted">{item.detail}</p>
      </div>
      <div className="flex items-center gap-2">
        {item.toGradeCount > 0 ? <Pill tone="warn">{item.toGradeCount} to mark</Pill> : <Pill tone="good">All marked</Pill>}
        {item.toGradeCount > 0 && (
          <Link to={item.to} className={smallButton}>
            {item.action}
          </Link>
        )}
      </div>
    </li>
  );

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="grading">
        <h2 id="grading" className="text-base font-semibold text-ink">
          Marking
        </h2>
        <p className="mt-1 text-sm text-muted">
          Everything students have handed in that needs a teacher. Choice questions in exams and quizzes are marked
          automatically; written answers and homework wait here.
        </p>
        <p className="mt-3 text-sm font-medium text-ink">
          {assessments.isPending || assignments.isPending
            ? 'Counting…'
            : waiting === 0
              ? 'Nothing is waiting to be marked.'
              : `${waiting} ${waiting === 1 ? 'piece' : 'pieces'} of work waiting to be marked.`}
        </p>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        {section({
          id: 'marking-assessments',
          title: 'Exams and quizzes',
          text: 'Open one to mark its written answers, student by student.',
          pending: assessments.isPending,
          error: assessments.error,
          empty: 'No student has taken an exam or quiz yet.',
          children:
            taken.length > 0
              ? taken.map((assessment) =>
                  row({
                    id: assessment.id,
                    title: assessment.title,
                    detail: `${assessment.attemptCount} taken · ${assessment.classes.map((group) => group.name).join(', ') || 'No class'}`,
                    toGradeCount: assessment.toGradeCount,
                    to: `/assessments/${assessment.id}`,
                    action: 'Mark answers',
                  }),
                )
              : null,
        })}
        {section({
          id: 'marking-assignments',
          title: 'Homework (assignments)',
          text: 'Open one to read what was handed in and give points and feedback.',
          pending: assignments.isPending,
          error: assignments.error,
          empty: 'No homework has been handed in yet.',
          children:
            handedIn.length > 0
              ? handedIn.map((assignment) =>
                  row({
                    id: assignment.id,
                    title: assignment.title,
                    detail: `${assignment.submissionCount} handed in · ${assignment.classes.map((group) => group.name).join(', ') || 'No class'}`,
                    toGradeCount: assignment.toGradeCount,
                    to: `/assignments/${assignment.id}`,
                    action: 'Mark homework',
                  }),
                )
              : null,
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- One assessment

function useAssessmentRefresh(id: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['assessment', id] }),
      queryClient.invalidateQueries({ queryKey: ['assessments'] }),
      queryClient.invalidateQueries({ queryKey: ['questions'] }),
    ]);
}

function ClassPicker({ assessment }: { assessment: AssessmentDetail }) {
  const refresh = useAssessmentRefresh(assessment.id);
  const { data } = useQuery({
    queryKey: ['classes'],
    queryFn: ({ signal }) => listAll('/classes', classSchema, signal),
    retry: false,
  });
  const saved = assessment.classes.map((group) => group.id);
  const [chosen, setChosen] = useState<string[]>(saved);
  const save = useMutation({
    mutationFn: () => apiSend('PATCH', `/assessments/${assessment.id}`, { classIds: chosen }),
    onSuccess: () => {
      showToast('Classes saved');
      return refresh();
    },
  });
  const changed = chosen.length !== saved.length || chosen.some((id) => !saved.includes(id));

  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="assessment-classes">
      <h2 id="assessment-classes" className="text-base font-semibold text-ink">
        Classes sitting this assessment
      </h2>
      {data?.rows.length === 0 && <p className="mt-3 text-sm text-muted">No classes exist yet.</p>}
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {data?.rows.map((group) => (
          <li key={group.id}>
            <label className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={chosen.includes(group.id)}
                onChange={(event) =>
                  setChosen(event.target.checked ? [...chosen, group.id] : chosen.filter((id) => id !== group.id))
                }
              />
              {group.name} <span className="text-muted">· {group.academicYearName}</span>
            </label>
          </li>
        ))}
      </ul>
      {save.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      <button type="button" disabled={!changed || save.isPending} onClick={() => save.mutate()} className={`${primaryButton} mt-4`}>
        {save.isPending ? 'Saving…' : 'Save classes'}
      </button>
    </section>
  );
}

function QuestionPicker({ assessment }: { assessment: AssessmentDetail }) {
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
                {questionTypeLabels[question.type]} · {question.points} pt{question.points === 1 ? '' : 's'}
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

function AttemptList({ assessmentId }: { assessmentId: string }) {
  const { data, isPending } = useQuery({
    queryKey: ['assessment', assessmentId, 'attempts'],
    queryFn: ({ signal }) => apiGet(`/assessments/${assessmentId}/attempts`, attemptSummaryListResponseSchema, { signal }),
    retry: false,
  });
  const attempts = data?.data ?? [];
  const label = { IN_PROGRESS: 'In progress', SUBMITTED: 'To mark', GRADED: 'Marked' } as const;

  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="assessment-attempts">
      <h2 id="assessment-attempts" className="text-base font-semibold text-ink">
        Students' work
      </h2>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {isPending && <li className="py-4 text-sm text-muted">Loading…</li>}
        {!isPending && attempts.length === 0 && <li className="py-4 text-sm text-muted">Nobody has started yet.</li>}
        {attempts.map((attempt) => (
          <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="text-sm font-medium text-ink">{attempt.student.fullName}</p>
              <p className="text-xs text-muted">
                {attempt.submittedAt ? `Handed in ${formatWhen(attempt.submittedAt)}` : `Started ${formatWhen(attempt.startedAt)}`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {attempt.score !== null && (
                <span className="text-sm font-semibold text-ink">
                  {attempt.score} / {attempt.maxScore}
                </span>
              )}
              <Pill tone={attempt.status === 'GRADED' ? 'good' : attempt.status === 'SUBMITTED' ? 'warn' : 'quiet'}>
                {label[attempt.status]}
              </Pill>
              {attempt.status !== 'IN_PROGRESS' && (
                <Link to={`/attempts/${attempt.id}`} className={smallButton}>
                  {attempt.status === 'SUBMITTED' ? 'Mark' : 'View'}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AssessmentEditorPage() {
  const { id = '' } = useParams();
  const refresh = useAssessmentRefresh(id);
  const { data, isPending, error } = useQuery({
    queryKey: ['assessment', id],
    queryFn: ({ signal }) => apiGet(`/assessments/${id}`, assessmentDetailResponseSchema, { signal }),
    retry: false,
  });
  const publish = useMutation({
    mutationFn: (status: 'DRAFT' | 'PUBLISHED') => apiSend('PATCH', `/assessments/${id}`, { status }).then(() => status),
    onSuccess: (status) => {
      showToast(
        status === 'PUBLISHED'
          ? 'Published. Students of the ticked classes can take it now.'
          : 'Unpublished. Students no longer see it.',
      );
      return refresh();
    },
  });

  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (error || !data) {
    return (
      <div className="space-y-4">
        <BackLink to="/assessments">All assessments</BackLink>
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error instanceof ApiError && error.status === 404 ? 'This assessment does not exist.' : errorText(error)}
        </p>
      </div>
    );
  }
  const assessment = data.data;
  const published = assessment.status === 'PUBLISHED';

  return (
    <div className="space-y-6">
      <BackLink to="/assessments">All assessments</BackLink>
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-white p-5">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold text-ink">{assessment.title}</h2>
            {published ? <Pill tone="good">Published</Pill> : <Pill tone="quiet">Draft</Pill>}
          </div>
          <p className="mt-1 text-sm text-muted">
            {assessment.durationMinutes} minutes · opens {formatWhen(assessment.opensAt)} · closes{' '}
            {formatWhen(assessment.closesAt)}
          </p>
          {publish.isError && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {errorText(publish.error)}
            </p>
          )}
        </div>
        {!(published && assessment.attemptCount > 0) && (
          <button
            type="button"
            disabled={publish.isPending}
            onClick={() => publish.mutate(published ? 'DRAFT' : 'PUBLISHED')}
            className={published ? smallButton : primaryButton}
          >
            {published ? 'Unpublish' : 'Publish to students'}
          </button>
        )}
      </section>

      <SetupSteps
        title="To give this assessment to students"
        steps={[
          { label: 'Add questions', done: assessment.questions.length > 0 },
          { label: 'Tick the classes', done: assessment.classes.length > 0 },
          { label: 'Publish', done: published },
        ]}
      />

      <QuestionPicker assessment={assessment} />
      <ClassPicker key={assessment.classes.map((group) => group.id).join()} assessment={assessment} />
      <AttemptList assessmentId={assessment.id} />
    </div>
  );
}

// ---------------------------------------------------------------- Marking one attempt

function AnswerView({ question }: { question: AttemptQuestion }) {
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

export function AttemptGradingPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey: ['attempt', id],
    queryFn: ({ signal }) => apiGet(`/attempts/${id}`, attemptResponseSchema, { signal }),
    retry: false,
  });
  const [marks, setMarks] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (grades: { questionId: string; awarded: number }[]) =>
      apiSend('POST', `/attempts/${id}/grades`, { grades }, attemptResponseSchema),
    onSuccess: async (updated) => {
      showToast('Marks saved');
      queryClient.setQueryData(['attempt', id], updated);
      setMarks({});
      await queryClient.invalidateQueries({ queryKey: ['assessments'] });
      await queryClient.invalidateQueries({ queryKey: ['assessment', updated.data.assessment.id] });
    },
  });

  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (error || !data) {
    return (
      <div className="space-y-4">
        <BackLink to="/grading">Grading</BackLink>
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error instanceof ApiError && error.status === 404 ? 'This attempt does not exist.' : errorText(error)}
        </p>
      </div>
    );
  }
  const attempt = data.data;
  const written = attempt.questions.filter((question) => question.type === 'SHORT_TEXT');
  const valueOf = (question: AttemptQuestion) => marks[question.id] ?? (question.awarded ?? '').toString();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate(
      written
        .filter((question) => valueOf(question) !== '')
        .map((question) => ({ questionId: question.id, awarded: Number(valueOf(question)) })),
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <BackLink to={`/assessments/${attempt.assessment.id}`}>{attempt.assessment.title}</BackLink>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-5">
        <div>
          <h2 className="text-xl font-semibold text-ink">{attempt.student.fullName}</h2>
          <p className="mt-1 text-sm text-muted">
            {attempt.student.email} · handed in {formatWhen(attempt.submittedAt)}
          </p>
        </div>
        <p className="text-right">
          <span className="block text-2xl font-semibold text-ink">
            {attempt.score ?? '–'} / {attempt.maxScore}
          </span>
          <span className="text-xs text-muted">
            {attempt.status === 'GRADED' ? 'Marked' : attempt.status === 'SUBMITTED' ? 'Waiting for marks' : 'In progress'}
          </span>
        </p>
      </section>

      <ol className="space-y-4">
        {attempt.questions.map((question, index) => (
          <li key={question.id} className="rounded-2xl border border-line bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="min-w-0 flex-1 whitespace-pre-line text-sm font-medium text-ink">
                <span className="text-muted">{index + 1}.</span> {question.text}
              </p>
              {question.type === 'SHORT_TEXT' && attempt.status !== 'IN_PROGRESS' ? (
                <label className="flex items-center gap-2 text-sm text-ink">
                  Marks
                  <input
                    type="number"
                    min={0}
                    max={question.points}
                    required
                    value={valueOf(question)}
                    onChange={(event) => setMarks({ ...marks, [question.id]: event.target.value })}
                    className="w-20 rounded-lg border border-line px-2 py-1.5 text-sm"
                  />
                  <span className="text-muted">/ {question.points}</span>
                </label>
              ) : (
                <span className="text-sm font-semibold text-ink">
                  {question.awarded ?? '–'} / {question.points}
                </span>
              )}
            </div>
            <AnswerView question={question} />
          </li>
        ))}
      </ol>

      {save.isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      {written.length > 0 && attempt.status !== 'IN_PROGRESS' && (
        <button type="submit" disabled={save.isPending} className={primaryButton}>
          {save.isPending ? 'Saving…' : 'Save marks'}
        </button>
      )}
    </form>
  );
}

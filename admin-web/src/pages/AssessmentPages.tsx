import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowLeft, ArrowUp, Check, ClipboardCheck, Lock, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiGet, apiSend } from '../api/client';
import { listAll } from '../api/resources';
import { ImportDialog, questionImport } from '../components/ImportDialog';
import { Modal, ModalActions } from '../components/Modal';
import { ResourceSection, smallButton } from '../components/ResourceSection';
import { SetupSteps } from '../components/SetupSteps';
import { showToast } from '../components/Toaster';
import { downloadCsv, fileSafe } from '../lib/csv';
import { markingPath, useMarkNext, useMarkingQueue } from '../api/marking';
import {
  MARKING_PRESETS,
  QUESTION_TYPES,
  assessmentDetailResponseSchema,
  assessmentResultsResponseSchema,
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
  const [negativePoints, setNegativePoints] = useState(String(initial?.negativePoints ?? 0));
  const [topic, setTopic] = useState(initial?.topic ?? '');
  const [numericAnswer, setNumericAnswer] = useState(initial?.numericAnswer === null || initial?.numericAnswer === undefined ? '' : String(initial.numericAnswer));
  const [tolerance, setTolerance] = useState(String(initial?.tolerance ?? 0));
  const preset = MARKING_PRESETS.find((item) => String(item.points) === points && String(item.negativePoints) === negativePoints)?.id ?? '';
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
        negativePoints: Number(negativePoints || 0),
        topic: topic.trim(),
        ...(isChoice ? { options, correct } : type === 'TRUE_FALSE' ? { correct } : {}),
        ...(type === 'NUMERIC' ? { numericAnswer: Number(numericAnswer.replace(',', '.')), tolerance: Number(tolerance || 0) } : {}),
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
          Topic <span className="font-normal text-muted">(for topic analysis)</span>
          <input
            maxLength={80}
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="For example Thermodynamics"
            className={inputClass}
          />
        </label>
      </div>
      <div className="mt-4 grid gap-4 rounded-xl bg-canvas p-4 sm:grid-cols-3">
        <label className="block text-sm font-medium text-ink">
          Marking scheme
          <select
            value={preset}
            onChange={(event) => {
              const chosen = MARKING_PRESETS.find((item) => item.id === event.target.value);
              if (chosen) {
                setPoints(String(chosen.points));
                setNegativePoints(String(chosen.negativePoints));
              }
            }}
            className={inputClass}
          >
            <option value="">Custom</option>
            {MARKING_PRESETS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          Marks if right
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
        <label className="block text-sm font-medium text-ink">
          Marks off if wrong
          <input
            type="number"
            min={0}
            max={100}
            required
            value={negativePoints}
            onChange={(event) => setNegativePoints(event.target.value)}
            className={inputClass}
          />
          <span className="mt-1 block text-xs font-normal text-muted">
            {type === 'SHORT_TEXT' ? 'Not used: a teacher marks written answers.' : 'A blank answer never loses marks.'}
          </span>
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

      {type === 'NUMERIC' && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-ink">
            Correct answer
            <input
              required
              inputMode="decimal"
              value={numericAnswer}
              onChange={(event) => setNumericAnswer(event.target.value)}
              placeholder="For example 9.8"
              className={inputClass}
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            Allowed margin <span className="font-normal text-muted">(0: exact)</span>
            <input
              type="number"
              min={0}
              step="any"
              value={tolerance}
              onChange={(event) => setTolerance(event.target.value)}
              className={inputClass}
            />
            <span className="mt-1 block text-xs font-normal text-muted">
              For example 0.05 accepts 9.75 to 9.85 when the answer is 9.8.
            </span>
          </label>
        </div>
      )}

      {type !== 'SHORT_TEXT' && type !== 'NUMERIC' && (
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
  const [importing, setImporting] = useState(false);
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
                {questionTypeLabels[question.type]} · +{question.points}
                {question.negativePoints > 0 ? ` / −${question.negativePoints}` : ''}
                {question.topic ? ` · ${question.topic}` : ''}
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
  const queue = useMarkingQueue();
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
        {(queue.data?.length ?? 0) > 0 && (
          <Link to={markingPath(queue.data![0]!)} className={`${primaryButton} mt-4 inline-flex`}>
            Start marking ({queue.data!.length} waiting)
          </Link>
        )}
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

/** Rank list, section scores and topic accuracy for a mock test, with an Excel export. */
function ResultsPanel({ assessmentId }: { assessmentId: string }) {
  const { data, isPending, error } = useQuery({
    queryKey: ['assessment', assessmentId, 'results'],
    queryFn: ({ signal }) => apiGet(`/assessments/${assessmentId}/results`, assessmentResultsResponseSchema, { signal }),
    retry: false,
  });
  if (isPending) return null;
  if (error) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {errorText(error)}
      </p>
    );
  }
  const results = data.data;
  if (results.rows.length === 0) return null;
  const marked = results.rows.filter((row) => row.rank !== null).length;

  const exportResults = () =>
    downloadCsv(`${fileSafe(results.assessment.title)}-results`, [
      ['Rank', 'Student', 'Email', 'Score', 'Out of', 'Percentile', 'Correct', 'Wrong', 'Blank', ...results.sections, 'Status'],
      ...results.rows.map((row) => [
        row.rank,
        row.student.fullName,
        row.student.email,
        row.score,
        row.maxScore,
        row.percentile,
        row.correct,
        row.wrong,
        row.unanswered,
        ...row.sectionScores,
        row.status === 'GRADED' ? 'Marked' : 'To mark',
      ]),
    ]);

  return (
    <section className="rounded-2xl border border-line bg-white" aria-labelledby="assessment-results">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h2 id="assessment-results" className="text-base font-semibold text-ink">
            Results and ranks
          </h2>
          <p className="mt-1 text-sm text-muted">
            {marked} of {results.rows.length} marked · average {results.average ?? '–'} · highest {results.highest ?? '–'} of{' '}
            {results.assessment.maxScore}
          </p>
        </div>
        <button type="button" onClick={exportResults} className={smallButton}>
          Export to Excel
        </button>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Rank list</caption>
          <thead className="border-y border-line bg-canvas text-xs uppercase tracking-wide text-muted">
            <tr>
              <th scope="col" className="px-5 py-3 font-medium">Rank</th>
              <th scope="col" className="px-5 py-3 font-medium">Student</th>
              <th scope="col" className="px-5 py-3 font-medium">Score</th>
              <th scope="col" className="px-5 py-3 font-medium">Percentile</th>
              <th scope="col" className="px-5 py-3 font-medium">Right / wrong / blank</th>
              {results.sections.map((name) => (
                <th key={name} scope="col" className="px-5 py-3 font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {results.rows.map((row) => (
              <tr key={row.attemptId}>
                <td className="px-5 py-3 font-semibold text-ink">{row.rank ?? '–'}</td>
                <td className="px-5 py-3">
                  <Link to={`/attempts/${row.attemptId}`} className="font-medium text-primary-strong hover:underline">
                    {row.student.fullName}
                  </Link>
                  {row.status !== 'GRADED' && <span className="ml-2 text-xs text-danger">to mark</span>}
                </td>
                <td className="px-5 py-3 text-ink">
                  {row.score ?? '–'} / {row.maxScore}
                </td>
                <td className="px-5 py-3 text-ink">{row.percentile ?? '–'}</td>
                <td className="whitespace-nowrap px-5 py-3 text-ink">
                  <span className="text-success">{row.correct}</span> / <span className="text-danger">{row.wrong}</span> /{' '}
                  <span className="text-muted">{row.unanswered}</span>
                </td>
                {row.sectionScores.map((score, index) => (
                  <td key={results.sections[index]} className="px-5 py-3 text-ink">
                    {score}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {results.topics.length > 0 && (
        <div className="border-t border-line p-5">
          <h3 className="text-sm font-semibold text-ink">Topics, weakest first</h3>
          <p className="mt-0.5 text-xs text-muted">Share of attempted answers that were right, across the class.</p>
          <ul className="mt-3 space-y-2.5">
            {results.topics.map((topic) => (
              <li key={`${topic.subject}-${topic.name}`} className="grid grid-cols-[minmax(0,12rem)_1fr_3rem] items-center gap-3 text-sm">
                <span className="truncate text-ink" title={`${topic.name} · ${topic.subject}`}>
                  {topic.name} <span className="text-xs text-muted">· {topic.subject}</span>
                </span>
                <span className="progress-track" aria-hidden="true">
                  <span
                    className="progress-fill block"
                    style={{
                      width: `${topic.accuracy}%`,
                      backgroundColor: topic.accuracy < 40 ? 'var(--color-danger)' : topic.accuracy < 70 ? 'var(--color-star)' : 'var(--color-success)',
                    }}
                  />
                </span>
                <span className="text-right font-medium text-ink">{topic.accuracy}%</span>
              </li>
            ))}
          </ul>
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
      <ResultsPanel assessmentId={assessment.id} />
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
  const [onlyToMark, setOnlyToMark] = useState(true);
  const markNext = useMarkNext();
  const save = useMutation({
    mutationFn: (input: { grades: { questionId: string; awarded: number }[]; next: boolean }) =>
      apiSend('POST', `/attempts/${id}/grades`, { grades: input.grades }, attemptResponseSchema),
    onSuccess: async (updated, input) => {
      showToast(`Marks saved for ${updated.data.student.fullName}`);
      queryClient.setQueryData(['attempt', id], updated);
      setMarks({});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['assessments'] }),
        queryClient.invalidateQueries({ queryKey: ['assessment', updated.data.assessment.id] }),
        queryClient.invalidateQueries({ queryKey: ['marking-queue'] }),
      ]);
      if (input.next) await markNext(id);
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

  const gradesNow = () =>
    written
      .filter((question) => valueOf(question) !== '')
      .map((question) => ({ questionId: question.id, awarded: Number(valueOf(question)) }));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    // The submit button pressed says whether to move on to the next piece of work.
    const next = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('data-next') === 'true';
    save.mutate({ grades: gradesNow(), next });
  }
  const shown = onlyToMark && written.length > 0 ? attempt.questions.filter((question) => question.type === 'SHORT_TEXT') : attempt.questions;
  const canMark = written.length > 0 && attempt.status !== 'IN_PROGRESS';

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

      {written.length > 0 && written.length < attempt.questions.length && (
        <label className="flex items-center gap-2.5 text-sm text-ink">
          <input type="checkbox" checked={onlyToMark} onChange={(event) => setOnlyToMark(event.target.checked)} className="h-4 w-4 accent-primary" />
          Show only the answers to mark ({written.length} of {attempt.questions.length}; the rest are marked automatically)
        </label>
      )}

      <ol className="space-y-4">
        {shown.map((question) => (
          <li key={question.id} className="rounded-2xl border border-line bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="min-w-0 flex-1 whitespace-pre-line text-sm font-medium text-ink">
                <span className="text-muted">{attempt.questions.indexOf(question) + 1}.</span> {question.text}
              </p>
              {question.type === 'SHORT_TEXT' && attempt.status !== 'IN_PROGRESS' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setMarks({ ...marks, [question.id]: String(question.points) })} className={smallButton}>
                    Full marks
                  </button>
                  <button type="button" onClick={() => setMarks({ ...marks, [question.id]: '0' })} className={smallButton}>
                    0
                  </button>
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
                </div>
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
      {canMark && (
        <div className="sticky bottom-0 z-10 -mx-3 flex flex-wrap justify-end gap-2 border-t border-line bg-white/95 px-3 py-3 backdrop-blur sm:-mx-4 sm:px-4 lg:-mx-6 lg:px-6">
          <button type="submit" data-next="false" disabled={save.isPending} className={smallButton}>
            Save marks
          </button>
          <button type="submit" data-next="true" disabled={save.isPending} className={primaryButton}>
            {save.isPending ? 'Saving…' : 'Save and mark next'}
          </button>
        </div>
      )}
    </form>
  );
}

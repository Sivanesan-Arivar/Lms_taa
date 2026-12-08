import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { showToast } from '../components/Toaster';
import { ArrowLeft, Check, Clock, FileCheck2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiGet, apiSend } from '../api/client';
import {
  attemptResponseSchema,
  myAssessmentListResponseSchema,
  type Attempt,
  type AttemptQuestion,
  type MyAssessment,
  type AttemptAnalysis,
} from '../contracts';

const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

const primaryButton =
  'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-50';
const quietButton =
  'rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-primary-soft disabled:opacity-50';

const formatWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null;

function useMyAssessments() {
  return useQuery({
    queryKey: ['my-assessments'],
    queryFn: ({ signal }) => apiGet('/student/assessments', myAssessmentListResponseSchema, { signal }),
    retry: false,
  });
}

function Pill({ tone, children }: { tone: 'good' | 'quiet' | 'warn' | 'info'; children: React.ReactNode }) {
  const tones = {
    good: 'bg-success-soft text-success',
    quiet: 'bg-canvas text-muted',
    warn: 'bg-danger-soft text-danger',
    info: 'bg-primary-soft text-primary-strong',
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

function statusOf(item: MyAssessment): { tone: 'good' | 'quiet' | 'warn' | 'info'; label: string } {
  if (item.attempt?.status === 'GRADED') return { tone: 'good', label: 'Marked' };
  if (item.attempt?.status === 'SUBMITTED') return { tone: 'info', label: 'Handed in' };
  if (item.attempt?.status === 'IN_PROGRESS') return { tone: 'warn', label: 'In progress' };
  if (item.state === 'UPCOMING') return { tone: 'quiet', label: 'Not open yet' };
  if (item.state === 'CLOSED') return { tone: 'quiet', label: 'Closed' };
  return { tone: 'info', label: 'Open' };
}

// ---------------------------------------------------------------- Exams & quizzes

export function AssessmentsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useMyAssessments();
  const start = useMutation({
    mutationFn: (assessmentId: string) =>
      apiSend('POST', `/student/assessments/${assessmentId}/start`, {}, attemptResponseSchema),
    onSuccess: async (attempt) => {
      await queryClient.invalidateQueries({ queryKey: ['my-assessments'] });
      void navigate(`/assessments/attempt/${attempt.data.id}`);
    },
  });

  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        Your assessments could not be loaded. Try again shortly.
      </p>
    );
  }
  const items = data.data;
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <FileCheck2 size={22} aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-ink">Nothing to sit yet</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted">
          Quizzes and examinations appear here when your teachers publish them for your class.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {start.isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(start.error)}
        </p>
      )}
      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => {
          const status = statusOf(item);
          const opens = formatWhen(item.opensAt);
          const closes = formatWhen(item.closesAt);
          return (
            <li key={item.id} className="flex flex-col rounded-2xl border border-line bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-semibold text-ink">{item.title}</h2>
                <Pill tone={status.tone}>{status.label}</Pill>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
                <Clock size={15} aria-hidden="true" /> {item.durationMinutes} minutes · {item.questionCount} question
                {item.questionCount === 1 ? '' : 's'} · {item.totalPoints} points
              </p>
              {(opens || closes) && (
                <p className="mt-1 text-xs text-muted">
                  {opens && `Opens ${opens}`}
                  {opens && closes && ' · '}
                  {closes && `Closes ${closes}`}
                </p>
              )}
              {item.attempt?.status === 'GRADED' && (
                <p className="mt-3 text-2xl font-semibold text-ink">
                  {item.attempt.score} <span className="text-base font-normal text-muted">/ {item.attempt.maxScore}</span>
                </p>
              )}
              <div className="mt-auto pt-4">
                {item.attempt ? (
                  <Link
                    to={`/assessments/attempt/${item.attempt.id}`}
                    className={`${item.attempt.status === 'IN_PROGRESS' ? primaryButton : quietButton} inline-block`}
                  >
                    {item.attempt.status === 'IN_PROGRESS'
                      ? 'Continue'
                      : item.attempt.status === 'GRADED'
                        ? 'See my answers'
                        : 'See what I handed in'}
                  </Link>
                ) : item.state === 'OPEN' ? (
                  <button
                    type="button"
                    disabled={start.isPending}
                    onClick={() => start.mutate(item.id)}
                    aria-label={`Start ${item.title}`}
                    className={primaryButton}
                  >
                    Start · the clock begins now
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Work that has been handed in, with the mark once every answer is marked. */
export function ResultsPage() {
  const { data, isPending, isError } = useMyAssessments();
  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        Your results could not be loaded. Try again shortly.
      </p>
    );
  }
  const taken = data.data.flatMap((item) =>
    item.attempt && item.attempt.status !== 'IN_PROGRESS' ? [{ title: item.title, attempt: item.attempt }] : [],
  );

  return (
    <section className="rounded-2xl border border-line bg-white" aria-labelledby="results">
      <div className="px-5 pt-5">
        <h2 id="results" className="text-base font-semibold text-ink">
          My results
        </h2>
        <p className="mt-1 text-sm text-muted">Marks appear once all of your answers have been marked.</p>
      </div>
      <ul className="mt-4 divide-y divide-line border-t border-line">
        {taken.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted">No results yet.</li>}
        {taken.map(({ title, attempt }) => (
          <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <Link to={`/assessments/attempt/${attempt.id}`} className="text-sm font-medium text-primary-strong hover:underline">
              {title}
            </Link>
            {attempt.status === 'GRADED' ? (
              <span className="text-sm font-semibold text-ink">
                {attempt.score} / {attempt.maxScore}
                <span className="ml-2 font-normal text-muted">
                  {attempt.maxScore > 0 ? Math.round(((attempt.score ?? 0) / attempt.maxScore) * 100) : 0}%
                </span>
              </span>
            ) : (
              <Pill tone="info">Waiting for marks</Pill>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- Sitting one attempt

/**
 * Seconds left, counted against the server's clock: the offset between the server time in
 * the response and this device's clock is kept, so a wrong device clock changes nothing.
 * The server enforces the deadline regardless of what is shown here.
 */
function useSecondsLeft(attempt: Attempt | undefined): number | null {
  const offset = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (attempt) offset.current = Date.parse(attempt.serverNow) - Date.now();
  }, [attempt]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (!attempt || attempt.status !== 'IN_PROGRESS') return null;
  return Math.max(0, Math.ceil((Date.parse(attempt.deadlineAt) - (now + offset.current)) / 1000));
}

function formatClock(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${pad(minutes)}:${pad(seconds % 60)}`;
}

/** Whether a response counts as answered (and so can gain or lose marks). */
const isAnswered = (question: AttemptQuestion, selected: string[], text: string) =>
  question.type === 'SHORT_TEXT' || question.type === 'NUMERIC' ? text.trim() !== '' : selected.length > 0;

const marking = (question: AttemptQuestion) =>
  question.type === 'SHORT_TEXT' || question.negativePoints === 0
    ? `+${question.points}`
    : `+${question.points} / −${question.negativePoints}`;

function QuestionCard(props: {
  attemptId: string;
  question: AttemptQuestion;
  index: number;
  open: boolean;
  onAnswered: (questionId: string, answered: boolean) => void;
}) {
  const { question, open, onAnswered } = props;
  const [selected, setSelected] = useState<string[]>(question.response?.selected ?? []);
  const [text, setText] = useState(question.response?.text ?? '');
  const save = useMutation({
    mutationFn: (body: { selected?: string[]; text?: string }) =>
      apiSend('POST', `/student/attempts/${props.attemptId}/answers`, { questionId: question.id, ...body }),
  });

  function choose(optionId: string, checked: boolean) {
    const next =
      question.type === 'MULTIPLE_CHOICE'
        ? checked
          ? [...selected, optionId]
          : selected.filter((id) => id !== optionId)
        : [optionId];
    setSelected(next);
    save.mutate({ selected: next });
  }

  // Negative marking makes a blank answer safer than a guess, so a choice can be taken back.
  function clear() {
    setSelected([]);
    save.mutate({ selected: [] });
  }

  const answered = isAnswered(question, selected, text);
  useEffect(() => {
    onAnswered(question.id, answered);
  }, [onAnswered, question.id, answered]);

  // Written answers are saved shortly after the student stops typing, so nothing is lost
  // if the time runs out mid-sentence.
  const savedText = useRef(question.response?.text ?? '');
  const saveText = save.mutate;
  useEffect(() => {
    if (!open || (question.type !== 'SHORT_TEXT' && question.type !== 'NUMERIC') || text === savedText.current) return;
    const timer = window.setTimeout(() => {
      savedText.current = text;
      saveText({ text });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [open, question.type, text, saveText]);

  const revealed = question.correct !== undefined;

  return (
    <li id={`question-${props.index + 1}`} className="scroll-mt-28 rounded-2xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="min-w-0 flex-1 whitespace-pre-line text-sm font-medium text-ink">
          <span className="text-muted">{props.index + 1}.</span> {question.text}
        </p>
        <span className="shrink-0 rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold text-ink" title="Marks for a right answer / taken off for a wrong one">
          {revealed && question.awarded !== null && question.awarded !== undefined ? (
            <span className={question.awarded < 0 ? 'text-danger' : question.awarded > 0 ? 'text-success' : 'text-muted'}>
              {question.awarded > 0 ? `+${question.awarded}` : question.awarded} ·{' '}
            </span>
          ) : null}
          {marking(question)}
        </span>
      </div>

      {question.type === 'NUMERIC' ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-sm text-ink">
            <span className="sr-only">Your answer to question {props.index + 1}</span>
            <input
              inputMode="decimal"
              maxLength={40}
              disabled={!open}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={open ? 'Type a number' : 'No answer given.'}
              className="w-48 rounded-lg border border-line px-3 py-2 text-sm tabular-nums disabled:bg-canvas"
            />
          </label>
          {revealed && question.numericAnswer !== null && question.numericAnswer !== undefined && (
            <span className="text-sm text-ink">
              Correct answer: <span className="font-semibold text-success">{question.numericAnswer}</span>
            </span>
          )}
        </div>
      ) : question.type === 'SHORT_TEXT' ? (
        <label className="mt-3 block text-sm text-ink">
          <span className="sr-only">Your answer to question {props.index + 1}</span>
          <textarea
            rows={4}
            maxLength={10000}
            disabled={!open}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={open ? 'Write your answer here' : 'No answer given.'}
            className="w-full rounded-lg border border-line px-3 py-2 text-sm disabled:bg-canvas"
          />
        </label>
      ) : (
        <fieldset className="mt-3 space-y-2" disabled={!open}>
          <legend className="sr-only">
            {question.type === 'MULTIPLE_CHOICE' ? 'Choose every correct answer' : 'Choose one answer'}
          </legend>
          {question.type === 'MULTIPLE_CHOICE' && open && (
            <p className="text-xs text-muted">Choose every answer that is correct.</p>
          )}
          {question.options.map((option) => {
            const chosen = selected.includes(option.id);
            const right = question.correct?.includes(option.id) ?? false;
            const tone = revealed
              ? right
                ? 'border-success bg-success-soft'
                : chosen
                  ? 'border-danger bg-danger-soft'
                  : 'border-line'
              : chosen
                ? 'border-primary bg-primary-soft'
                : 'border-line';
            return (
              <label key={option.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm text-ink ${tone}`}>
                <input
                  type={question.type === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
                  name={`question-${question.id}`}
                  checked={chosen}
                  onChange={(event) => choose(option.id, event.target.checked)}
                />
                <span className="flex-1">{option.text}</span>
                {revealed && right && <Check size={16} aria-label="Correct answer" className="text-success" />}
                {revealed && chosen && !right && <X size={16} aria-label="Your answer, not correct" className="text-danger" />}
              </label>
            );
          })}
        </fieldset>
      )}

      {open && (
        <div className="mt-2 flex min-h-6 items-center justify-between gap-3">
          <p className="text-xs text-muted" aria-live="polite">
            {save.isPending ? 'Saving…' : save.isSuccess ? 'Saved' : ''}
          </p>
          {question.type !== 'SHORT_TEXT' && question.type !== 'NUMERIC' && selected.length > 0 && (
            <button type="button" onClick={clear} className="text-xs font-medium text-primary-strong hover:underline">
              Clear response
            </button>
          )}
        </div>
      )}
      {save.isError && (
        <p role="alert" className="mt-1 text-xs text-danger">
          Not saved: {errorText(save.error)}
        </p>
      )}
    </li>
  );
}

export function AttemptPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey: ['my-attempt', id],
    queryFn: ({ signal }) => apiGet(`/student/attempts/${id}`, attemptResponseSchema, { signal }),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const attempt = data?.data;
  const secondsLeft = useSecondsLeft(attempt);
  const [confirming, setConfirming] = useState(false);
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const onAnswered = useCallback((questionId: string, value: boolean) => {
    setAnswered((current) => (current[questionId] === value ? current : { ...current, [questionId]: value }));
  }, []);

  const submit = useMutation({
    mutationFn: () => apiSend('POST', `/student/attempts/${id}/submit`, {}, attemptResponseSchema),
    onSuccess: async (updated) => {
      showToast('Handed in');
      queryClient.setQueryData(['my-attempt', id], updated);
      await queryClient.invalidateQueries({ queryKey: ['my-assessments'] });
    },
  });
  const handIn = submit.mutate;

  // When the clock reaches zero the work is handed in without asking.
  const handedInAtZero = useRef(false);
  useEffect(() => {
    if (secondsLeft === 0 && !handedInAtZero.current) {
      handedInAtZero.current = true;
      handIn();
    }
  }, [secondsLeft, handIn]);

  const back = (
    <Link to="/assessments" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline">
      <ArrowLeft size={16} aria-hidden="true" /> Exams &amp; quizzes
    </Link>
  );

  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (error || !attempt) {
    return (
      <div className="space-y-4">
        {back}
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error instanceof ApiError && error.status === 404 ? 'This attempt is not available to you.' : errorText(error)}
        </p>
      </div>
    );
  }

  const open = attempt.status === 'IN_PROGRESS' && !submit.isPending;
  const urgent = secondsLeft !== null && secondsLeft <= 60;

  return (
    <div className="space-y-5">
      {attempt.status !== 'IN_PROGRESS' && back}

      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white px-5 py-4 shadow-sm">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-ink">{attempt.assessment.title}</h2>
          <p className="text-xs text-muted">
            {attempt.questions.length} question{attempt.questions.length === 1 ? '' : 's'} · {attempt.maxScore} points
          </p>
        </div>
        {attempt.status === 'IN_PROGRESS' && secondsLeft !== null ? (
          <div className="flex items-center gap-4">
            <p
              role="timer"
              aria-label="Time left"
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-lg font-semibold tabular-nums ${
                urgent ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-primary-strong'
              }`}
            >
              <Clock size={18} aria-hidden="true" /> {formatClock(secondsLeft)}
            </p>
            {confirming ? (
              <span className="flex items-center gap-2">
                <button type="button" disabled={submit.isPending} onClick={() => handIn()} className={primaryButton}>
                  Yes, hand in
                </button>
                <button type="button" onClick={() => setConfirming(false)} className={quietButton}>
                  Keep working
                </button>
              </span>
            ) : (
              <button type="button" disabled={submit.isPending} onClick={() => setConfirming(true)} className={primaryButton}>
                Hand in
              </button>
            )}
          </div>
        ) : attempt.status === 'GRADED' ? (
          <p className="text-right">
            <span className="block text-2xl font-semibold text-ink">
              {attempt.score} / {attempt.maxScore}
            </span>
            <span className="text-xs text-muted">Your mark</span>
          </p>
        ) : (
          <Pill tone="info">Handed in · waiting for marks</Pill>
        )}
      </header>

      {submit.isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(submit.error)}
        </p>
      )}
      {attempt.assessment.instructions && attempt.status === 'IN_PROGRESS' && (
        <p className="whitespace-pre-line rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-strong">
          {attempt.assessment.instructions}
        </p>
      )}

      {attempt.analysis && <Analysis analysis={attempt.analysis} />}

      {attempt.status === 'IN_PROGRESS' && (
        <nav aria-label="Question palette" className="rounded-2xl border border-line bg-white p-4">
          <p className="text-xs text-muted">
            {Object.values(answered).filter(Boolean).length} of {attempt.questions.length} answered. Tap a number to go to it.
          </p>
          <ol className="mt-3 flex flex-wrap gap-2">
            {attempt.questions.map((question, index) => (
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
      )}

      {sectionsOf(attempt.questions).map((section) => (
        <section key={`${section.name}-${section.start}`} aria-label={section.name ?? 'Questions'} className="space-y-4">
          {section.name && (
            <h3 className="text-sm font-semibold uppercase tracking-wide text-primary-strong">
              {section.name} <span className="font-normal normal-case text-muted">· {section.questions.length} questions</span>
            </h3>
          )}
          <ol className="space-y-4">
            {section.questions.map((question, offset) => (
              <QuestionCard
                key={`${question.id}-${attempt.status}`}
                attemptId={attempt.id}
                question={question}
                index={section.start + offset}
                open={open}
                onAnswered={onAnswered}
              />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** Consecutive questions of the same subject form a section (Physics, Chemistry, Biology…). */
function sectionsOf(questions: AttemptQuestion[]) {
  const sections: { name: string | null; start: number; questions: AttemptQuestion[] }[] = [];
  questions.forEach((question, index) => {
    const last = sections[sections.length - 1];
    if (last && last.name === question.subject) last.questions.push(question);
    else sections.push({ name: question.subject, start: index, questions: [question] });
  });
  return sections;
}

/** Rank, percentile, sections and topics of a marked attempt. */
function Analysis({ analysis }: { analysis: AttemptAnalysis }) {
  const tiles: [string, string | number, string][] = [
    ['Rank', `${analysis.rank} of ${analysis.outOf}`, 'text-primary-strong'],
    ['Percentile', analysis.percentile, 'text-primary-strong'],
    ['Right', analysis.correct, 'text-success'],
    ['Wrong', analysis.wrong, 'text-danger'],
    ['Left blank', analysis.unanswered, 'text-muted'],
  ];
  return (
    <section aria-label="Your analysis" className="space-y-4 rounded-2xl border border-line bg-white p-5">
      <h3 className="text-base font-semibold text-ink">How you did</h3>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {tiles.map(([label, value, tone]) => (
          <div key={label} className="rounded-xl bg-canvas p-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className={`mt-0.5 text-xl font-semibold ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>
      {analysis.sections.length > 1 && (
        <div>
          <h4 className="text-sm font-semibold text-ink">By subject</h4>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">
            {analysis.sections.map((section) => (
              <li key={section.name} className="rounded-xl border border-line p-3 text-sm">
                <span className="font-medium text-ink">{section.name}</span>
                <span className="mt-0.5 block text-ink">
                  {section.score} / {section.maxScore}
                </span>
                <span className="text-xs text-muted">
                  {section.correct} right · {section.wrong} wrong · {section.unanswered} blank
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {analysis.topics.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-ink">Topics to work on first</h4>
          <ul className="mt-2 divide-y divide-line">
            {analysis.topics.slice(0, 8).map((topic) => (
              <li key={`${topic.subject}-${topic.name}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium text-ink">{topic.name}</span>{' '}
                  <span className="text-xs text-muted">· {topic.subject}</span>
                </span>
                <span className={`shrink-0 font-semibold ${topic.score < 0 ? 'text-danger' : 'text-ink'}`}>
                  {topic.score} / {topic.maxScore}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

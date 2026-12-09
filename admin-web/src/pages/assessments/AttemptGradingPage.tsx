// Marking one attempt: give marks to written answers, then save or move to the next.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError, apiGet, apiSend, apiUrl } from '../../api/client';
import { useMarkNext } from '../../api/marking';
import { BackLink } from '../../components/BackLink';
import { primaryButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { attemptResponseSchema, type AttemptQuestion } from '../../contracts';
import { formatWhen } from '../../lib/dates';
import { errorText } from '../../lib/errors';
import { AnswerView } from './AnswerView';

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
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-line text-sm font-medium text-ink">
                  <span className="text-muted">{attempt.questions.indexOf(question) + 1}.</span> {question.text}
                </p>
                {question.image && (
                  <img
                    src={apiUrl(question.image)}
                    alt="Picture for this question"
                    loading="lazy"
                    className="mt-2 max-h-56 max-w-full rounded-lg border border-line bg-white object-contain"
                  />
                )}
              </div>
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

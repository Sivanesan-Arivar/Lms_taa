// The doubt box under a lesson: ask a question, see the teacher's answer, and read the
// answers to classmates' doubts (their names are never shown).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageCircleQuestion } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiGet, apiSend } from '../../api/client';
import { showToast } from '../../components/Toaster';
import { lessonDoubtListResponseSchema, lessonDoubtResponseSchema, type LessonDoubt } from '../../contracts';
import { errorText } from '../../lib/errors';
import { primaryButton } from '../../lib/styles';

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function LessonDoubts({ lessonId }: { lessonId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ['lesson-doubts', lessonId];
  const [question, setQuestion] = useState('');
  const doubts = useQuery({
    queryKey,
    queryFn: ({ signal }) => apiGet(`/student/lessons/${lessonId}/doubts`, lessonDoubtListResponseSchema, { signal }),
    retry: false,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const ask = useMutation({
    mutationFn: () => apiSend('POST', `/student/lessons/${lessonId}/doubts`, { question }, lessonDoubtResponseSchema),
    onSuccess: async () => {
      setQuestion('');
      showToast('Doubt sent to your teacher');
      await refresh();
    },
  });
  const withdraw = useMutation({
    mutationFn: (id: string) => apiSend('DELETE', `/student/doubts/${id}`, undefined),
    onSuccess: async () => {
      showToast('Doubt taken back');
      await refresh();
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    ask.mutate();
  }

  const list = doubts.data?.data ?? [];
  const error = ask.error ?? withdraw.error;

  return (
    <section aria-labelledby={`doubts-${lessonId}`} className="mt-6 border-t border-line pt-5">
      <h3 id={`doubts-${lessonId}`} className="flex items-center gap-2 text-base font-semibold text-ink">
        <MessageCircleQuestion size={18} aria-hidden="true" className="text-primary-strong" /> Doubts
      </h3>
      <p className="mt-1 text-sm text-muted">Stuck on something? Ask your teacher. Answers are shared with the class, without your name.</p>

      <form onSubmit={onSubmit} className="mt-3">
        <label htmlFor={`ask-${lessonId}`} className="sr-only">
          Your doubt
        </label>
        <textarea
          id={`ask-${lessonId}`}
          required
          minLength={5}
          maxLength={2000}
          rows={3}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Type your doubt about this lesson…"
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {errorText(error)}
          </p>
        )}
        <div className="mt-2 flex justify-end">
          <button type="submit" disabled={ask.isPending || question.trim().length < 5} className={primaryButton}>
            {ask.isPending ? 'Sending…' : 'Ask doubt'}
          </button>
        </div>
      </form>

      {doubts.isError && <p className="mt-3 text-sm text-muted">Doubts could not be loaded. Try again shortly.</p>}
      {list.length > 0 && (
        <ul className="mt-4 space-y-3">
          {list.map((doubt) => (
            <DoubtItem key={doubt.id} doubt={doubt} busy={withdraw.isPending} onWithdraw={() => withdraw.mutate(doubt.id)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function DoubtItem({ doubt, busy, onWithdraw }: { doubt: LessonDoubt; busy: boolean; onWithdraw: () => void }) {
  return (
    <li className="rounded-xl border border-line bg-canvas/50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="whitespace-pre-wrap text-sm font-medium text-ink">{doubt.question}</p>
        <span className="shrink-0 text-xs text-muted">{doubt.mine ? 'You asked' : 'A classmate asked'}</span>
      </div>
      {doubt.answer ? (
        <div className="mt-3 rounded-lg border-l-4 border-success bg-white px-3 py-2">
          <p className="whitespace-pre-wrap text-sm text-ink">{doubt.answer}</p>
          <p className="mt-1 text-xs text-muted">
            {doubt.answeredBy ?? 'Your teacher'}
            {doubt.answeredAt ? ` · ${when(doubt.answeredAt)}` : ''}
          </p>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted">Waiting for your teacher’s answer · asked {when(doubt.askedAt)}</p>
          {doubt.mine && (
            <button type="button" disabled={busy} onClick={onWithdraw} className="text-xs font-medium text-danger hover:underline disabled:opacity-50">
              Take back
            </button>
          )}
        </div>
      )}
    </li>
  );
}

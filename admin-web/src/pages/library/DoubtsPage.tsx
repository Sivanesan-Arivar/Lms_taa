// Doubts students asked on lessons. Open ones come first, oldest first, each with a box to
// answer it; the answer is shown to every student of that lesson.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageCircleQuestion } from 'lucide-react';
import { useState } from 'react';
import { apiSend } from '../../api/client';
import { listAll } from '../../api/resources';
import { Pill } from '../../components/Pill';
import { card, inputClass, primaryButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { DOUBT_STATUSES, doubtResponseSchema, doubtSchema, type Doubt } from '../../contracts';
import { formatWhen } from '../../lib/dates';
import { errorText } from '../../lib/errors';

type Status = (typeof DOUBT_STATUSES)[number];
const TABS: { value: Status; label: string }[] = [
  { value: 'open', label: 'Waiting for an answer' },
  { value: 'answered', label: 'Answered' },
];

export function DoubtsPage() {
  const [status, setStatus] = useState<Status>('open');
  const list = useQuery({
    queryKey: ['doubts', status],
    queryFn: ({ signal }) => listAll(`/doubts?status=${status}`, doubtSchema, signal),
    retry: false,
  });
  const rows = list.data?.rows ?? [];

  return (
    <div className="space-y-4">
      <section className={`${card} p-5`}>
        <h2 className="text-base font-semibold text-ink">Doubts</h2>
        <p className="mt-1 text-sm text-muted">
          Questions students asked on lessons. Your answer is shown to every student of that lesson, without the asker’s name.
        </p>
        <div role="tablist" aria-label="Doubts" className="mt-4 flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={status === tab.value}
              onClick={() => setStatus(tab.value)}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium ${
                status === tab.value ? 'bg-primary text-white' : 'border border-line text-ink hover:bg-primary-soft'
              }`}
            >
              {tab.label}
              {status === tab.value && list.data ? ` (${list.data.total})` : ''}
            </button>
          ))}
        </div>
      </section>

      {list.isPending && <p className="text-sm text-muted">Loading…</p>}
      {list.isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(list.error)}
        </p>
      )}
      {list.isSuccess && rows.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center text-sm text-muted">
          {status === 'open' ? 'No doubts waiting. Well done!' : 'No answered doubts yet.'}
        </p>
      )}
      <ul className="space-y-3">
        {rows.map((doubt) => (
          <DoubtCard key={doubt.id} doubt={doubt} />
        ))}
      </ul>
    </div>
  );
}

function DoubtCard({ doubt }: { doubt: Doubt }) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState(doubt.answer ?? '');
  const [confirming, setConfirming] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['doubts'] });

  const save = useMutation({
    mutationFn: () => apiSend('PUT', `/doubts/${doubt.id}/answer`, { answer }, doubtResponseSchema),
    onSuccess: async () => {
      showToast(doubt.answer ? 'Answer updated' : 'Answer sent');
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: () => apiSend('DELETE', `/doubts/${doubt.id}`, undefined),
    onSuccess: async () => {
      showToast('Doubt removed');
      await refresh();
    },
  });
  const error = save.error ?? remove.error;

  return (
    <li className={`${card} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <MessageCircleQuestion size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-primary-strong" />
          <div className="min-w-0">
            <p className="whitespace-pre-wrap text-sm font-medium text-ink">{doubt.question}</p>
            <p className="mt-1 text-xs text-muted">
              {doubt.student.fullName} · {doubt.course.title} › {doubt.lesson.title} · {formatWhen(doubt.askedAt)}
            </p>
          </div>
        </div>
        {doubt.answer ? <Pill tone="good">Answered by {doubt.answeredBy ?? 'staff'}</Pill> : <Pill tone="warn">Waiting</Pill>}
      </div>

      <form
        className="mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <label className="block text-sm font-medium text-ink">
          {doubt.answer ? 'Answer' : 'Your answer'}
          <textarea required rows={3} maxLength={5000} value={answer} onChange={(event) => setAnswer(event.target.value)} className={inputClass} />
        </label>
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {errorText(error)}
          </p>
        )}
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {confirming ? (
            <button type="button" disabled={remove.isPending} onClick={() => remove.mutate()} className="rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-white">
              Confirm delete
            </button>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className={smallButton}>
              Delete
            </button>
          )}
          <button type="submit" disabled={save.isPending || answer.trim() === '' || answer === doubt.answer} className={primaryButton}>
            {save.isPending ? 'Saving…' : doubt.answer ? 'Update answer' : 'Send answer'}
          </button>
        </div>
      </form>
    </li>
  );
}

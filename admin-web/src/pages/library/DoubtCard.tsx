// One doubt: who asked (with their classes), where (course › lesson), how long it has waited,
// and the answer box.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Clock } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { apiSend } from '../../api/client';
import { Pill } from '../../components/Pill';
import { card, inputClass, primaryButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { doubtResponseSchema, type Doubt } from '../../contracts';
import { formatWhen } from '../../lib/dates';
import { errorText } from '../../lib/errors';
import { initials } from '../../lib/initials';
import { waitingFor } from './doubtFilters';

const toneClass = { fresh: 'bg-success-soft text-success', waiting: 'bg-amber-100 text-amber-800', late: 'bg-danger-soft text-danger' };

export const DoubtCard = forwardRef<HTMLTextAreaElement, { doubt: Doubt; now: Date; onAnswered?: () => void }>(function DoubtCard(
  { doubt, now, onAnswered },
  answerRef,
) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState(doubt.answer ?? '');
  const [confirming, setConfirming] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['doubts'] });
  const waited = waitingFor(doubt.askedAt, now);

  const save = useMutation({
    mutationFn: () => apiSend('PUT', `/doubts/${doubt.id}/answer`, { answer }, doubtResponseSchema),
    onSuccess: async () => {
      showToast(doubt.answer ? 'Answer updated' : `Answer sent to ${doubt.student.fullName}`);
      onAnswered?.();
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
    <li className={`${card} overflow-hidden`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-canvas/40 px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white" aria-hidden="true">
            {initials(doubt.student.fullName)}
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-ink">{doubt.student.fullName}</p>
            <p className="truncate text-xs text-muted">{doubt.student.email}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {doubt.student.classes.length === 0 && <span className="text-xs text-muted">No class</span>}
              {doubt.student.classes.map((group) => (
                <span key={group.id} className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary-strong">
                  {group.name}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          {doubt.answer ? (
            <Pill tone="good">Answered by {doubt.answeredBy ?? 'staff'}</Pill>
          ) : (
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${toneClass[waited.tone]}`}>
              <Clock size={12} aria-hidden="true" /> Waiting {waited.text}
            </span>
          )}
          <span className="text-xs text-muted">Asked {formatWhen(doubt.askedAt)}</span>
        </div>
      </div>

      <div className="px-5 py-4">
        <p className="flex items-center gap-1.5 text-xs font-medium text-primary-strong">
          <BookOpen size={13} aria-hidden="true" /> {doubt.course.title} › {doubt.lesson.title}
        </p>
        <p className="mt-2 whitespace-pre-wrap text-sm font-medium text-ink">{doubt.question}</p>

        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <label className="block text-sm font-medium text-ink">
            {doubt.answer ? 'Answer' : 'Your answer'}
            <textarea ref={answerRef} required rows={3} maxLength={5000} value={answer} onChange={(event) => setAnswer(event.target.value)} className={inputClass} />
          </label>
          <p className="mt-1 text-xs text-muted">Every student of this lesson will see the answer, without {doubt.student.fullName}'s name.</p>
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
              {save.isPending ? 'Saving…' : doubt.answer ? 'Update answer' : 'Send & next'}
            </button>
          </div>
        </form>
      </div>
    </li>
  );
});

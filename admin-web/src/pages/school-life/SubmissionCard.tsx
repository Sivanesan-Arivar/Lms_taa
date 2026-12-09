// One student's handed-in work on an assignment, with the window to mark it.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Paperclip } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiSend, apiUrl } from '../../api/client';
import { useMarkNext } from '../../api/marking';
import { Modal, ModalActions } from '../../components/Modal';
import { Pill } from '../../components/Pill';
import { inlineInputClass as inputClass, primaryButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import type { Submission } from '../../contracts';
import { formatWhen } from '../../lib/dates';
import { errorText } from '../../lib/errors';
import { ImageStrip } from './AssignmentImages';

export function SubmissionCard({
  submission,
  maxPoints,
  assignmentId,
  autoOpen = false,
}: {
  submission: Submission;
  maxPoints: number;
  assignmentId: string;
  /** Opened from the marking queue: show the marking window straight away. */
  autoOpen?: boolean;
}) {
  const queryClient = useQueryClient();
  const [points, setPoints] = useState(submission.points === null ? '' : String(submission.points));
  const [feedback, setFeedback] = useState(submission.feedback);
  const [marking, setMarking] = useState(autoOpen);
  const markNext = useMarkNext();
  const grade = useMutation({
    mutationFn: (_next: boolean) =>
      apiSend('POST', `/submissions/${submission.id}/grade`, {
        points: Number(points),
        feedback: feedback.trim() || undefined,
      }),
    onSuccess: async (_data, next) => {
      showToast(`Mark saved for ${submission.student.fullName}`);
      setMarking(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['assignment', assignmentId] }),
        queryClient.invalidateQueries({ queryKey: ['assignments'] }),
        queryClient.invalidateQueries({ queryKey: ['marking-queue'] }),
      ]);
      if (next) await markNext(submission.id);
    },
  });
  const name = submission.student.fullName;

  function openMarking() {
    grade.reset();
    setPoints(submission.points === null ? '' : String(submission.points));
    setFeedback(submission.feedback);
    setMarking(true);
  }

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="block text-sm font-medium text-ink">{name}</span>
          <span className="block text-xs text-muted">Handed in {formatWhen(submission.submittedAt)}</span>
        </span>
        <span className="flex gap-2">
          {submission.late && <Pill tone="warn">Late</Pill>}
          {submission.gradedAt ? (
            <Pill tone="good">
              Marked {submission.points}/{maxPoints}
            </Pill>
          ) : (
            <Pill tone="info">To mark</Pill>
          )}
        </span>
      </div>
      {submission.text && (
        <p className="mt-3 whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">{submission.text}</p>
      )}
      {submission.images.length > 0 && <ImageStrip images={submission.images} label={`Photos (${submission.images.length})`} />}
      {submission.file && (
        <a
          href={apiUrl(`/submissions/${submission.id}/file`)}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline"
        >
          <Paperclip size={15} aria-hidden="true" /> {submission.file.name}
        </a>
      )}
      {submission.feedback && submission.gradedAt && (
        <p className="mt-3 rounded-xl bg-success-soft p-3 text-sm text-ink">
          <span className="font-medium">Feedback: </span>
          {submission.feedback}
        </p>
      )}
      <button type="button" onClick={openMarking} className={`${primaryButton} mt-3`}>
        {submission.gradedAt ? 'Change mark' : 'Mark'}
      </button>

      {marking && (
        <Modal title={`Mark ${name}'s work`} description={`Out of ${maxPoints} points`} onClose={() => setMarking(false)} busy={grade.isPending}>
          <form
            aria-label={`Mark ${name}'s work`}
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              grade.mutate((event.nativeEvent as SubmitEvent).submitter?.getAttribute('data-next') === 'true');
            }}
          >
            {submission.images.length > 0 && <ImageStrip images={submission.images} label="Their photos" />}
            {submission.text && (
              <div className="mb-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Their answer</p>
                <p className="mt-1.5 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">
                  {submission.text}
                </p>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
              <label className="block text-sm font-medium text-ink">
                Points
                <input
                  type="number"
                  min={0}
                  max={maxPoints}
                  required
                  value={points}
                  onChange={(event) => setPoints(event.target.value)}
                  aria-label={`Points for ${name}`}
                  className={`${inputClass} mt-1.5 block w-full`}
                />
                <span className="mt-1 block text-xs font-normal text-muted">of {maxPoints}</span>
              </label>
              <label className="block text-sm font-medium text-ink">
                Feedback <span className="font-normal text-muted">(optional)</span>
                <textarea
                  rows={4}
                  value={feedback}
                  onChange={(event) => setFeedback(event.target.value)}
                  maxLength={4000}
                  aria-label={`Feedback for ${name}`}
                  className={`${inputClass} mt-1.5 block w-full`}
                />
              </label>
            </div>
            {grade.isError && (
              <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                {errorText(grade.error)}
              </p>
            )}
            <ModalActions>
              <button type="button" onClick={() => setMarking(false)} disabled={grade.isPending} className={smallButton}>
                Cancel
              </button>
              <button type="submit" data-next="false" disabled={grade.isPending} className={smallButton}>
                Save mark
              </button>
              <button type="submit" data-next="true" disabled={grade.isPending} className={primaryButton}>
                {grade.isPending ? 'Saving…' : 'Save and mark next'}
              </button>
            </ModalActions>
          </form>
        </Modal>
      )}
    </li>
  );
}

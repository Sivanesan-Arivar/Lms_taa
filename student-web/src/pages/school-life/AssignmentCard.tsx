// One assignment: what was set, what was handed in, the feedback, and the hand-in dialog.
import { Paperclip } from 'lucide-react';
import { useState } from 'react';
import { apiUrl } from '../../api/client';
import { Pill } from '../../components/Pill';
import type { MyAssignment } from '../../contracts';
import { card, primaryButton } from '../../lib/styles';
import { HandInModal } from './HandInModal';
import { ImageStrip } from './ImageStrip';
import { useAssignmentActions } from './queries';
import { assignmentStatus, formatWhen } from './status';

export function AssignmentCard({ item }: { item: MyAssignment }) {
  const [text, setText] = useState(item.submission?.text ?? '');
  const [open, setOpen] = useState(false);
  const actions = useAssignmentActions(item.id, () => setOpen(false));
  const status = assignmentStatus(item);
  const submission = item.submission;
  const locked = Boolean(submission?.gradedAt);

  return (
    <li className={`${card} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">{item.title}</h2>
          <p className="mt-1 text-sm text-muted">
            Due {formatWhen(item.dueAt)} · {item.maxPoints} points
          </p>
        </div>
        <Pill tone={status.tone}>{status.label}</Pill>
      </div>
      {item.instructions && <p className="mt-3 whitespace-pre-wrap text-sm text-ink">{item.instructions}</p>}
      {item.images.length > 0 && <ImageStrip images={item.images} label="Pictures from your teacher" />}
      {submission && submission.images.length > 0 && <ImageStrip images={submission.images} label="Your photos" />}

      {submission?.file && (
        <a
          href={apiUrl(`/submissions/${submission.id}/file`)}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline"
        >
          <Paperclip size={15} aria-hidden="true" /> {submission.file.name}
        </a>
      )}

      {locked ? (
        <div className="mt-4 space-y-3">
          {submission?.text && (
            <p className="whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">{submission.text}</p>
          )}
          {submission?.feedback && (
            <p className="rounded-xl bg-success-soft p-3 text-sm text-ink">
              <span className="font-medium">Teacher's feedback: </span>
              {submission.feedback}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {submission?.text && (
            <p className="whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">{submission.text}</p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                actions.handIn.reset();
                actions.attach.reset();
                setText(submission?.text ?? '');
                setOpen(true);
              }}
              className={primaryButton}
            >
              {submission ? 'Change your answer' : 'Hand in work'}
            </button>
            {submission && <span className="text-xs text-muted">Last handed in {formatWhen(submission.submittedAt)}</span>}
          </div>
        </div>
      )}

      {open && !locked && (
        <HandInModal item={item} text={text} setText={setText} actions={actions} onClose={() => setOpen(false)} />
      )}
    </li>
  );
}

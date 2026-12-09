// The dialog for handing in, or changing, an assignment: written answer, photos and a file.
import { Paperclip } from 'lucide-react';
import { useRef, type FormEvent } from 'react';
import { Modal, ModalActions } from '../../components/Modal';
import { UPLOAD_TYPES, type MyAssignment } from '../../contracts';
import { errorText } from '../../lib/errors';
import { primaryButton } from '../../lib/styles';
import { HomeworkPhotos } from './HomeworkPhotos';
import type { AssignmentActions } from './queries';
import { formatWhen } from './status';
import { quietButton } from './styles';

interface HandInModalProps {
  item: MyAssignment;
  text: string;
  setText: (text: string) => void;
  actions: AssignmentActions;
  onClose: () => void;
}

export function HandInModal({ item, text, setText, actions, onClose }: HandInModalProps) {
  const { handIn, attach, addPhotos, removePhoto } = actions;
  const fileInput = useRef<HTMLInputElement>(null);
  const submission = item.submission;
  const error = handIn.error ?? attach.error ?? addPhotos.error ?? removePhoto.error;

  return (
    <Modal
      title={submission ? 'Change your answer' : 'Hand in work'}
      description={`${item.title} · due ${formatWhen(item.dueAt)}`}
      onClose={onClose}
      busy={handIn.isPending || attach.isPending}
    >
      <form
        aria-label={`Hand in ${item.title}`}
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          handIn.mutate(text);
        }}
      >
        {item.instructions && (
          <p className="mb-4 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">
            {item.instructions}
          </p>
        )}
        <label className="block text-sm font-medium text-ink">
          Your answer
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={8}
            maxLength={20_000}
            aria-label={`Your answer to ${item.title}`}
            className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
          />
        </label>
        <HomeworkPhotos images={submission?.images ?? []} addPhotos={addPhotos} removePhoto={removePhoto} />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className={quietButton}>
            <Paperclip size={15} aria-hidden="true" />
            {attach.isPending ? 'Uploading…' : submission?.file ? 'Replace file' : 'Attach a file'}
            <input
              ref={fileInput}
              type="file"
              accept={Object.keys(UPLOAD_TYPES).join(',')}
              className="sr-only"
              disabled={attach.isPending}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) attach.mutate(file);
                if (fileInput.current) fileInput.current.value = '';
              }}
            />
          </label>
          {submission?.file && <span className="text-xs text-muted">Attached: {submission.file.name}</span>}
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {errorText(error)}
          </p>
        )}
        <ModalActions>
          <button type="button" onClick={onClose} disabled={handIn.isPending} className={quietButton}>
            Cancel
          </button>
          <button type="submit" disabled={handIn.isPending || (!submission && text.trim() === '')} className={primaryButton}>
            {handIn.isPending ? 'Saving…' : submission ? 'Update answer' : 'Hand in'}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}

// Add/edit lesson form, shown in a modal over the course editor.
import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Modal, ModalActions } from '../../components/Modal';
import { smallButton } from '../../components/styles';
import type { Lesson } from '../../contracts';
import { errorText } from '../../lib/errors';
import { ACCEPTED_HINT, ACCEPTED_TYPES } from './uploads';

/** Adding or editing a lesson, in a window over the course page. */
export function LessonForm(props: {
  initial?: Lesson;
  /** Title of the window, for example "Add lesson". */
  title: string;
  submitLabel: string;
  /** Offer a file picker, so a new lesson and its video are saved in one step. */
  withFile?: boolean;
  onSubmit: (values: { title: string; content: string }, file: File | null) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(props.initial?.title ?? '');
  const [content, setContent] = useState(props.initial?.content ?? '');
  const [file, setFile] = useState<File | null>(null);
  const save = useMutation({ mutationFn: () => props.onSubmit({ title, content }, file), onSuccess: props.onCancel });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <Modal title={props.title} description={props.initial?.title} onClose={props.onCancel} busy={save.isPending}>
      <form onSubmit={onSubmit} aria-label={props.title}>
        <label className="block text-sm font-medium text-ink">
          Lesson title
          <input
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
          />
        </label>
        <label className="mt-3 block text-sm font-medium text-ink">
          Lesson text <span className="font-normal text-muted">(optional)</span>
          <textarea
            rows={5}
            maxLength={20000}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
          />
        </label>
        {props.withFile && (
          <label className="mt-3 block text-sm font-medium text-ink">
            Video or file <span className="font-normal text-muted">(optional, more can be added afterwards)</span>
            <input
              type="file"
              accept={ACCEPTED_TYPES}
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-strong"
            />
            <span className="mt-1 block text-xs font-normal text-muted">{ACCEPTED_HINT}</span>
          </label>
        )}
        {save.isError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {errorText(save.error)}
          </p>
        )}
        <ModalActions>
          <button type="button" onClick={props.onCancel} disabled={save.isPending} className={smallButton}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={save.isPending}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-60"
          >
            {save.isPending ? (file ? 'Uploading…' : 'Saving…') : props.submitLabel}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}

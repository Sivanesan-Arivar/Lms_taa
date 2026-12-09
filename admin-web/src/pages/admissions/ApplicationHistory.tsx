// "History and notes" card: add a note to an application and read its timeline.
import { useMutation } from '@tanstack/react-query';
import { MessageSquarePlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiSend } from '../../api/client';
import { card, inputClass, primaryIconButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { admissionDetailResponseSchema, type AdmissionDetail } from '../../contracts';
import { errorText } from '../../lib/errors';

export function ApplicationHistory(props: {
  /** Application id from the address. */
  id: string;
  item: AdmissionDetail;
  /** Stores the updated application and refreshes the list. */
  onSaved: (result: { data: AdmissionDetail }) => Promise<void>;
}) {
  const { id, item, onSaved } = props;
  const [note, setNote] = useState('');
  const addNote = useMutation({
    mutationFn: () => apiSend('POST', `/admissions/${id}/notes`, { text: note }, admissionDetailResponseSchema),
    onSuccess: async (result) => {
      await onSaved(result);
      setNote('');
      showToast('Note added');
    },
  });

  return (
    <section className={`${card} p-5`} aria-labelledby="history">
      <h3 id="history" className="text-base font-semibold text-ink">
        History and notes
      </h3>
      <form
        className="mt-3"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          addNote.mutate();
        }}
      >
        <label className="block text-sm font-medium text-ink">
          <span className="sr-only">New note</span>
          <textarea
            rows={3}
            maxLength={4000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What happened? For example: called the parent, test on Saturday at 10."
            className={inputClass}
          />
        </label>
        {addNote.isError && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {errorText(addNote.error)}
          </p>
        )}
        <button type="submit" disabled={addNote.isPending || note.trim() === ''} className={`${primaryIconButton} mt-2`}>
          <MessageSquarePlus size={16} aria-hidden="true" /> Add note
        </button>
      </form>
      <ol className="mt-5 space-y-3">
        {item.notes.map((entry) => (
          <li
            key={entry.id}
            className={entry.kind === 'STATUS' ? 'border-l-2 border-line pl-3 text-xs text-muted' : 'rounded-xl bg-canvas p-3'}
          >
            <p className={entry.kind === 'STATUS' ? '' : 'whitespace-pre-wrap text-sm text-ink'}>{entry.text}</p>
            <p className="mt-1 text-xs text-muted">
              {entry.author ? `${entry.author} · ` : ''}
              {new Date(entry.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Two-step removal button for lessons and files.
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { smallButton } from '../../components/styles';

/** A removal button that asks once more before it acts, so a slip of the pointer loses nothing. */
export function ConfirmButton(props: { label: string; ariaLabel: string; disabled?: boolean; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <button
        type="button"
        autoFocus
        disabled={props.disabled}
        onBlur={() => setAsking(false)}
        onClick={() => {
          setAsking(false);
          props.onConfirm();
        }}
        className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-60"
      >
        Confirm {props.label.toLowerCase()}
      </button>
    );
  }
  return (
    <button type="button" disabled={props.disabled} onClick={() => setAsking(true)} aria-label={props.ariaLabel} className={smallButton}>
      <Trash2 size={14} aria-hidden="true" /> {props.label}
    </button>
  );
}

// The add/edit dialog of a ResourceSection: one input or select per field.
import { X } from 'lucide-react';
import type { FormEvent } from 'react';
import { Modal, ModalActions } from '../Modal';
import { inputClass, smallButton } from '../styles';
import type { Field } from './types';

export function ResourceForm(props: {
  title: string;
  sectionTitle: string;
  fields: Field[];
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
  busy: boolean;
  error: string | null;
  submitLabel: string;
}) {
  const { title, fields, values, onChange, onClose, busy } = props;
  return (
    <Modal title={title} description={props.sectionTitle} onClose={onClose} busy={busy} size={fields.length > 4 ? 'lg' : 'md'}>
      <form onSubmit={props.onSubmit} aria-label={title}>
        <div className={`grid gap-4 ${fields.length > 1 ? 'sm:grid-cols-2' : ''}`}>
          {fields.map((field) => (
            <label key={field.name} className="block text-sm font-medium text-ink">
              {field.label}
              {field.optional && <span className="font-normal text-muted"> (optional)</span>}
              {field.type === 'select' ? (
                <select
                  required={!field.optional}
                  value={values[field.name] ?? ''}
                  onChange={(event) => onChange({ ...values, [field.name]: event.target.value })}
                  className={inputClass}
                >
                  {field.options?.length === 0 && <option value="">Nothing to choose from yet</option>}
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={field.type ?? 'text'}
                  required={!field.optional}
                  minLength={field.minLength}
                  autoComplete={field.type === 'password' ? 'new-password' : 'off'}
                  value={values[field.name] ?? ''}
                  onChange={(event) => onChange({ ...values, [field.name]: event.target.value })}
                  className={inputClass}
                />
              )}
              {field.hint && <span className="mt-1 block text-xs font-normal text-muted">{field.hint}</span>}
            </label>
          ))}
        </div>
        {props.error !== null && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {props.error}
          </p>
        )}
        <ModalActions>
          <button type="button" onClick={onClose} disabled={busy} className={smallButton}>
            <X size={14} aria-hidden="true" /> Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-60"
          >
            {busy ? 'Saving…' : props.submitLabel}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}

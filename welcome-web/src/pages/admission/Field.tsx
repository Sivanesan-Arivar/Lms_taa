import { useId, type ReactNode } from 'react';

/** Class of every input on the admission form. */
export const fieldClass =
  'login-field mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted';

/** A labelled form control; optional ones are marked in the label. */
export function Field(props: { label: string; hint?: string; optional?: boolean; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {props.label}
        {props.optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {props.children(id)}
      {props.hint && <p className="mt-1 text-xs text-muted">{props.hint}</p>}
    </div>
  );
}

/** A titled group of fields, divided from the one before it. */
export function Section(props: { title: string; text?: string; children: ReactNode }) {
  return (
    // The divider is on a wrapper: a border on the fieldset itself would run through its title.
    <div className="border-t border-line pt-6 first:border-t-0 first:pt-0">
      <fieldset className="space-y-4">
        <legend className="text-base font-semibold text-ink">{props.title}</legend>
        {props.text && <p className="text-sm text-muted">{props.text}</p>}
        {props.children}
      </fieldset>
    </div>
  );
}

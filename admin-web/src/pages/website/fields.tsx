// Small form parts of the website editor: text, colour, toggle, choice, panel and heading fields.
import { useId, type ReactNode } from 'react';
import { inputClass } from '../../components/styles';
import { grid } from './styles';

export function Text(props: { label: string; value: string; onChange: (value: string) => void; hint?: string; rows?: number }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {props.label}
      </label>
      {props.rows ? (
        <textarea
          id={id}
          rows={props.rows}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          className={inputClass}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          className={inputClass}
        />
      )}
      {props.hint && <p className="mt-1 text-xs text-muted">{props.hint}</p>}
    </div>
  );
}

export function Colour(props: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  const valid = /^#[0-9a-fA-F]{6}$/.test(props.value);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {props.label}
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          type="color"
          aria-label={`${props.label}: pick a colour`}
          value={valid ? props.value : '#000000'}
          onChange={(event) => props.onChange(event.target.value)}
          className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-white p-0.5"
        />
        <input
          id={id}
          type="text"
          value={props.value}
          onChange={(event) => props.onChange(event.target.value.trim())}
          className="w-28 rounded-lg border border-line bg-white px-3 py-2 font-mono text-sm text-ink"
        />
        {!valid && <span className="text-xs text-danger">Use a colour such as #27348b</span>}
      </div>
    </div>
  );
}

export function Toggle(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center gap-2.5 text-sm font-medium text-ink">
      <input
        type="checkbox"
        checked={props.checked}
        onChange={(event) => props.onChange(event.target.checked)}
        className="h-4 w-4 accent-primary"
      />
      {props.label}
    </label>
  );
}

export function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {props.label}
      </label>
      <select
        id={id}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value as T)}
        className={inputClass}
      >
        {props.options.map((option) => (
          <option key={option} value={option}>
            {option.charAt(0).toUpperCase() + option.slice(1)}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Panel(props: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h3 className="text-base font-semibold text-ink">{props.title}</h3>
      {props.description && <p className="mt-1 text-sm text-muted">{props.description}</p>}
      <div className="mt-4 space-y-4">{props.children}</div>
    </section>
  );
}

interface HeadingValue {
  eyebrow: string;
  title: string;
  subtitle: string;
}

export function HeadingFields(props: { value: HeadingValue; onChange: (patch: Partial<HeadingValue>) => void }) {
  return (
    <>
      <div className={grid}>
        <Text label="Small label above the title" value={props.value.eyebrow} onChange={(eyebrow) => props.onChange({ eyebrow })} />
        <Text label="Title" value={props.value.title} onChange={(title) => props.onChange({ title })} />
      </div>
      <Text label="Text under the title" value={props.value.subtitle} onChange={(subtitle) => props.onChange({ subtitle })} rows={2} />
    </>
  );
}

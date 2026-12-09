// Editable lists for the website editor: entries and single lines that can be added, removed and reordered.
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { smallButton } from './styles';

export const move = <T,>(items: T[], from: number, to: number): T[] => {
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
};

export function RowButtons(props: { name: string; index: number; count: number; onMove: (to: number) => void; onRemove?: () => void }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        className={smallButton}
        disabled={props.index === 0}
        onClick={() => props.onMove(props.index - 1)}
        aria-label={`Move ${props.name} up`}
      >
        <ArrowUp size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={smallButton}
        disabled={props.index === props.count - 1}
        onClick={() => props.onMove(props.index + 1)}
        aria-label={`Move ${props.name} down`}
      >
        <ArrowDown size={14} aria-hidden="true" />
      </button>
      {props.onRemove && (
        <button type="button" className={smallButton} onClick={props.onRemove} aria-label={`Remove ${props.name}`}>
          <Trash2 size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** A list of entries that can be added, removed and reordered. */
export function Items<T>(props: {
  /** What one entry is called, for example "Course". */
  name: string;
  items: T[];
  max: number;
  blank: T;
  onChange: (items: T[]) => void;
  /** `change` merges a patch into an entry that is an object; `replace` swaps the whole entry (for plain text). */
  children: (item: T, change: (patch: Partial<T>) => void, replace: (value: T) => void) => ReactNode;
}) {
  const { items, onChange, name } = props;
  return (
    <div className="space-y-3">
      {items.length === 0 && (
        <p className="rounded-lg bg-canvas px-3 py-2.5 text-sm text-muted">
          Nothing here yet. This part of the website stays hidden until you add one.
        </p>
      )}
      {items.map((item, index) => (
        <div key={index} className="rounded-xl border border-line bg-canvas/50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {name} {index + 1}
            </p>
            <RowButtons
              name={`${name} ${index + 1}`}
              index={index}
              count={items.length}
              onMove={(to) => onChange(move(items, index, to))}
              onRemove={() => onChange(items.filter((_, position) => position !== index))}
            />
          </div>
          <div className="mt-3 space-y-3">
            {props.children(
              item,
              (patch) => onChange(items.map((entry, position) => (position === index ? { ...entry, ...patch } : entry))),
              (value) => onChange(items.map((entry, position) => (position === index ? value : entry))),
            )}
          </div>
        </div>
      ))}
      <button
        type="button"
        className={smallButton}
        disabled={items.length >= props.max}
        onClick={() => onChange([...items, props.blank])}
      >
        <Plus size={14} aria-hidden="true" /> Add {name.toLowerCase()}
      </button>
    </div>
  );
}

/** A list of single lines: phone numbers, address lines, short points. */
export function Lines(props: { label: string; name: string; values: string[]; max: number; onChange: (values: string[]) => void }) {
  const { values, onChange } = props;
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink">{props.label}</legend>
      <div className="mt-1.5 space-y-2">
        {values.map((value, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              type="text"
              aria-label={`${props.name} ${index + 1}`}
              value={value}
              onChange={(event) => onChange(values.map((entry, position) => (position === index ? event.target.value : entry)))}
              className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
            />
            <RowButtons
              name={`${props.name} ${index + 1}`}
              index={index}
              count={values.length}
              onMove={(to) => onChange(move(values, index, to))}
              onRemove={() => onChange(values.filter((_, position) => position !== index))}
            />
          </div>
        ))}
        <button type="button" className={smallButton} disabled={values.length >= props.max} onClick={() => onChange([...values, ''])}>
          <Plus size={14} aria-hidden="true" /> Add {props.name.toLowerCase()}
        </button>
      </div>
    </fieldset>
  );
}

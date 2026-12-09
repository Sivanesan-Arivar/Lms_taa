// A row of toggle chips ("All", then one per value) that filters a list on the page.

interface FilterChipsProps {
  label: string;
  options: string[];
  /** The chosen value, or null for "All". */
  value: string | null;
  onChange: (value: string | null) => void;
}

const chip = 'rounded-full border px-4 py-1.5 text-sm font-medium';
const on = 'border-primary bg-primary text-white';
const off = 'border-line bg-white text-ink hover:border-primary hover:text-primary';

export function FilterChips({ label, options, value, onChange }: FilterChipsProps) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap justify-center gap-2">
      <button type="button" aria-pressed={value === null} onClick={() => onChange(null)} className={`${chip} ${value === null ? on : off}`}>
        All
      </button>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`${chip} ${value === option ? on : off}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

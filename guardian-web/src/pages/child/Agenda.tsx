// Dated calendar items grouped by day; used by the overview and the calendar.
import { CalendarDays, ClipboardList, FileCheck2 } from 'lucide-react';
import type { CalendarItem } from '../../contracts';

const kindLabel: Record<CalendarItem['kind'], string> = {
  EVENT: 'Event',
  ASSIGNMENT: 'Assignment due',
  ASSESSMENT: 'Assessment opens',
};
const kindIcon = { EVENT: CalendarDays, ASSIGNMENT: ClipboardList, ASSESSMENT: FileCheck2 };

export function Agenda({ items }: { items: CalendarItem[] }) {
  if (items.length === 0) return <p className="text-sm text-muted">Nothing is scheduled.</p>;
  const days = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const day = new Date(item.startsAt).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  return (
    <ol className="space-y-4">
      {[...days.entries()].map(([day, entries]) => (
        <li key={day}>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{day}</h3>
          <ul className="mt-2 space-y-2">
            {entries.map((item) => {
              const Icon = kindIcon[item.kind];
              return (
                <li key={`${item.kind}-${item.id}`} className="flex items-start gap-3 rounded-xl bg-canvas p-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{item.title}</span>
                    <span className="block text-xs text-muted">
                      {kindLabel[item.kind]} ·{' '}
                      {new Date(item.startsAt).toLocaleTimeString(undefined, { timeStyle: 'short' })}
                      {item.detail && item.detail !== kindLabel[item.kind] && ` · ${item.detail}`}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}

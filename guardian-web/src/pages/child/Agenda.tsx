// Dated calendar items grouped by day; used by the overview and the calendar.
import type { CalendarItem } from '../../contracts';
import { kindStyle, timeText } from './calendarKinds';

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
              const style = kindStyle[item.kind];
              const Icon = style.icon;
              return (
                <li key={`${item.kind}-${item.id}`} className="flex items-start gap-3 rounded-xl bg-canvas p-3">
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.tile}`}>
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{item.title}</span>
                    <span className="block text-xs text-muted">
                      {style.label} · {timeText(item.startsAt)}
                      {item.detail && item.detail !== style.label && ` · ${item.detail}`}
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

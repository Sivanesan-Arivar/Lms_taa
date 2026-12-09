// Pure helpers for the month calendar: the weeks of a month (Monday first) and items per day.
import type { CalendarItem } from '../../contracts';

export type DayCell = { key: string; date: Date; inMonth: boolean };

/** A local-date key such as 2026-12-09. */
export const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Monday 0 … Sunday 6. */
const mondayIndex = (date: Date) => (date.getDay() + 6) % 7;

/** Whole weeks, Monday to Sunday, covering the month; `month` is 0-based as in Date. */
export function monthWeeks(year: number, month: number): DayCell[][] {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const lead = mondayIndex(first);
  const total = lead + last.getDate() + (6 - mondayIndex(last));
  const weeks: DayCell[][] = [];
  for (let index = 0; index < total; index += 1) {
    const date = new Date(year, month, 1 - lead + index);
    if (index % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1]?.push({ key: dayKey(date), date, inMonth: date.getMonth() === month });
  }
  return weeks;
}

/** The first day of the month `delta` months away. */
export const shiftMonth = (date: Date, delta: number) => new Date(date.getFullYear(), date.getMonth() + delta, 1);

/** Items keyed by the local day they start on, each day in time order. */
export function itemsByDay(items: CalendarItem[]): Map<string, CalendarItem[]> {
  const days = new Map<string, CalendarItem[]>();
  const sorted = [...items].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  for (const item of sorted) {
    const key = dayKey(new Date(item.startsAt));
    days.set(key, [...(days.get(key) ?? []), item]);
  }
  return days;
}

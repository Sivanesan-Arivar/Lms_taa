import { describe, expect, it } from 'vitest';
import type { CalendarItem } from '../contracts';
import { dayKey, itemsByDay, monthWeeks, shiftMonth } from '../pages/school-life/monthGrid';

const item = (id: string, startsAt: string): CalendarItem => ({ id, kind: 'EVENT', title: id, startsAt, endsAt: null, detail: '' });

describe('month grid', () => {
  it('lays out December 2026 in whole weeks from Monday', () => {
    const weeks = monthWeeks(2026, 11);
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    // 1 December 2026 is a Tuesday, so the grid opens on Monday 30 November.
    expect(weeks[0]?.[0]?.key).toBe('2026-11-30');
    expect(weeks[0]?.[0]?.inMonth).toBe(false);
    expect(weeks[0]?.[1]?.key).toBe('2026-12-01');
    // 31 December is a Thursday; the last week runs to Sunday 3 January.
    expect(weeks[4]?.[6]?.key).toBe('2027-01-03');
    expect(weeks.flat().filter((cell) => cell.inMonth)).toHaveLength(31);
  });

  it('needs six weeks when a long month starts on a Sunday', () => {
    // 1 August 2027 is a Sunday.
    const weeks = monthWeeks(2027, 7);
    expect(weeks).toHaveLength(6);
    expect(weeks[0]?.[6]?.key).toBe('2027-08-01');
  });

  it('moves between months across a year end', () => {
    expect(dayKey(shiftMonth(new Date(2026, 11, 9), 1))).toBe('2027-01-01');
    expect(dayKey(shiftMonth(new Date(2026, 0, 31), -1))).toBe('2025-12-01');
  });

  it('groups items by local day in time order', () => {
    const days = itemsByDay([item('late', '2026-12-09T15:00:00'), item('early', '2026-12-09T08:00:00'), item('next', '2026-12-10T09:00:00')]);
    expect(days.get('2026-12-09')?.map((entry) => entry.id)).toEqual(['early', 'late']);
    expect(days.get('2026-12-10')).toHaveLength(1);
    expect(days.has('2026-12-11')).toBe(false);
  });
});

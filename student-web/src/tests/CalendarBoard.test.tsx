import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CalendarItem } from '../contracts';
import { CalendarBoard } from '../pages/school-life/CalendarBoard';
import { dayKey } from '../pages/school-life/monthGrid';

const today = new Date();
const at = (hour: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), hour).toISOString();
const items: CalendarItem[] = [
  { id: 'e1', kind: 'EVENT', title: 'Parents meeting', startsAt: at(10), endsAt: null, detail: '' },
  { id: 't1', kind: 'ASSESSMENT', title: 'Physics test', startsAt: at(9), endsAt: null, detail: '' },
  { id: 'a1', kind: 'ASSIGNMENT', title: 'Essay on rivers', startsAt: at(17), endsAt: null, detail: '' },
];

describe('calendar board', () => {
  it('marks today in the month grid and lists its items beside it', () => {
    render(<CalendarBoard items={items} />);
    const todayCell = document.querySelector(`[data-day="${dayKey(today)}"]`);
    expect(todayCell).toHaveAttribute('aria-current', 'date');
    expect(todayCell).toHaveAttribute('aria-pressed', 'true');
    const panel = screen.getByRole('complementary');
    expect(within(panel).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      expect.stringContaining('Physics test'),
      expect.stringContaining('Parents meeting'),
      expect.stringContaining('Essay on rivers'),
    ]);
    expect(within(todayCell as HTMLElement).getByText('+1 more')).toBeInTheDocument();
  });

  it('switches to the list view', () => {
    render(<CalendarBoard items={items} />);
    fireEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Previous month' })).not.toBeInTheDocument();
    expect(screen.getByText('Essay on rivers')).toBeInTheDocument();
  });
});

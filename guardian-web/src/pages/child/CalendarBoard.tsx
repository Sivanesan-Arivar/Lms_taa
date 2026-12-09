// Month grid and list views of calendar items, with a legend and the chosen day's items.
import { CalendarCheck, ChevronLeft, ChevronRight, LayoutGrid, List } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { CalendarItem } from '../../contracts';
import { Agenda } from './Agenda';
import { KIND_ORDER, kindStyle, timeText } from './calendarKinds';
import { dayKey, itemsByDay, monthWeeks, shiftMonth } from './monthGrid';

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Chips shown in a cell before "+N more". */
const CHIPS_PER_DAY = 2;
const ARROW_STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

const longDay = (date: Date) => date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const countText = (count: number) => (count === 0 ? 'nothing on' : count === 1 ? '1 item' : `${count} items`);

function Legend({ items }: { items: CalendarItem[] }) {
  return (
    <ul aria-label="Legend" className="flex flex-wrap gap-2">
      {KIND_ORDER.map((kind) => {
        const style = kindStyle[kind];
        const count = items.filter((item) => item.kind === kind).length;
        return (
          <li key={kind} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${style.chip}`}>
            <span className={`h-2 w-2 rounded-full ${style.dot}`} aria-hidden="true" />
            {style.legend}
            <span className="opacity-70">{count}</span>
          </li>
        );
      })}
    </ul>
  );
}

function DayPanel({ date, items }: { date: Date; items: CalendarItem[] }) {
  return (
    <aside aria-labelledby="day-panel-title" aria-live="polite" className="rounded-2xl bg-canvas p-4">
      <h4 id="day-panel-title" className="text-sm font-semibold text-ink">
        {longDay(date)}
      </h4>
      <p className="text-xs text-muted">{items.length === 0 ? 'Nothing scheduled.' : countText(items.length)}</p>
      {items.length === 0 ? (
        <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-line bg-white px-4 py-8 text-center">
          <CalendarCheck size={22} className="text-muted" aria-hidden="true" />
          <p className="mt-2 text-xs text-muted">A free day. Pick a day with coloured marks to see what is on.</p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((item) => {
            const style = kindStyle[item.kind];
            const Icon = style.icon;
            return (
              <li key={`${item.kind}-${item.id}`} className="flex items-start gap-3 rounded-xl border border-line bg-white p-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${style.tile}`}>
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{item.title}</span>
                  <span className="block text-xs text-muted">
                    {style.label} · {timeText(item.startsAt)}
                    {item.endsAt && ` – ${timeText(item.endsAt)}`}
                  </span>
                  {item.detail && item.detail !== style.label && <span className="mt-0.5 block text-xs text-ink/80">{item.detail}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}

/** Month / List toggle over the same items. `rangeNote` says which dates were loaded. */
export function CalendarBoard({ items, rangeNote }: { items: CalendarItem[]; rangeNote?: string }) {
  const [view, setView] = useState<'month' | 'list'>('month');
  const [month, setMonth] = useState(() => shiftMonth(new Date(), 0));
  const [selected, setSelected] = useState(() => new Date());
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusKey) return;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focusKey}"]`)?.focus();
    setFocusKey(null);
  }, [focusKey]);

  const todayKey = dayKey(new Date());
  const byDay = itemsByDay(items);
  const weeks = monthWeeks(month.getFullYear(), month.getMonth());
  const monthItems = items.filter((item) => {
    const date = new Date(item.startsAt);
    return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth();
  });
  const monthTitle = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const goMonth = (delta: number) => {
    const next = shiftMonth(month, delta);
    setMonth(next);
    const now = new Date();
    setSelected(next.getFullYear() === now.getFullYear() && next.getMonth() === now.getMonth() ? now : next);
  };
  const goToday = () => {
    const now = new Date();
    setMonth(shiftMonth(now, 0));
    setSelected(now);
    setFocusKey(dayKey(now));
  };
  const pick = (date: Date) => {
    setSelected(date);
    if (date.getMonth() !== month.getMonth() || date.getFullYear() !== month.getFullYear()) setMonth(shiftMonth(date, 0));
  };
  const onKey = (event: KeyboardEvent<HTMLButtonElement>, date: Date) => {
    const step = ARROW_STEP[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const target = new Date(date.getFullYear(), date.getMonth(), date.getDate() + step);
    pick(target);
    setFocusKey(dayKey(target));
  };

  const viewButton = (value: 'month' | 'list', label: string, Icon: typeof List) => (
    <button
      type="button"
      aria-pressed={view === value}
      onClick={() => setView(value)}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
        view === value ? 'bg-white text-primary-strong shadow-sm' : 'text-muted hover:text-ink'
      }`}
    >
      <Icon size={15} aria-hidden="true" /> {label}
    </button>
  );
  const navButton = 'inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-primary-soft';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Legend items={view === 'month' ? monthItems : items} />
        <div role="group" aria-label="Calendar view" className="inline-flex rounded-xl bg-canvas p-1">
          {viewButton('month', 'Month', LayoutGrid)}
          {viewButton('list', 'List', List)}
        </div>
      </div>
      {rangeNote && <p className="text-xs text-muted">{rangeNote}</p>}

      {view === 'list' ? (
        items.length === 0 ? (
          <p className="text-sm text-muted">Nothing is scheduled.</p>
        ) : (
          <Agenda items={items} />
        )
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-ink" aria-live="polite">
                {monthTitle}
              </h3>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={goToday} className="h-9 rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink hover:bg-primary-soft">
                  Today
                </button>
                <button type="button" onClick={() => goMonth(-1)} aria-label="Previous month" className={navButton}>
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => goMonth(1)} aria-label="Next month" className={navButton}>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div ref={gridRef} role="group" aria-label={`${monthTitle}, use the arrow keys to move between days`} className="overflow-hidden rounded-2xl border border-line">
              <div className="grid grid-cols-7 bg-canvas" aria-hidden="true">
                {WEEKDAY_NAMES.map((name, index) => (
                  <span key={name} className={`py-2 text-center text-[11px] font-semibold uppercase tracking-wide ${index > 4 ? 'text-accent' : 'text-muted'}`}>
                    <span className="sm:hidden">{name.charAt(0)}</span>
                    <span className="hidden sm:inline">{name}</span>
                  </span>
                ))}
              </div>
              {weeks.map((week) => (
                <div key={week[0]?.key} className="grid grid-cols-7 border-t border-line">
                  {week.map((cell) => {
                    const dayItems = byDay.get(cell.key) ?? [];
                    const isToday = cell.key === todayKey;
                    const isSelected = cell.key === dayKey(selected);
                    const extra = dayItems.length - CHIPS_PER_DAY;
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        data-day={cell.key}
                        onClick={() => pick(cell.date)}
                        onKeyDown={(event) => onKey(event, cell.date)}
                        aria-pressed={isSelected}
                        aria-current={isToday ? 'date' : undefined}
                        aria-label={`${longDay(cell.date)}${isToday ? ', today' : ''}: ${countText(dayItems.length)}`}
                        className={`relative flex min-h-14 flex-col items-stretch gap-1 border-l border-line p-1 text-left first:border-l-0 focus-visible:z-10 sm:min-h-24 sm:p-1.5 ${
                          isSelected ? 'bg-primary-soft' : cell.inMonth ? 'bg-white hover:bg-primary-soft/50' : 'bg-canvas/60 hover:bg-primary-soft/40'
                        } ${isSelected ? 'ring-2 ring-inset ring-primary' : ''}`}
                      >
                        <span
                          className={`flex h-6 w-6 items-center justify-center self-center rounded-full text-xs font-semibold sm:self-start ${
                            isToday ? 'bg-primary text-white' : cell.inMonth ? 'text-ink' : 'text-muted/60'
                          }`}
                        >
                          {cell.date.getDate()}
                        </span>
                        {dayItems.length > 0 && (
                          <>
                            <span className="flex justify-center gap-0.5 sm:hidden" aria-hidden="true">
                              {dayItems.slice(0, 3).map((item) => (
                                <span key={`${item.kind}-${item.id}`} className={`h-1.5 w-1.5 rounded-full ${kindStyle[item.kind].dot}`} />
                              ))}
                            </span>
                            <span className="hidden flex-col gap-0.5 sm:flex" aria-hidden="true">
                              {dayItems.slice(0, CHIPS_PER_DAY).map((item) => (
                                <span
                                  key={`${item.kind}-${item.id}`}
                                  className={`flex items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium ${kindStyle[item.kind].chip}`}
                                >
                                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${kindStyle[item.kind].dot}`} />
                                  <span className="truncate">{item.title}</span>
                                </span>
                              ))}
                              {extra > 0 && <span className="px-1.5 text-[11px] font-medium text-muted">+{extra} more</span>}
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            {monthItems.length === 0 && <p className="mt-3 text-sm text-muted">Nothing is scheduled in {monthTitle}.</p>}
          </div>
          <DayPanel date={selected} items={byDay.get(dayKey(selected)) ?? []} />
        </div>
      )}
    </div>
  );
}

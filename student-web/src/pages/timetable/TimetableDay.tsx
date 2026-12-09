// Day view of the timetable: weekday chips and the chosen day's classes on a time rail.
import { Coffee, MapPin, UserRound, Video } from 'lucide-react';
import { WEEKDAYS, type TimetableSlot } from '../../contracts';
import { classesOn, durationText, minuteOfDay, minutesOf, slotTitle, subjectTone } from './timetableView';

export function DayChips({
  weekdays,
  slots,
  today,
  selected,
  onSelect,
}: {
  weekdays: number[];
  slots: TimetableSlot[];
  today: number;
  selected: number;
  onSelect: (weekday: number) => void;
}) {
  return (
    // pt-2 leaves room for the "Today" tag, which sits above its chip; the row scrolls on phones
    // without showing a scrollbar.
    <div
      role="group"
      aria-label="Choose a day"
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {weekdays.map((weekday) => {
        const day = WEEKDAYS[weekday - 1] ?? '';
        const count = slots.filter((slot) => slot.weekday === weekday).length;
        const active = weekday === selected;
        return (
          <button
            key={weekday}
            type="button"
            aria-pressed={active}
            aria-current={weekday === today ? 'date' : undefined}
            aria-label={`${day}${weekday === today ? ' (today)' : ''}, ${count === 1 ? '1 class' : `${count} classes`}`}
            onClick={() => onSelect(weekday)}
            className={`relative flex min-w-[4.25rem] shrink-0 flex-col items-center rounded-2xl border px-3 py-2 text-center ${
              active
                ? 'border-primary bg-primary text-white shadow-md'
                : weekday === today
                  ? 'border-primary bg-primary-soft text-primary-strong hover:bg-white'
                  : 'border-line bg-white text-ink hover:border-primary hover:bg-primary-soft'
            }`}
          >
            <span className="text-[11px] font-semibold uppercase tracking-wide">{day.slice(0, 3)}</span>
            <span className={`mt-0.5 text-xs ${active ? 'text-white/80' : 'text-muted'}`}>
              {count === 0 ? 'Free' : count === 1 ? '1 class' : `${count} classes`}
            </span>
            {weekday === today && (
              <span
                aria-hidden="true"
                className={`absolute -top-1.5 rounded-full px-1.5 text-[10px] font-semibold ${active ? 'bg-white text-primary' : 'bg-primary text-white'}`}
              >
                Today
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function JoinLink({ url, large = false }: { url: string; large?: boolean }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-1.5 rounded-lg bg-success font-semibold text-white hover:opacity-90 ${
        large ? 'px-4 py-2.5 text-sm' : 'px-3 py-1.5 text-xs'
      }`}
    >
      <Video size={large ? 16 : 14} aria-hidden="true" /> Join live class
    </a>
  );
}

function ClassCard({ slot, state }: { slot: TimetableSlot; state: 'live' | 'done' | 'later' }) {
  const tone = subjectTone(slotTitle(slot));
  const length = minutesOf(slot.endTime) - minutesOf(slot.startTime);
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border bg-white p-4 pl-5 ${
        state === 'live' ? 'border-success ring-2 ring-success/20' : 'border-line'
      } ${state === 'done' ? 'opacity-60' : ''}`}
    >
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${tone.bar}`} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-semibold text-ink">{slotTitle(slot)}</h4>
            {state === 'live' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
                <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" /> Live now
              </span>
            )}
            {state === 'done' && <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-medium text-muted">Done</span>}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {slot.startTime}–{slot.endTime} · {durationText(length)}
            {slot.subject ? ` · ${slot.className}` : ''}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink">
            {slot.teacher && (
              <span className="inline-flex items-center gap-1">
                <UserRound size={13} className="text-muted" aria-hidden="true" /> {slot.teacher.fullName}
              </span>
            )}
            {slot.room && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={13} className="text-muted" aria-hidden="true" /> {slot.room}
              </span>
            )}
            {slot.meetingUrl && state !== 'live' && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${tone.soft} ${tone.text}`}
                title="The Join button appears when the class starts"
              >
                <Video size={12} aria-hidden="true" /> Online
              </span>
            )}
          </div>
        </div>
        {slot.meetingUrl && state === 'live' && <JoinLink url={slot.meetingUrl} />}
      </div>
    </div>
  );
}

/** The rail runs from the first dot to the last one. */
const railSpan = (index: number, count: number) =>
  index === 0 ? 'top-4 -bottom-3' : index === count - 1 ? '-top-3 h-7' : '-top-3 -bottom-3';

/** The chosen day's classes on a vertical time rail, with free gaps between them. */
export function DayTimeline({
  slots,
  weekday,
  today,
  now,
  live,
}: {
  slots: TimetableSlot[];
  weekday: number;
  today: number;
  now: Date;
  live: TimetableSlot[];
}) {
  const classes = classesOn(slots, weekday);
  const day = WEEKDAYS[weekday - 1] ?? '';
  if (classes.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-6 py-12 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Coffee size={22} aria-hidden="true" />
        </span>
        <p className="mt-3 text-sm font-semibold text-ink">No classes on {day}</p>
        <p className="mt-1 text-xs text-muted">Enjoy the free time, or catch up on revision.</p>
      </div>
    );
  }
  const minute = minuteOfDay(now);
  return (
    <ol aria-label={`${day} classes`} className="space-y-3">
      {classes.map((slot, index) => {
        const isLive = live.includes(slot);
        const state = isLive ? 'live' : weekday === today && minutesOf(slot.endTime) <= minute ? 'done' : 'later';
        const previous = classes[index - 1];
        const gap = previous ? minutesOf(slot.startTime) - minutesOf(previous.endTime) : 0;
        const tone = subjectTone(slotTitle(slot));
        return (
          <li key={slot.id}>
            {gap >= 15 && (
              <p className="mb-3 ml-[4.75rem] flex items-center gap-2 text-xs text-muted sm:ml-[6rem]">
                <Coffee size={13} aria-hidden="true" /> Free · {durationText(gap)}
              </p>
            )}
            <div className="flex gap-3 sm:gap-4">
              <div className="flex w-16 shrink-0 flex-col items-end pt-3 text-right sm:w-20">
                <span className="text-sm font-semibold text-ink">{slot.startTime}</span>
                <span className="text-xs text-muted">{slot.endTime}</span>
              </div>
              <div className="relative flex w-3 shrink-0 justify-center" aria-hidden="true">
                {classes.length > 1 && <span className={`absolute w-px bg-line ${railSpan(index, classes.length)}`} />}
                <span className="relative mt-4 flex h-3 w-3">
                  {isLive && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />}
                  <span className={`relative inline-flex h-3 w-3 rounded-full ring-4 ring-white ${isLive ? 'bg-success' : tone.bar}`} />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <ClassCard slot={slot} state={state} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

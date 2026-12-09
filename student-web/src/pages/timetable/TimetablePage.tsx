// Student timetable: a "live now / next class" hero, then a day timeline or the whole week.
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CalendarRange, Clock, MapPin, UserRound, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiGet } from '../../api/client';
import { WEEKDAYS, myTimetableResponseSchema, type TimetableSlot } from '../../contracts';
import { DayChips, DayTimeline } from './TimetableDay';
import { WeekGrid } from './TimetableWeek';
import {
  classesOn,
  durationText,
  isoWeekday,
  minuteOfDay,
  minutesOf,
  progressOf,
  shownWeekdays,
  slotTitle,
  startsText,
  subjectTone,
} from './timetableView';

/** Minutes before the start when the Join button appears. */
const JOIN_EARLY_MINUTES = 10;

/** Live: within the class (or just before it); next: the first class still to come this week. */
export function liveAndNext(slots: TimetableSlot[], now: Date) {
  const today = isoWeekday(now);
  const minute = now.getHours() * 60 + now.getMinutes();
  const live = slots.filter(
    (slot) => slot.weekday === today && minute >= minutesOf(slot.startTime) - JOIN_EARLY_MINUTES && minute < minutesOf(slot.endTime),
  );
  const WEEK = 7 * 1440;
  const upcoming = slots
    .filter((slot) => !live.includes(slot))
    .map((slot) => {
      // Minutes until it next starts; a class earlier today comes round again next week.
      const wait = ((slot.weekday - today + 7) % 7) * 1440 + minutesOf(slot.startTime) - minute;
      return { slot, wait: wait <= 0 ? wait + WEEK : wait };
    })
    .sort((a, b) => a.wait - b.wait);
  return { live, next: upcoming[0]?.slot ?? null };
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function Meta({ slot }: { slot: TimetableSlot }) {
  return (
    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-white/85">
      <span className="inline-flex items-center gap-1">
        <Clock size={12} aria-hidden="true" /> {slot.startTime}–{slot.endTime}
      </span>
      {slot.teacher && (
        <span className="inline-flex items-center gap-1">
          <UserRound size={12} aria-hidden="true" /> {slot.teacher.fullName}
        </span>
      )}
      {slot.room && (
        <span className="inline-flex items-center gap-1">
          <MapPin size={12} aria-hidden="true" /> {slot.room}
        </span>
      )}
      {slot.meetingUrl && (
        <span className="inline-flex items-center gap-1">
          <Video size={12} aria-hidden="true" /> Online
        </span>
      )}
    </p>
  );
}

function LiveCard({ slot, now }: { slot: TimetableSlot; now: Date }) {
  const minute = minuteOfDay(now);
  const start = minutesOf(slot.startTime);
  const progress = progressOf(slot, now);
  return (
    <div className="rounded-2xl bg-white/12 p-4 ring-1 ring-white/25 backdrop-blur">
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-white">
        <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
        </span>
        Live now
      </p>
      <p className="mt-1.5 text-xl font-semibold">{slotTitle(slot)}</p>
      <Meta slot={slot} />
      <div
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/20"
        role="progressbar"
        aria-label="Class progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
      >
        <div className="h-full rounded-full bg-emerald-300" style={{ width: `${progress}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium">
          {minute < start ? `Starts in ${durationText(start - minute)}` : `Ends in ${durationText(minutesOf(slot.endTime) - minute)}`}
        </p>
        {slot.meetingUrl ? (
          <a
            href={slot.meetingUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-success shadow-sm hover:bg-success-soft"
          >
            <Video size={16} aria-hidden="true" /> Join live class
          </a>
        ) : (
          <p className="text-sm text-white/85">In person{slot.room ? `, ${slot.room}` : ''}.</p>
        )}
      </div>
    </div>
  );
}

function NextCard({ slot, now, compact }: { slot: TimetableSlot; now: Date; compact: boolean }) {
  const today = isoWeekday(now);
  const tone = subjectTone(slotTitle(slot));
  if (compact) {
    return (
      <p className="flex flex-wrap items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm">
        <span className="text-white/75">Then</span>
        <span className="font-semibold">{slotTitle(slot)}</span>
        <span className="text-white/75">· {startsText(slot, now)}</span>
      </p>
    );
  }
  return (
    <div className="rounded-2xl bg-white/12 p-4 ring-1 ring-white/25 backdrop-blur">
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/85">
        <span className={`h-2.5 w-2.5 rounded-full ${tone.bar}`} aria-hidden="true" /> Next class
      </p>
      <p className="mt-1.5 text-xl font-semibold">{slotTitle(slot)}</p>
      <p className="mt-0.5 text-xs text-white/80">{slot.weekday === today ? 'Today' : WEEKDAYS[slot.weekday - 1]}</p>
      <Meta slot={slot} />
      <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-semibold text-primary-strong">
        <Clock size={14} aria-hidden="true" /> {startsText(slot, now)}
      </p>
    </div>
  );
}

type View = 'day' | 'week';

/** The student's week: live and next class up top, then one day or the whole week. */
export function TimetablePage() {
  const now = useNow();
  const [view, setView] = useState<View>('day');
  const [chosenDay, setChosenDay] = useState<number | null>(null);
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-timetable'],
    queryFn: ({ signal }) => apiGet('/student/timetable', myTimetableResponseSchema, { signal }),
    retry: false,
  });
  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        Your timetable could not be loaded. Try again shortly.
      </p>
    );
  }
  const slots = data.data;
  const today = isoWeekday(now);
  const selectedDay = chosenDay ?? today;
  const { live, next } = liveAndNext(slots, now);
  const weekdays = shownWeekdays(slots);
  if (!weekdays.includes(today)) weekdays.push(today);
  const todayCount = classesOn(slots, today).length;
  const dateText = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  const viewButton = (value: View, label: string, Icon: typeof CalendarDays) => (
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

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary p-5 text-white sm:p-6" aria-labelledby="timetable-title">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-white/75">{dateText}</p>
            <h2 id="timetable-title" className="mt-1 text-2xl font-semibold">
              Timetable
            </h2>
            <p className="mt-1 text-sm text-white/85">
              {slots.length === 0
                ? 'Your classes will appear here once they are published.'
                : todayCount === 0
                  ? 'No classes today. Online classes get a Join button when they start.'
                  : `${todayCount === 1 ? '1 class' : `${todayCount} classes`} today. Online classes get a Join button when they start.`}
            </p>
          </div>
          {(live.length > 0 || next) && (
            <div aria-label="Now and next" role="region" className="space-y-3" aria-live="polite">
              {live.map((slot) => (
                <LiveCard key={slot.id} slot={slot} now={now} />
              ))}
              {next && <NextCard slot={next} now={now} compact={live.length > 0} />}
            </div>
          )}
        </div>
      </section>

      {slots.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary">
            <CalendarDays size={26} aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-ink">No timetable yet</p>
          <p className="mt-1 text-sm text-muted">Your academy has not published a timetable for your classes yet.</p>
        </div>
      ) : (
        <section className="rounded-2xl border border-line bg-white p-4 sm:p-5" aria-label="Classes">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-ink">
              {view === 'day' ? `${WEEKDAYS[selectedDay - 1]}${selectedDay === today ? ' · Today' : ''}` : 'Whole week'}
            </h3>
            <div role="group" aria-label="Timetable view" className="inline-flex rounded-xl bg-canvas p-1">
              {viewButton('day', 'Day', CalendarDays)}
              {viewButton('week', 'Week', CalendarRange)}
            </div>
          </div>
          {view === 'day' ? (
            <div className="space-y-5">
              <DayChips weekdays={weekdays} slots={slots} today={today} selected={selectedDay} onSelect={setChosenDay} />
              <DayTimeline slots={slots} weekday={selectedDay} today={today} now={now} live={live} />
            </div>
          ) : (
            <WeekGrid
              slots={slots}
              weekdays={weekdays}
              today={today}
              live={live}
              onOpenDay={(weekday) => {
                setChosenDay(weekday);
                setView('day');
              }}
            />
          )}
        </section>
      )}
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { MapPin, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiGet } from '../api/client';
import { WEEKDAYS, myTimetableResponseSchema, type TimetableSlot } from '../contracts';

/** Minutes before the start when the Join button appears. */
const JOIN_EARLY_MINUTES = 10;

const minutesOf = (clock: string) => {
  const [hours, minutes] = clock.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
};
/** Monday is 1, Sunday 7, as in the timetable. */
const isoWeekday = (date: Date) => ((date.getDay() + 6) % 7) + 1;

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

function SlotLine({ slot, live }: { slot: TimetableSlot; live: boolean }) {
  return (
    <li className={`rounded-xl border p-3 ${live ? 'border-success bg-success-soft' : 'border-line bg-white'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{slot.subject?.name ?? slot.className}</p>
          <p className="text-xs text-muted">
            {slot.startTime}–{slot.endTime}
            {slot.teacher ? ` · ${slot.teacher.fullName}` : ''}
          </p>
          {slot.room && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
              <MapPin size={12} aria-hidden="true" /> {slot.room}
            </p>
          )}
        </div>
        {slot.meetingUrl && live && (
          <a
            href={slot.meetingUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-success px-3 py-1.5 text-xs font-semibold text-white"
          >
            <Video size={14} aria-hidden="true" /> Join live class
          </a>
        )}
        {slot.meetingUrl && !live && (
          <span className="inline-flex items-center gap-1 text-xs text-muted" title="The Join button appears when the class starts">
            <Video size={13} aria-hidden="true" /> Online
          </span>
        )}
      </div>
    </li>
  );
}

/** The student's week: each day's classes, with Join for a live class that is on now. */
export function TimetablePage() {
  const now = useNow();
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
  const { live, next } = liveAndNext(slots, now);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary p-6 text-white">
        <h2 className="text-xl font-semibold">Timetable</h2>
        <p className="mt-1 text-sm">Your classes every week. Online classes get a Join button when they start.</p>
      </section>

      {slots.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center text-sm text-muted">
          Your academy has not published a timetable for your classes yet.
        </p>
      ) : (
        <>
          {(live.length > 0 || next) && (
            <section aria-label="Now and next" className="grid gap-4 md:grid-cols-2">
              {live.map((slot) => (
                <div key={slot.id} className="rounded-2xl border-2 border-success bg-white p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-success">Live now</p>
                  <p className="mt-1 text-lg font-semibold text-ink">{slot.subject?.name ?? slot.className}</p>
                  <p className="text-sm text-muted">
                    {slot.startTime}–{slot.endTime}
                    {slot.teacher ? ` · ${slot.teacher.fullName}` : ''}
                  </p>
                  {slot.meetingUrl ? (
                    <a
                      href={slot.meetingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-4 inline-flex items-center gap-2 rounded-lg bg-success px-4 py-2.5 text-sm font-semibold text-white"
                    >
                      <Video size={16} aria-hidden="true" /> Join live class
                    </a>
                  ) : (
                    <p className="mt-3 text-sm text-ink">In person{slot.room ? `, ${slot.room}` : ''}.</p>
                  )}
                </div>
              ))}
              {next && (
                <div className="rounded-2xl border border-line bg-white p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary-strong">Next class</p>
                  <p className="mt-1 text-lg font-semibold text-ink">{next.subject?.name ?? next.className}</p>
                  <p className="text-sm text-muted">
                    {next.weekday === today ? 'Today' : WEEKDAYS[next.weekday - 1]} {next.startTime}–{next.endTime}
                    {next.teacher ? ` · ${next.teacher.fullName}` : ''}
                  </p>
                </div>
              )}
            </section>
          )}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {WEEKDAYS.map((day, index) => {
              const weekday = index + 1;
              const todays = slots.filter((slot) => slot.weekday === weekday);
              if (todays.length === 0 && weekday > 6) return null;
              return (
                <section
                  key={day}
                  aria-label={day}
                  className={`rounded-2xl border p-4 ${weekday === today ? 'border-primary bg-primary-soft/40' : 'border-line bg-white'}`}
                >
                  <h3 className="text-sm font-semibold text-ink">
                    {day}
                    {weekday === today && <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-[11px] text-white">Today</span>}
                  </h3>
                  {todays.length === 0 ? (
                    <p className="mt-2 text-xs text-muted">No classes.</p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {todays.map((slot) => (
                        <SlotLine key={slot.id} slot={slot} live={live.includes(slot)} />
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

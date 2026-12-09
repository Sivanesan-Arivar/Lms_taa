// The dashboard's "Today" card: today's classes in order, with the live one marked and its Join
// button, and a link to the whole timetable. Shares the timetable page's cached request.
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiGet } from '../../api/client';
import { myTimetableResponseSchema } from '../../contracts';
import { liveAndNext } from './TimetablePage';
import { classesOn, isoWeekday, minuteOfDay, minutesOf, slotTitle, startsText, subjectTone } from './timetableView';

export function TodayCard({ now = new Date() }: { now?: Date }) {
  const { data } = useQuery({
    queryKey: ['my-timetable'],
    queryFn: ({ signal }) => apiGet('/student/timetable', myTimetableResponseSchema, { signal }),
    retry: false,
  });
  const slots = data?.data ?? [];
  if (!data || slots.length === 0) return null;

  const today = classesOn(slots, isoWeekday(now));
  const { live, next } = liveAndNext(slots, now);
  const minute = minuteOfDay(now);

  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="today-classes">
      <div className="flex items-center justify-between gap-3">
        <h2 id="today-classes" className="flex items-center gap-2 text-base font-semibold text-ink">
          <Clock size={18} aria-hidden="true" className="text-primary-strong" /> Today
        </h2>
        <Link to="/timetable" className="inline-flex items-center gap-1 text-sm font-medium text-primary-strong hover:underline">
          Timetable <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>

      {today.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          No classes today.{next ? ` Next: ${slotTitle(next)}, ${startsText(next, now).replace(/^Starts in/, 'in').toLowerCase()}.` : ''}
        </p>
      ) : (
        <ol className="mt-3 flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {today.map((slot) => {
            const isLive = live.includes(slot);
            const done = !isLive && minutesOf(slot.endTime) <= minute;
            const tone = subjectTone(slotTitle(slot));
            return (
              <li
                key={slot.id}
                className={`min-w-[11rem] shrink-0 rounded-xl border-l-4 p-3 ${tone.edge} ${isLive ? 'bg-success-soft ring-1 ring-success' : tone.soft} ${done ? 'opacity-60' : ''}`}
              >
                <p className={`text-sm font-semibold ${tone.text}`}>{slotTitle(slot)}</p>
                <p className="text-xs text-muted">
                  {slot.startTime}–{slot.endTime}
                  {slot.room ? ` · ${slot.room}` : ''}
                </p>
                {isLive && slot.meetingUrl ? (
                  <a
                    href={slot.meetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-success px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    <Video size={13} aria-hidden="true" /> Join live class
                  </a>
                ) : (
                  <p className="mt-2 text-xs font-medium text-ink">{isLive ? 'Live now' : done ? 'Done' : startsText(slot, now)}</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

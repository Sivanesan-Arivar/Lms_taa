// Week view of the timetable: one compact column per day, coloured by subject.
import { MapPin, Video } from 'lucide-react';
import { WEEKDAYS, type TimetableSlot } from '../../contracts';
import { classesOn, slotTitle, subjectTone } from './timetableView';

export function WeekGrid({
  slots,
  weekdays,
  today,
  live,
  onOpenDay,
}: {
  slots: TimetableSlot[];
  weekdays: number[];
  today: number;
  live: TimetableSlot[];
  onOpenDay: (weekday: number) => void;
}) {
  const subjects = [...new Set(slots.map(slotTitle))].sort((a, b) => a.localeCompare(b));
  return (
    <div className="space-y-4">
      <ul aria-label="Subjects" className="flex flex-wrap gap-2">
        {subjects.map((name) => {
          const tone = subjectTone(name);
          return (
            <li key={name} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${tone.ring} ${tone.soft} ${tone.text}`}>
              <span className={`h-2 w-2 rounded-full ${tone.bar}`} aria-hidden="true" /> {name}
            </li>
          );
        })}
      </ul>
      <div className={`grid gap-3 sm:grid-cols-2 lg:grid-cols-3 ${weekdays.length === 7 ? 'xl:grid-cols-7' : 'xl:grid-cols-6'}`}>
        {weekdays.map((weekday) => {
          const day = WEEKDAYS[weekday - 1] ?? '';
          const classes = classesOn(slots, weekday);
          const isToday = weekday === today;
          return (
            <section
              key={weekday}
              aria-label={day}
              className={`flex flex-col rounded-2xl border p-3 ${isToday ? 'border-primary bg-primary-soft/50' : 'border-line bg-white'}`}
            >
              <button
                type="button"
                onClick={() => onOpenDay(weekday)}
                aria-label={`Open ${day} in the day view`}
                aria-current={isToday ? 'date' : undefined}
                className="flex items-center justify-between rounded-lg px-1 py-0.5 text-left hover:bg-primary-soft"
              >
                <span className="text-sm font-semibold text-ink">{day}</span>
                {isToday ? (
                  <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-white">Today</span>
                ) : (
                  <span className="text-[11px] text-muted">{classes.length || 'Free'}</span>
                )}
              </button>
              {classes.length === 0 ? (
                <p className="mt-2 flex-1 rounded-xl border border-dashed border-line px-2 py-4 text-center text-xs text-muted">No classes</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {classes.map((slot) => {
                    const tone = subjectTone(slotTitle(slot));
                    const isLive = live.includes(slot);
                    return (
                      <li
                        key={slot.id}
                        className={`rounded-xl border-l-4 px-2.5 py-2 ${tone.soft} ${isLive ? 'border-success ring-2 ring-success/30' : tone.edge}`}
                      >
                        <p className={`truncate text-xs font-semibold ${tone.text}`}>{slotTitle(slot)}</p>
                        <p className="text-[11px] text-ink/70">
                          {slot.startTime}–{slot.endTime}
                        </p>
                        {(slot.room || slot.meetingUrl || isLive) && (
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink/70">
                            {isLive && <span className="font-semibold text-success">Live now</span>}
                            {slot.room && (
                              <span className="inline-flex min-w-0 items-center gap-0.5 truncate">
                                <MapPin size={10} aria-hidden="true" /> {slot.room}
                              </span>
                            )}
                            {slot.meetingUrl && (
                              <span className="inline-flex items-center gap-0.5">
                                <Video size={10} aria-hidden="true" /> Online
                              </span>
                            )}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

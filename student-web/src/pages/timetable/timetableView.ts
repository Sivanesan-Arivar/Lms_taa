// Pure helpers for the timetable screen: clock maths, countdown wording and subject colours.
import { WEEKDAYS, type TimetableSlot } from '../../contracts';

export const minutesOf = (clock: string) => {
  const [hours, minutes] = clock.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
};
/** Monday is 1, Sunday 7, as in the timetable. */
export const isoWeekday = (date: Date) => ((date.getDay() + 6) % 7) + 1;
export const minuteOfDay = (date: Date) => date.getHours() * 60 + date.getMinutes();

/** "45 min", "1 h", "1 h 30 min". */
export function durationText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** When a class that is not on now next starts, in words: "Starts in 25 min", "Tomorrow at 09:00". */
export function startsText(slot: TimetableSlot, now: Date): string {
  const today = isoWeekday(now);
  const days = (slot.weekday - today + 7) % 7;
  const wait = days * 1440 + minutesOf(slot.startTime) - minuteOfDay(now);
  if (days === 0 && wait > 0) return wait < 1 ? 'Starts now' : `Starts in ${durationText(wait)}`;
  if (days === 1) return `Tomorrow at ${slot.startTime}`;
  const day = WEEKDAYS[slot.weekday - 1] ?? '';
  return days === 0 ? `Next ${day} at ${slot.startTime}` : `${day} at ${slot.startTime}`;
}

/** How far a live class has run, 0 to 100; 0 while it has not started yet. */
export function progressOf(slot: TimetableSlot, now: Date): number {
  const start = minutesOf(slot.startTime);
  const length = minutesOf(slot.endTime) - start;
  if (length <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round(((minuteOfDay(now) - start) / length) * 100)));
}

export type SubjectTone = { bar: string; edge: string; soft: string; text: string; ring: string };

/** A small palette; each subject keeps the same colour wherever it is shown. */
const TONES: SubjectTone[] = [
  { bar: 'bg-sky-500', edge: 'border-sky-500', soft: 'bg-sky-50', text: 'text-sky-800', ring: 'border-sky-200' },
  { bar: 'bg-violet-500', edge: 'border-violet-500', soft: 'bg-violet-50', text: 'text-violet-800', ring: 'border-violet-200' },
  { bar: 'bg-emerald-500', edge: 'border-emerald-500', soft: 'bg-emerald-50', text: 'text-emerald-800', ring: 'border-emerald-200' },
  { bar: 'bg-amber-500', edge: 'border-amber-500', soft: 'bg-amber-50', text: 'text-amber-800', ring: 'border-amber-200' },
  { bar: 'bg-rose-500', edge: 'border-rose-500', soft: 'bg-rose-50', text: 'text-rose-800', ring: 'border-rose-200' },
  { bar: 'bg-teal-500', edge: 'border-teal-500', soft: 'bg-teal-50', text: 'text-teal-800', ring: 'border-teal-200' },
  { bar: 'bg-indigo-500', edge: 'border-indigo-500', soft: 'bg-indigo-50', text: 'text-indigo-800', ring: 'border-indigo-200' },
  { bar: 'bg-orange-500', edge: 'border-orange-500', soft: 'bg-orange-50', text: 'text-orange-800', ring: 'border-orange-200' },
];

export function subjectTone(name: string): SubjectTone {
  let hash = 0;
  for (const char of name.trim().toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length] as SubjectTone;
}

export const slotTitle = (slot: TimetableSlot) => slot.subject?.name ?? slot.className;

/** One day's classes, earliest first. */
export const classesOn = (slots: TimetableSlot[], weekday: number) =>
  slots.filter((slot) => slot.weekday === weekday).sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime));

/** Monday to Saturday, plus Sunday only when something is on. */
export const shownWeekdays = (slots: TimetableSlot[]) =>
  [1, 2, 3, 4, 5, 6, 7].filter((weekday) => weekday < 7 || slots.some((slot) => slot.weekday === 7));

import { describe, expect, it } from 'vitest';
import type { TimetableSlot } from '../contracts';
import { liveAndNext } from '../pages/timetable/TimetablePage';

const slot = (id: string, weekday: number, startTime: string, endTime: string, meetingUrl = ''): TimetableSlot => ({
  id,
  classId: 'c1',
  className: 'NEET 2027 A',
  weekday,
  startTime,
  endTime,
  subject: { id: 's1', name: id },
  teacher: null,
  room: '',
  meetingUrl,
});

// 7 December 2026 is a Monday.
const at = (day: number, time: string) => new Date(`2026-12-${String(day).padStart(2, '0')}T${time}:00`);

describe('live and next class', () => {
  const week = [slot('Physics', 1, '09:00', '10:30', 'https://meet.example.org/p'), slot('Chemistry', 1, '11:00', '12:00'), slot('Biology', 3, '09:00', '10:00')];

  it('is live from ten minutes before the start until the end', () => {
    expect(liveAndNext(week, at(7, '08:49')).live).toEqual([]);
    expect(liveAndNext(week, at(7, '08:50')).live.map((item) => item.id)).toEqual(['Physics']);
    expect(liveAndNext(week, at(7, '10:29')).live.map((item) => item.id)).toEqual(['Physics']);
    expect(liveAndNext(week, at(7, '10:30')).live).toEqual([]);
  });

  it('finds the next class, wrapping round to next week', () => {
    expect(liveAndNext(week, at(7, '09:30')).next?.id).toBe('Chemistry');
    expect(liveAndNext(week, at(7, '13:00')).next?.id).toBe('Biology');
    expect(liveAndNext(week, at(9, '11:00')).next?.id).toBe('Physics');
  });
});

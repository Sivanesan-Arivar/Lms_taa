import { describe, expect, it } from 'vitest';
import type { TimetableSlot } from '../contracts';
import { classesOn, durationText, progressOf, shownWeekdays, startsText, subjectTone } from '../pages/timetable/timetableView';

const slot = (id: string, weekday: number, startTime: string, endTime: string): TimetableSlot => ({
  id,
  classId: 'c1',
  className: 'NEET 2027 A',
  weekday,
  startTime,
  endTime,
  subject: { id: id, name: id },
  teacher: null,
  room: '',
  meetingUrl: '',
});

// 7 December 2026 is a Monday.
const at = (day: number, time: string) => new Date(`2026-12-${String(day).padStart(2, '0')}T${time}:00`);

describe('timetable view helpers', () => {
  it('words a duration', () => {
    expect(durationText(45)).toBe('45 min');
    expect(durationText(60)).toBe('1 h');
    expect(durationText(130)).toBe('2 h 10 min');
  });

  it('says when a class starts', () => {
    expect(startsText(slot('Physics', 1, '09:25', '10:00'), at(7, '09:00'))).toBe('Starts in 25 min');
    expect(startsText(slot('Physics', 1, '11:10', '12:00'), at(7, '09:00'))).toBe('Starts in 2 h 10 min');
    expect(startsText(slot('Physics', 2, '09:00', '10:00'), at(7, '13:00'))).toBe('Tomorrow at 09:00');
    expect(startsText(slot('Physics', 5, '09:00', '10:00'), at(7, '13:00'))).toBe('Friday at 09:00');
    expect(startsText(slot('Physics', 1, '09:00', '10:00'), at(7, '13:00'))).toBe('Next Monday at 09:00');
  });

  it('measures how far a class has run', () => {
    const lesson = slot('Physics', 1, '09:00', '10:00');
    expect(progressOf(lesson, at(7, '08:55'))).toBe(0);
    expect(progressOf(lesson, at(7, '09:30'))).toBe(50);
    expect(progressOf(lesson, at(7, '11:00'))).toBe(100);
  });

  it('gives each subject a stable colour', () => {
    expect(subjectTone('Physics')).toBe(subjectTone(' physics '));
    expect(subjectTone('Physics').bar).toMatch(/^bg-/);
  });

  it('orders a day and shows Sunday only when it has classes', () => {
    const week = [slot('B', 1, '11:00', '12:00'), slot('A', 1, '09:00', '10:00'), slot('C', 3, '09:00', '10:00')];
    expect(classesOn(week, 1).map((item) => item.id)).toEqual(['A', 'B']);
    expect(shownWeekdays(week)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(shownWeekdays([...week, slot('D', 7, '09:00', '10:00')])).toHaveLength(7);
  });
});

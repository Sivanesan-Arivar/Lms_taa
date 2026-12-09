import { describe, expect, it } from 'vitest';
import { move, newQuestionId, optionsFromText } from '../pages/admissions/formEditing';
import { doubtsPath, waitingFor } from '../pages/library/doubtFilters';
import { directoryPath } from '../pages/notifications/StudentDirectory';

describe('doubt filters', () => {
  const base = { status: 'open' as const, classId: '', courseId: '', search: '', mine: false };
  it('builds the list request from the filters', () => {
    expect(doubtsPath(base)).toBe('/doubts?status=open');
    expect(doubtsPath({ ...base, status: 'all' })).toBe('/doubts');
    expect(doubtsPath({ ...base, classId: 'c1', search: ' motion ', mine: true })).toBe('/doubts?status=open&classId=c1&search=motion&mine=true');
  });

  it('says how long a doubt has waited and how urgent it is', () => {
    const now = new Date('2026-12-09T12:00:00Z');
    expect(waitingFor('2026-12-09T11:50:00Z', now)).toEqual({ text: '10 min', tone: 'fresh' });
    expect(waitingFor('2026-12-09T04:00:00Z', now)).toEqual({ text: '8 h', tone: 'waiting' });
    expect(waitingFor('2026-12-06T12:00:00Z', now)).toEqual({ text: '3 days', tone: 'late' });
  });
});

describe('admission form editing', () => {
  it('makes a readable, unique key for each new question', () => {
    expect(newQuestionId('Class 10 marks (%)', [])).toBe('class-10-marks');
    expect(newQuestionId('Class 10 marks', ['class-10-marks'])).toBe('class-10-marks-2');
    expect(newQuestionId('!!!', ['question'])).toBe('question-2');
  });

  it('moves an item up or down and leaves the ends alone', () => {
    expect(move(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(move(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(move(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('turns typed lines into clean choices', () => {
    expect(optionsFromText(' Weekday \n\nWeekend\nWeekday\n')).toEqual(['Weekday', 'Weekend']);
  });
});

describe('student directory request', () => {
  it('sends only the filters that are set', () => {
    expect(directoryPath({ search: '', classId: '', withoutGuardian: false })).toBe('/students/directory');
    expect(directoryPath({ search: ' Ravi ', classId: 'c1', withoutGuardian: true })).toBe(
      '/students/directory?search=Ravi&classId=c1&withoutGuardian=true',
    );
  });
});

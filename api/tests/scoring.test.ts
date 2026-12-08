import { describe, expect, it } from 'vitest';
import { awardFor, breakdown, outcomeOf, parseNumber, standing, type QuestionResult } from '../src/modules/assessments/scoring.js';

const choice = { type: 'SINGLE_CHOICE' as const, correct: ['o2'], numericAnswer: null, tolerance: 0 };
const numeric = { type: 'NUMERIC' as const, correct: [], numericAnswer: 9.8, tolerance: 0.05 };

describe('mock-test marking', () => {
  it('gives +points when right, minus the penalty when wrong, and 0 when left blank (NEET +4/-1)', () => {
    expect(awardFor(outcomeOf(choice, { selected: ['o2'] }), 4, 1)).toBe(4);
    expect(awardFor(outcomeOf(choice, { selected: ['o1'] }), 4, 1)).toBe(-1);
    expect(awardFor(outcomeOf(choice, { selected: [] }), 4, 1)).toBe(0);
    expect(awardFor(outcomeOf(choice, undefined), 4, 1)).toBe(0);
  });

  it('needs every correct option and nothing else for several-answer questions', () => {
    const multi = { ...choice, type: 'MULTIPLE_CHOICE' as const, correct: ['o1', 'o3'] };
    expect(outcomeOf(multi, { selected: ['o3', 'o1'] })).toBe('CORRECT');
    expect(outcomeOf(multi, { selected: ['o1'] })).toBe('WRONG');
    expect(outcomeOf(multi, { selected: ['o1', 'o2', 'o3'] })).toBe('WRONG');
  });

  it('marks numerical answers within the allowed margin, and treats non-numbers as blank', () => {
    expect(outcomeOf(numeric, { text: '9.8' })).toBe('CORRECT');
    expect(outcomeOf(numeric, { text: ' 9,84 ' })).toBe('CORRECT');
    expect(outcomeOf(numeric, { text: '9.9' })).toBe('WRONG');
    expect(outcomeOf(numeric, { text: '' })).toBe('UNANSWERED');
    expect(outcomeOf(numeric, { text: 'about ten' })).toBe('UNANSWERED');
    expect(outcomeOf({ ...numeric, numericAnswer: 0.3, tolerance: 0 }, { text: String(0.1 + 0.2) })).toBe('CORRECT');
    expect(parseNumber('-1.5e2')).toBe(-150);
    expect(parseNumber('1.2.3')).toBeNull();
  });

  it('leaves written answers for a teacher', () => {
    expect(outcomeOf({ ...choice, type: 'SHORT_TEXT' }, { text: 'An answer' })).toBe('PENDING');
    expect(awardFor('PENDING', 4, 1)).toBeNull();
  });

  it('ranks with shared places for equal scores, and gives a percentile', () => {
    const scores = [180, 120, 120, 40, -5];
    expect(standing(180, scores)).toEqual({ rank: 1, outOf: 5, percentile: 100 });
    expect(standing(120, scores)).toEqual({ rank: 2, outOf: 5, percentile: 80 });
    expect(standing(-5, scores)).toEqual({ rank: 5, outOf: 5, percentile: 20 });
  });

  it('adds up sections and topics', () => {
    const results: QuestionResult[] = [
      { section: 'Physics', topic: 'Optics', outcome: 'CORRECT', awarded: 4, points: 4 },
      { section: 'Physics', topic: 'Optics', outcome: 'WRONG', awarded: -1, points: 4 },
      { section: 'Biology', topic: 'Genetics', outcome: 'UNANSWERED', awarded: 0, points: 4 },
    ];
    expect([...breakdown(results, (result) => result.section).values()]).toEqual([
      { name: 'Physics', score: 3, maxScore: 8, correct: 1, wrong: 1, unanswered: 0 },
      { name: 'Biology', score: 0, maxScore: 4, correct: 0, wrong: 0, unanswered: 1 },
    ]);
  });
});

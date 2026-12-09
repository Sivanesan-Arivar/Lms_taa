import type { QuestionType, ScoreBreakdown } from '../../contracts/index.js';

/*
 * Marking for mock tests. A correct answer earns the question's points; a wrong answer loses
 * its negative points (NEET/JEE style); a blank answer scores 0. Written answers wait for a
 * teacher. The same rules give the analysis: rank, percentile, sections and topics.
 */

export type Outcome = 'CORRECT' | 'WRONG' | 'UNANSWERED' | 'PENDING';

export interface MarkedQuestion {
  type: QuestionType;
  correct: string[];
  numericAnswer: number | null;
  tolerance: number;
}

export interface GivenResponse {
  selected?: string[];
  text?: string;
}

/** Reads a typed number, accepting a comma as the decimal mark. Null when it is not a number. */
export function parseNumber(text: string | undefined): number | null {
  if (text === undefined) return null;
  const cleaned = text.trim().replace(',', '.');
  if (cleaned === '' || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/** Whether the student answered, and if so whether they were right. Written answers are PENDING until marked. */
export function outcomeOf(question: MarkedQuestion, response: GivenResponse | undefined): Outcome {
  if (question.type === 'SHORT_TEXT') return response?.text?.trim() ? 'PENDING' : 'UNANSWERED';
  if (question.type === 'NUMERIC') {
    const given = parseNumber(response?.text);
    if (given === null) return 'UNANSWERED';
    if (question.numericAnswer === null) return 'WRONG';
    // A small allowance on top of the tolerance absorbs floating-point noise such as 0.1 + 0.2.
    return Math.abs(given - question.numericAnswer) <= question.tolerance + 1e-9 ? 'CORRECT' : 'WRONG';
  }
  const chosen = new Set(response?.selected ?? []);
  if (chosen.size === 0) return 'UNANSWERED';
  return chosen.size === question.correct.length && question.correct.every((id) => chosen.has(id)) ? 'CORRECT' : 'WRONG';
}

/** The marks for an outcome. PENDING has none yet. */
export function awardFor(outcome: Outcome, points: number, negativePoints: number): number | null {
  if (outcome === 'CORRECT') return points;
  if (outcome === 'WRONG') return -negativePoints;
  if (outcome === 'UNANSWERED') return 0;
  return null;
}

/** For a written answer a teacher has marked: full marks count as correct, anything else as wrong. */
export function outcomeOfMarked(type: QuestionType, outcome: Outcome, awarded: number | null, points: number): Outcome {
  if (type !== 'SHORT_TEXT' || outcome !== 'PENDING' || awarded === null) return outcome;
  return awarded >= points ? 'CORRECT' : 'WRONG';
}

/** One question as it went in one attempt, ready for counting. */
export interface QuestionResult {
  /** The subject's id, when the question has one. */
  subjectId?: string | null;
  section: string;
  topic: string;
  outcome: Outcome;
  awarded: number;
  points: number;
}

/** Adds up results by a key, keeping the order in which keys first appear. */
export function breakdown(results: QuestionResult[], keyOf: (result: QuestionResult) => string): Map<string, ScoreBreakdown> {
  const groups = new Map<string, ScoreBreakdown>();
  for (const result of results) {
    const name = keyOf(result);
    const group = groups.get(name) ?? { name, score: 0, maxScore: 0, correct: 0, wrong: 0, unanswered: 0 };
    group.score += result.awarded;
    group.maxScore += result.points;
    if (result.outcome === 'CORRECT') group.correct += 1;
    else if (result.outcome === 'WRONG') group.wrong += 1;
    else if (result.outcome === 'UNANSWERED') group.unanswered += 1;
    groups.set(name, group);
  }
  return groups;
}

/**
 * Rank (1 is best; equal scores share a rank) and percentile (share of attempts scoring the
 * same or lower) of a score among all fully marked scores.
 */
export function standing(score: number, all: number[]): { rank: number; outOf: number; percentile: number } {
  const higher = all.filter((value) => value > score).length;
  const sameOrLower = all.filter((value) => value <= score).length;
  return {
    rank: higher + 1,
    outOf: all.length,
    percentile: all.length > 0 ? Math.round((sameOrLower / all.length) * 1000) / 10 : 0,
  };
}

/** The topic a question counts under: its own, or "General" when none was given. */
export const topicName = (topic: string) => topic.trim() || 'General';
/** The section a question counts under: its subject, or "General". */
export const sectionName = (subject: string | null | undefined) => subject?.trim() || 'General';

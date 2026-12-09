// Pure helpers that keep an assessment's questions in subject sections (Physics, Chemistry…).
// Students see consecutive questions of one subject as a section, so staff work the same way.
import type { Question } from '../../contracts';

/** Shown for questions without a subject. */
export const NO_SUBJECT = 'General';

export const subjectName = (question: Pick<Question, 'subject'>) => question.subject?.name ?? NO_SUBJECT;

export interface Section {
  name: string;
  /** Position (from 0) of the section's first question in the assessment. */
  start: number;
  questions: Question[];
  points: number;
}

/** Consecutive questions of the same subject form a section. */
export function sectionsOf(questions: Question[]): Section[] {
  const sections: Section[] = [];
  questions.forEach((question, index) => {
    const name = subjectName(question);
    const last = sections[sections.length - 1];
    if (last && last.name === name) {
      last.questions.push(question);
      last.points += question.points;
    } else {
      sections.push({ name, start: index, questions: [question], points: question.points });
    }
  });
  return sections;
}

/** One total per subject (questions and marks), in the order subjects first appear. */
export function subjectTotals(questions: Question[]): { name: string; count: number; points: number }[] {
  const totals = new Map<string, { name: string; count: number; points: number }>();
  for (const question of questions) {
    const name = subjectName(question);
    const total = totals.get(name) ?? { name, count: 0, points: 0 };
    totals.set(name, { name, count: total.count + 1, points: total.points + question.points });
  }
  return [...totals.values()];
}

/** True when one subject appears in more than one section, so "Group by subject" has work to do. */
export function isSplit(questions: Question[]): boolean {
  const names = sectionsOf(questions).map((section) => section.name);
  return new Set(names).size !== names.length;
}

/** Each subject's questions together, subjects in the order they first appear; order within a subject kept. */
export function groupBySubject(questions: Question[]): Question[] {
  const groups = new Map<string, Question[]>();
  for (const question of questions) {
    const name = subjectName(question);
    groups.set(name, [...(groups.get(name) ?? []), question]);
  }
  return [...groups.values()].flat();
}

/** Ids after adding questions: each goes after the last question of its subject, or at the end. */
export function insertBySubject(current: Question[], added: Question[]): string[] {
  const next = [...current];
  for (const question of added) {
    const name = subjectName(question);
    let at = -1;
    next.forEach((existing, index) => {
      if (subjectName(existing) === name) at = index;
    });
    if (at === -1) next.push(question);
    else next.splice(at + 1, 0, question);
  }
  return next.map((question) => question.id);
}

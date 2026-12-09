// Small pure helpers for the admission form editor: question keys and list moves.
import type { AdmissionFormQuestion } from '../../contracts';

/** A stable key for a new question, from its label, unique among the existing ones. */
export function newQuestionId(label: string, taken: string[]): string {
  const base =
    label
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30) || 'question';
  let id = base;
  for (let n = 2; taken.includes(id); n += 1) id = `${base}-${n}`;
  return id;
}

/** The list with the item at `index` moved one place up (-1) or down (+1); unchanged at the ends. */
export function move<T>(items: T[], index: number, step: -1 | 1): T[] {
  const target = index + step;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

export function blankQuestion(taken: string[]): AdmissionFormQuestion {
  return { id: newQuestionId('question', taken), label: '', type: 'text', required: false, help: '', options: [] };
}

/** Choices typed one per line, without blanks or repeats. */
export const optionsFromText = (text: string) => [...new Set(text.split('\n').map((line) => line.trim()).filter(Boolean))];

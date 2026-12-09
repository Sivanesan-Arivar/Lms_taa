// Pure helpers for practice mode and the weak-topic list.
import type { PracticeSessionRequest, WeakTopic } from '../../contracts';

/** What a practice session is about: a subject (null id = "General"), and maybe one topic. */
export interface PracticeChoice {
  subjectId: string | null;
  subjectName: string;
  topic: string | null;
}

export const sessionRequest = (choice: PracticeChoice, count: number): PracticeSessionRequest => ({
  subjectId: choice.subjectId,
  ...(choice.topic ? { topic: choice.topic } : {}),
  count,
});

/** Weak topics first (weakest first, as the API sends them), then the ones going well. */
export function splitTopics(topics: WeakTopic[]): { weak: WeakTopic[]; strong: WeakTopic[] } {
  return { weak: topics.filter((topic) => topic.weak), strong: topics.filter((topic) => !topic.weak) };
}

/** Where the answers behind a topic came from, in words. */
export function sourceText(topic: WeakTopic): string {
  const parts: string[] = [];
  if (topic.fromTests > 0) parts.push(`${topic.fromTests} from tests`);
  if (topic.fromPractice > 0) parts.push(`${topic.fromPractice} from practice`);
  return parts.join(' · ');
}

/** The accuracy bar's colour: red when weak, amber in between, green when strong. */
export const accuracyColour = (accuracy: number, weak: boolean) =>
  weak ? 'bg-danger' : accuracy >= 80 ? 'bg-success' : 'bg-primary';

/** A NUMERIC answer as the student should read it, e.g. "9.8 (± 0.1)". */
export const numericText = (answer: number | null, tolerance: number) =>
  answer === null ? '—' : tolerance > 0 ? `${answer} (± ${tolerance})` : String(answer);

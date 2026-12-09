// Pure helpers for the assessment pages: status labels, clock and marking text, sections.
import type { Tone } from '../../components/Pill';
import type { AttemptQuestion, MyAssessment } from '../../contracts';

export const quietButton =
  'rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-primary-soft disabled:opacity-50';

export const formatWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null;

export function statusOf(item: MyAssessment): { tone: Tone; label: string } {
  if (item.attempt?.status === 'GRADED') return { tone: 'good', label: 'Marked' };
  if (item.attempt?.status === 'SUBMITTED') return { tone: 'info', label: 'Handed in' };
  if (item.attempt?.status === 'IN_PROGRESS') return { tone: 'warn', label: 'In progress' };
  if (item.state === 'UPCOMING') return { tone: 'quiet', label: 'Not open yet' };
  if (item.state === 'CLOSED') return { tone: 'quiet', label: 'Closed' };
  return { tone: 'info', label: 'Open' };
}

export function formatClock(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${pad(minutes)}:${pad(seconds % 60)}`;
}

/** Questions answered by typing rather than by choosing options. */
export const isWritten = (question: AttemptQuestion) => question.type === 'SHORT_TEXT' || question.type === 'NUMERIC';

/** Whether a response counts as answered (and so can gain or lose marks). */
export const isAnswered = (question: AttemptQuestion, selected: string[], text: string) =>
  isWritten(question) ? text.trim() !== '' : selected.length > 0;

export const marking = (question: AttemptQuestion) =>
  question.type === 'SHORT_TEXT' || question.negativePoints === 0
    ? `+${question.points}`
    : `+${question.points} / −${question.negativePoints}`;

/** Consecutive questions of the same subject form a section (Physics, Chemistry, Biology…). */
export function sectionsOf(questions: AttemptQuestion[]) {
  const sections: { name: string | null; start: number; questions: AttemptQuestion[] }[] = [];
  questions.forEach((question, index) => {
    const last = sections[sections.length - 1];
    if (last && last.name === question.subject) last.questions.push(question);
    else sections.push({ name: question.subject, start: index, questions: [question] });
  });
  return sections;
}

// Doubts page helpers: the list request for the chosen filters, and how long a doubt has waited.

export type DoubtStatus = 'open' | 'answered' | 'all';

export interface DoubtFilters {
  status: DoubtStatus;
  classId: string;
  courseId: string;
  search: string;
  mine: boolean;
}

export function doubtsPath(filters: DoubtFilters): string {
  const query = new URLSearchParams();
  if (filters.status !== 'all') query.set('status', filters.status);
  if (filters.classId) query.set('classId', filters.classId);
  if (filters.courseId) query.set('courseId', filters.courseId);
  if (filters.search.trim()) query.set('search', filters.search.trim());
  if (filters.mine) query.set('mine', 'true');
  const text = query.toString();
  return text ? `/doubts?${text}` : '/doubts';
}

/** "12 min", "5 h", "3 days", and how urgent that wait is. */
export function waitingFor(askedAt: string, now: Date): { text: string; tone: 'fresh' | 'waiting' | 'late' } {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(askedAt).getTime()) / 60_000));
  const text =
    minutes < 60 ? `${Math.max(1, minutes)} min` : minutes < 48 * 60 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 1440)} days`;
  const tone = minutes < 6 * 60 ? 'fresh' : minutes < 24 * 60 ? 'waiting' : 'late';
  return { text, tone };
}

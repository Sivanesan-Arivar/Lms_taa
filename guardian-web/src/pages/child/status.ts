// Pure helpers for the child pages: dates, attendance rate and colours, assignment status.
import type { Tone } from '../../components/Pill';
import type { AttendanceOverview, AttendanceStatus, MyAssignment } from '../../contracts';

export const formatWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

/** Share of marked days on which the student was there (present or late), or null. */
export function attendanceRate(summary: AttendanceOverview['summary']): number | null {
  return summary.total > 0 ? Math.round(((summary.present + summary.late) / summary.total) * 100) : null;
}

export const attendanceTone: Record<AttendanceStatus, Tone> = {
  PRESENT: 'good',
  ABSENT: 'warn',
  LATE: 'info',
  EXCUSED: 'quiet',
};

export function assignmentStatus(item: MyAssignment): { tone: Tone; label: string } {
  if (item.submission?.gradedAt) return { tone: 'good', label: `Marked ${item.submission.points}/${item.maxPoints}` };
  if (item.submission) return { tone: 'info', label: item.submission.late ? 'Handed in late' : 'Handed in' };
  if (new Date(item.dueAt).getTime() < Date.now()) return { tone: 'warn', label: 'Overdue' };
  return { tone: 'quiet', label: 'Not handed in yet' };
}

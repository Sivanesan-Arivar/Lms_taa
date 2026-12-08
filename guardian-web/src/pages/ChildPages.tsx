import {
  Award,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  FileCheck2,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ChildPage } from '../components/ChildContext';
import {
  attendanceLabels,
  type AttendanceOverview,
  type AttendanceStatus,
  type CalendarItem,
  type MyAssignment,
  type Result,
  type StudentOverview,
} from '../contracts';
import { useSession } from '../session/SessionProvider';

const card = 'rounded-2xl border border-line bg-white';

const formatWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

type Tone = 'good' | 'quiet' | 'warn' | 'info';
function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const tones = {
    good: 'bg-success-soft text-success',
    quiet: 'bg-canvas text-muted',
    warn: 'bg-danger-soft text-danger',
    info: 'bg-primary-soft text-primary-strong',
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-10 text-center text-sm text-muted">{children}</p>;
}

/** Share of marked days on which the student was there (present or late), or null. */
function attendanceRate(summary: AttendanceOverview['summary']): number | null {
  return summary.total > 0 ? Math.round(((summary.present + summary.late) / summary.total) * 100) : null;
}

// ---------------------------------------------------------------- Overview

function Tile({ icon: Icon, label, value, to }: { icon: LucideIcon; label: string; value: string | number; to: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 hover:border-primary">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
        <Icon size={20} aria-hidden="true" />
      </span>
      <span>
        <span className="block text-xl font-semibold text-ink">{value}</span>
        <span className="block text-xs text-muted">{label}</span>
      </span>
    </Link>
  );
}

const kindLabel: Record<CalendarItem['kind'], string> = {
  EVENT: 'Event',
  ASSIGNMENT: 'Assignment due',
  ASSESSMENT: 'Assessment opens',
};
const kindIcon = { EVENT: CalendarDays, ASSIGNMENT: ClipboardList, ASSESSMENT: FileCheck2 };

function Agenda({ items }: { items: CalendarItem[] }) {
  if (items.length === 0) return <p className="text-sm text-muted">Nothing is scheduled.</p>;
  const days = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const day = new Date(item.startsAt).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  return (
    <ol className="space-y-4">
      {[...days.entries()].map(([day, entries]) => (
        <li key={day}>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{day}</h3>
          <ul className="mt-2 space-y-2">
            {entries.map((item) => {
              const Icon = kindIcon[item.kind];
              return (
                <li key={`${item.kind}-${item.id}`} className="flex items-start gap-3 rounded-xl bg-canvas p-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{item.title}</span>
                    <span className="block text-xs text-muted">
                      {kindLabel[item.kind]} ·{' '}
                      {new Date(item.startsAt).toLocaleTimeString(undefined, { timeStyle: 'short' })}
                      {item.detail && item.detail !== kindLabel[item.kind] && ` · ${item.detail}`}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export function DashboardPage() {
  const session = useSession();
  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary p-6 text-white">
        <h2 className="text-xl font-semibold">Welcome, {session.user.fullName}</h2>
        <p className="mt-1 max-w-2xl text-sm">
          How your child is doing at school: attendance, results, coursework and what is coming up.
        </p>
      </section>
      <ChildPage>
        {(overview) => {
          const rate = attendanceRate(overview.attendance.summary);
          return (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="At a glance">
                <Tile icon={CalendarCheck} label="Attendance" value={rate === null ? '—' : `${rate}%`} to="/attendance" />
                <Tile
                  icon={Award}
                  label="Results marked"
                  value={overview.results.filter((result) => result.status === 'GRADED').length}
                  to="/results"
                />
                <Tile
                  icon={ClipboardList}
                  label="Assignments not handed in"
                  value={overview.assignments.filter((item) => item.submission === null).length}
                  to="/coursework"
                />
                <Tile icon={BookOpen} label="Courses" value={overview.courses.length} to="/coursework" />
              </div>
              <section className={`${card} p-5`} aria-labelledby="coming-up">
                <h2 id="coming-up" className="text-base font-semibold text-ink">
                  Coming up
                </h2>
                <p className="mt-1 text-sm text-muted">The next 30 days.</p>
                <div className="mt-4">
                  <Agenda items={overview.upcoming} />
                </div>
              </section>
            </>
          );
        }}
      </ChildPage>
    </div>
  );
}

// ---------------------------------------------------------------- Attendance

const attendanceTone: Record<AttendanceStatus, Tone> = {
  PRESENT: 'good',
  ABSENT: 'warn',
  LATE: 'info',
  EXCUSED: 'quiet',
};

function AttendanceView({ overview }: { overview: AttendanceOverview }) {
  const { summary, records } = overview;
  const rate = attendanceRate(summary);
  const counts: [string, number][] = [
    ['Present', summary.present],
    ['Late', summary.late],
    ['Absent', summary.absent],
    ['Excused', summary.excused],
  ];
  return (
    <>
      <dl className="grid gap-4 sm:grid-cols-5">
        <div className="rounded-2xl bg-primary p-4 text-white">
          <dt className="text-xs">Attendance</dt>
          <dd className="mt-1 text-2xl font-semibold">{rate === null ? '—' : `${rate}%`}</dd>
        </div>
        {counts.map(([label, value]) => (
          <div key={label} className={`${card} p-4`}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <section className={card} aria-labelledby="attendance-days">
        <h2 id="attendance-days" className="px-5 pt-5 text-base font-semibold text-ink">
          Day by day
        </h2>
        {records.length === 0 ? (
          <Empty>No attendance has been recorded yet.</Empty>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {records.map((record) => (
              <li key={`${record.date}-${record.className}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span>
                  <span className="block text-sm font-medium text-ink">
                    {new Date(`${record.date}T00:00:00`).toLocaleDateString(undefined, {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </span>
                  <span className="block text-xs text-muted">
                    {record.className}
                    {record.note && ` · ${record.note}`}
                  </span>
                </span>
                <Pill tone={attendanceTone[record.status]}>{attendanceLabels[record.status]}</Pill>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export function AttendancePage() {
  return <ChildPage>{(overview) => <AttendanceView overview={overview.attendance} />}</ChildPage>;
}

// ---------------------------------------------------------------- Results

function ResultRow({ result }: { result: Result }) {
  const marked = result.status === 'GRADED' && result.score !== null;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
      <span>
        <span className="block text-sm font-medium text-ink">{result.title}</span>
        <span className="block text-xs text-muted">Handed in {formatWhen(result.submittedAt)}</span>
      </span>
      {marked ? (
        <span className="text-right">
          <span className="block text-base font-semibold text-ink">
            {result.score} / {result.maxScore}
          </span>
          {result.maxScore > 0 && (
            <span className="block text-xs text-muted">{Math.round(((result.score ?? 0) / result.maxScore) * 100)}%</span>
          )}
        </span>
      ) : (
        <Pill tone="info">Waiting to be marked</Pill>
      )}
    </li>
  );
}

export function ResultsPage() {
  return (
    <ChildPage>
      {(overview) => (
        <section className={card} aria-labelledby="results-title">
          <h2 id="results-title" className="px-5 pt-5 text-base font-semibold text-ink">
            Exams and quizzes
          </h2>
          {overview.results.length === 0 ? (
            <Empty>No exam or quiz has been handed in yet.</Empty>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {overview.results.map((result) => (
                <ResultRow key={result.attemptId} result={result} />
              ))}
            </ul>
          )}
        </section>
      )}
    </ChildPage>
  );
}

// ---------------------------------------------------------------- Coursework

function assignmentStatus(item: MyAssignment): { tone: Tone; label: string } {
  if (item.submission?.gradedAt) return { tone: 'good', label: `Marked ${item.submission.points}/${item.maxPoints}` };
  if (item.submission) return { tone: 'info', label: item.submission.late ? 'Handed in late' : 'Handed in' };
  if (new Date(item.dueAt).getTime() < Date.now()) return { tone: 'warn', label: 'Overdue' };
  return { tone: 'quiet', label: 'Not handed in yet' };
}

function Coursework({ overview }: { overview: StudentOverview }) {
  return (
    <>
      <section className={card} aria-labelledby="assignments-title">
        <h2 id="assignments-title" className="px-5 pt-5 text-base font-semibold text-ink">
          Assignments
        </h2>
        {overview.assignments.length === 0 ? (
          <Empty>No assignment has been set yet.</Empty>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {overview.assignments.map((item) => {
              const status = assignmentStatus(item);
              return (
                <li key={item.id} className="px-5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>
                      <span className="block text-sm font-medium text-ink">{item.title}</span>
                      <span className="block text-xs text-muted">Due {formatWhen(item.dueAt)}</span>
                    </span>
                    <Pill tone={status.tone}>{status.label}</Pill>
                  </div>
                  {item.submission?.feedback && (
                    <p className="mt-2 rounded-xl bg-canvas p-3 text-sm text-ink">
                      <span className="font-medium">Teacher's feedback: </span>
                      {item.submission.feedback}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="courses-title">
        <h2 id="courses-title" className="px-5 pt-5 text-base font-semibold text-ink">
          Courses
        </h2>
        {overview.courses.length === 0 ? (
          <Empty>No course has been published for this class yet.</Empty>
        ) : (
          <ul className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">
            {overview.courses.map((course) => (
              <li key={course.id} className="flex items-center gap-3 rounded-xl bg-canvas p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <BookOpen size={20} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-medium text-ink">{course.title}</span>
                  <span className="block text-xs text-muted">
                    {course.lessonCount} lesson{course.lessonCount === 1 ? '' : 's'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export function CourseworkPage() {
  return <ChildPage>{(overview) => <Coursework overview={overview} />}</ChildPage>;
}

// ---------------------------------------------------------------- Calendar

export function CalendarPage() {
  return (
    <ChildPage>
      {(overview) => (
        <section className={`${card} p-5`} aria-labelledby="calendar-title">
          <h2 id="calendar-title" className="text-base font-semibold text-ink">
            Coming up
          </h2>
          <p className="mt-1 text-sm text-muted">Events, assignment due dates and assessments in the next 30 days.</p>
          <div className="mt-4">
            <Agenda items={overview.upcoming} />
          </div>
        </section>
      )}
    </ChildPage>
  );
}

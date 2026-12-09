import { useQuery } from '@tanstack/react-query';
import { Award, BookOpen, CalendarCheck, ClipboardList, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiGet } from '../api/client';
import { MyClassesCard } from '../components/MyClassesCard';
import { studentOverviewResponseSchema } from '../contracts';
import { useSession } from '../session/SessionProvider';
import { WeakTopicsCard } from './practice';
import { Agenda, attendanceRate } from './school-life';
import { TodayCard } from './timetable';

function Tile({ icon: Icon, label, value, to }: { icon: LucideIcon; label: string; value: string | number; to: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 hover:border-primary sm:p-4">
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

export function DashboardPage() {
  const session = useSession();
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-overview'],
    queryFn: ({ signal }) => apiGet('/student/overview', studentOverviewResponseSchema, { signal }),
    retry: false,
  });
  const overview = data?.data;
  const rate = overview ? attendanceRate(overview.attendance.summary) : null;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary p-6 text-white">
        <h2 className="text-xl font-semibold">Welcome back, {session.user.fullName}</h2>
        <p className="mt-1 max-w-2xl text-sm">Here is what is waiting for you and what is coming up.</p>
      </section>

      {isPending && <p className="text-sm text-muted">Loading…</p>}
      {isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Your overview could not be loaded. Try again shortly.
        </p>
      )}
      {overview && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" aria-label="At a glance">
            <Tile icon={BookOpen} label="Courses" value={overview.courses.length} to="/courses" />
            <Tile
              icon={ClipboardList}
              label="Assignments to hand in"
              value={overview.assignments.filter((item) => item.submission === null).length}
              to="/assignments"
            />
            <Tile
              icon={Award}
              label="Results marked"
              value={overview.results.filter((result) => result.status === 'GRADED').length}
              to="/results"
            />
            <Tile icon={CalendarCheck} label="Attendance" value={rate === null ? '—' : `${rate}%`} to="/attendance" />
          </div>

          <TodayCard />

          <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="coming-up">
            <h2 id="coming-up" className="text-base font-semibold text-ink">
              Coming up
            </h2>
            <p className="mt-1 text-sm text-muted">The next 30 days.</p>
            <div className="mt-4">
              {overview.upcoming.length === 0 ? (
                <p className="text-sm text-muted">Nothing is scheduled.</p>
              ) : (
                <Agenda items={overview.upcoming} />
              )}
            </div>
          </section>
        </>
      )}

      <WeakTopicsCard />

      <MyClassesCard />
    </div>
  );
}

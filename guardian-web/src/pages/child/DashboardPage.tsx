// The guardian's overview: a welcome, the child's figures at a glance, and what is coming up.
import { Award, BookOpen, CalendarCheck, ClipboardList, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ChildPage } from '../../components/ChildContext';
import { card } from '../../lib/styles';
import { useSession } from '../../session/SessionProvider';
import { Agenda } from './Agenda';
import { attendanceRate } from './status';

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

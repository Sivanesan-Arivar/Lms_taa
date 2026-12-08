import {
  Award,
  CalendarCheck,
  ClipboardList,
  FileCheck2,
  HelpCircle,
  UserPlus,
  Video,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { brand } from '../config/brand';
import { useSession } from '../session/SessionProvider';
import { AcademyStatsTiles } from './ReportsPage';

/** adminOnly: academy administrators only; the API refuses others anyway. */
const quickActions: { label: string; detail: string; to: string; icon: LucideIcon; adminOnly?: boolean }[] = [
  { label: 'Review admissions', detail: 'New applications from the website: call, follow up and admit.', to: '/admissions', icon: UserPlus, adminOnly: true },
  { label: 'Upload a lesson video', detail: 'Create a course, add a lesson and attach its video or files.', to: '/courses', icon: Video },
  { label: 'Make an exam or quiz', detail: 'Create it, write the questions, pick the classes and publish.', to: '/assessments', icon: FileCheck2 },
  { label: 'Write questions', detail: 'Add to the question bank to reuse in any assessment.', to: '/question-bank', icon: HelpCircle },
  { label: "Mark students' work", detail: 'Exam answers and homework waiting to be marked, in one list.', to: '/grading', icon: Award },
  { label: 'Set an assignment', detail: 'Give homework and mark what is handed in.', to: '/assignments', icon: ClipboardList },
  { label: 'Take attendance', detail: 'Mark the register for a class and a day.', to: '/attendance', icon: CalendarCheck },
];

function QuickActions({ isAdmin }: { isAdmin: boolean }) {
  const actions = quickActions.filter((action) => isAdmin || !action.adminOnly);
  return (
    <section aria-labelledby="quick-actions">
      <h2 id="quick-actions" className="text-base font-semibold text-ink">
        What would you like to do?
      </h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {actions.map(({ label, detail, to, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex h-full items-start gap-3 rounded-2xl border border-line bg-white p-4 hover:border-primary hover:bg-primary-soft"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
                <Icon size={20} aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-ink">{label}</span>
                <span className="mt-0.5 block text-xs text-muted">{detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DashboardPage() {
  const session = useSession();
  const membership = session.memberships.find((entry) => entry.id === session.activeMembershipId);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary p-6 text-white">
        <h2 className="text-xl font-semibold">Welcome back, {session.user.fullName}</h2>
        <p className="mt-1 max-w-2xl text-sm">
          {membership
            ? `${brand.portalName} for ${membership.academyName}. Everything here is limited to your own academy and role.`
            : `${brand.portalName}. You manage the platform's academies.`}
        </p>
      </section>

      {/* The numbers are an academy's; a platform administrator without one has none to show. */}
      {membership && <QuickActions isAdmin={membership.role === 'ACADEMY_ADMIN'} />}
      {membership && <AcademyStatsTiles />}

    </div>
  );
}

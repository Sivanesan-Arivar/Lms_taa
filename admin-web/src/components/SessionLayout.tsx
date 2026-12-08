import { BookOpen, CalendarCheck, FileCheck2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { brand } from '../config/brand';

/** Centered card used by the sign-in, password and wrong-portal screens, beside a brand panel on wide screens. */
export function SessionLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-canvas">
      <aside className="session-brand hidden w-[44%] max-w-2xl flex-col justify-between p-12 text-white lg:flex" aria-hidden="true">
        <div>
          <span className="inline-flex rounded-2xl bg-white px-5 py-3">
            <img src={brand.logo} alt="" className="h-12 w-auto" />
          </span>
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest">{brand.tagline}</p>
          <p className="mt-3 text-3xl font-semibold leading-tight">Teaching, learning and progress in one place.</p>
          <p className="mt-3 text-sm">The {brand.portalName.toLowerCase()} is for {brand.audience}.</p>
          <ul className="mt-8 space-y-4 text-sm">
            {highlights.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <Icon size={18} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs">Your academy's data is visible only to its own members.</p>
      </aside>

      <div className="flex flex-1 items-center justify-center p-4">
        <main className="w-full max-w-md rounded-3xl border border-line bg-white p-8 shadow-xl shadow-ink/5">
          <img src={brand.logo} alt={brand.productName} className="h-12 w-auto" />
          <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-accent">{brand.portalName}</p>
          <h1 className="mt-7 text-2xl font-semibold text-ink">{title}</h1>
          <div className="mt-4">{children}</div>
        </main>
      </div>
    </div>
  );
}

const highlights = [
  { icon: BookOpen, text: 'Courses with lessons, videos and files' },
  { icon: FileCheck2, text: 'Quizzes, examinations and assignments with marks and feedback' },
  { icon: CalendarCheck, text: 'Attendance, results and the calendar, always up to date' },
];

export const fieldClass =
  'mt-1.5 w-full rounded-lg border border-line px-3 py-2.5 text-sm text-ink placeholder:text-muted';
export const primaryButtonClass =
  'w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-60';

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger">
      {message}
    </p>
  );
}

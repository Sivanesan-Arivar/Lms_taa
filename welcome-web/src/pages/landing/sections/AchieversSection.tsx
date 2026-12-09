// The achievers' cards, each with the student's initials as an avatar.
import type { SiteContent } from '../../../contracts';
import { SectionHeading } from '../SectionHeading';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

export function AchieversSection({ achievers }: { achievers: SiteContent['achievers'] }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <SectionHeading value={achievers} />
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {achievers.items.map((item) => (
          <li
            key={`${item.name}-${item.achievement}`}
            className="site-card rounded-2xl border border-line bg-white p-5 text-center"
          >
            <span
              aria-hidden="true"
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-lg font-semibold text-white"
            >
              {initials(item.name)}
            </span>
            <h3 className="mt-3 text-base font-semibold text-ink">{item.name}</h3>
            <p className="mt-1 inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
              {item.achievement}
            </p>
            {item.detail && <p className="mt-2 text-sm text-muted">{item.detail}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

// The programme cards, each with an "Enquire" link when the contact button has an address.
import { ArrowRight, GraduationCap } from 'lucide-react';
import type { SiteContent } from '../../../contracts';
import { SectionHeading } from '../SectionHeading';

interface ProgrammesSectionProps {
  programmes: SiteContent['programmes'];
  enquireUrl: string;
}

export function ProgrammesSection({ programmes, enquireUrl }: ProgrammesSectionProps) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <SectionHeading value={programmes} />
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {programmes.items.map((item) => (
          <li key={item.name} className="site-card flex flex-col rounded-2xl border border-line bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <GraduationCap size={20} aria-hidden="true" />
              </span>
              {item.badge && (
                <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent">
                  {item.badge}
                </span>
              )}
            </div>
            <h3 className="mt-4 text-base font-semibold text-ink">{item.name}</h3>
            {item.audience && <p className="mt-0.5 text-xs font-medium text-primary">{item.audience}</p>}
            {item.detail && <p className="mt-2 flex-1 text-sm text-muted">{item.detail}</p>}
            {enquireUrl && (
              <a
                href={enquireUrl}
                aria-label={`Enquire about ${item.name}`}
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-strong hover:text-accent"
              >
                Enquire <ArrowRight size={15} aria-hidden="true" />
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

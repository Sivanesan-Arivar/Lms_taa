// The feature cards, each with the icon chosen for it in the content.
import {
  Award,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  Clock,
  FileCheck2,
  GraduationCap,
  PlayCircle,
  ShieldCheck,
  Star,
  Target,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import type { SiteContent, SiteIcon } from '../../../contracts';
import { SectionHeading } from '../SectionHeading';

const icons: Record<SiteIcon, LucideIcon> = {
  video: PlayCircle,
  test: FileCheck2,
  assignment: ClipboardList,
  results: Award,
  calendar: CalendarCheck,
  parents: UsersRound,
  book: BookOpen,
  target: Target,
  clock: Clock,
  star: Star,
  shield: ShieldCheck,
  teacher: GraduationCap,
};

export function FeaturesSection({ features }: { features: SiteContent['features'] }) {
  return (
    <div className="bg-canvas">
      <div className="mx-auto max-w-6xl px-4 py-16">
        <SectionHeading value={features} />
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.items.map((item) => {
            const Icon = icons[item.icon];
            return (
              <li key={item.title} className="site-card rounded-2xl border border-line bg-white p-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white">
                  <Icon size={24} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink">{item.title}</h3>
                {item.detail && <p className="mt-1.5 text-sm text-muted">{item.detail}</p>}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// The band of headline figures.
import type { SiteContent } from '../../../contracts';
import { SectionHeading } from '../SectionHeading';

export function StatsSection({ stats }: { stats: SiteContent['stats'] }) {
  return (
    <div className="site-band text-white">
      <div className="mx-auto max-w-6xl px-4 py-14">
        <SectionHeading value={stats} light />
        <dl className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.items.map((item) => (
            <div key={item.label} className="rounded-2xl border border-white/15 bg-white/10 p-5 text-center">
              <dd className="text-3xl font-bold sm:text-4xl">{item.value}</dd>
              <dt className="mt-1.5 text-sm text-white/85">{item.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

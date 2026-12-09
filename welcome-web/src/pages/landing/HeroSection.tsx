// The hero at the top of the landing page: headline, calls to action, points and tiles.
import { ArrowRight, CheckCircle2, Star, Target } from 'lucide-react';
import type { SiteContent } from '../../contracts';

export function HeroSection({ hero }: { hero: SiteContent['hero'] }) {
  return (
    <section className="site-hero relative overflow-hidden text-white">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 lg:grid-cols-[1.1fr_1fr] lg:py-20">
        <div>
          {hero.eyebrow && (
            <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide">
              <Star size={13} aria-hidden="true" className="text-star" fill="currentColor" />
              {hero.eyebrow}
            </p>
          )}
          <h1 className="mt-5 text-3xl font-bold leading-tight sm:text-[2.9rem] sm:leading-[1.12]">{hero.title}</h1>
          {hero.subtitle && <p className="mt-4 max-w-xl text-base text-white/85">{hero.subtitle}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            {hero.primaryLabel && hero.primaryUrl && (
              <a
                href={hero.primaryUrl}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-primary-strong shadow-lg hover:bg-primary-soft"
              >
                {hero.primaryLabel} <ArrowRight size={16} aria-hidden="true" />
              </a>
            )}
            {hero.secondaryLabel && hero.secondaryUrl && (
              <a
                href={hero.secondaryUrl}
                className="inline-flex items-center justify-center rounded-lg border border-white/60 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
              >
                {hero.secondaryLabel}
              </a>
            )}
          </div>
          {hero.points.length > 0 && (
            <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/90">
              {hero.points.map((point) => (
                <li key={point} className="inline-flex items-center gap-2">
                  <CheckCircle2 size={16} aria-hidden="true" className="text-star" />
                  {point}
                </li>
              ))}
            </ul>
          )}
        </div>

        {hero.tiles.length > 0 && (
          <ul className="grid grid-cols-2 gap-4" aria-label="What students prepare for">
            {hero.tiles.map((tile) => (
              <li key={tile.title} className="rounded-2xl bg-white p-5 text-ink shadow-xl">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-white"
                  style={{ backgroundColor: tile.colour }}
                >
                  <Target size={22} aria-hidden="true" />
                </span>
                <p className="mt-4 text-lg font-semibold" style={{ color: tile.colour }}>
                  {tile.title}
                </p>
                {tile.detail && <p className="mt-1 text-xs text-muted">{tile.detail}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

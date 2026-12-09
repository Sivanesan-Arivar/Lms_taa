// The frame of every page other than the home page: strip, header, a page heading, footer.
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { shownSections } from '../../config/navigation';
import type { SiteContent } from '../../contracts';
import type { SiteRoute } from '../../lib/seo';
import { AnnouncementStrip } from './AnnouncementStrip';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

interface SitePageShellProps {
  content: SiteContent;
  current: SiteRoute;
  children: ReactNode;
}

export function SitePageShell({ content, current, children }: SitePageShellProps) {
  const shown = shownSections(content);
  return (
    <div className="flex min-h-screen flex-col bg-white text-ink">
      <AnnouncementStrip announcement={content.announcement} />
      <SiteHeader content={content} shown={shown} active={null} current={current} />
      <main id="top" className="flex-1">
        {children}
      </main>
      <SiteFooter content={content} shown={shown} onHome={false} />
    </div>
  );
}

interface PageHeroProps {
  value: { eyebrow: string; title: string; subtitle: string };
}

/** The coloured band at the top of a page, in the hero's colours. */
export function PageHero({ value }: PageHeroProps) {
  return (
    <section className="site-hero text-white">
      <div className="mx-auto max-w-6xl px-4 py-14 text-center sm:py-20">
        {value.eyebrow && (
          <p className="inline-flex rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest">
            {value.eyebrow}
          </p>
        )}
        <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold leading-tight sm:text-[2.6rem] sm:leading-[1.15]">
          {value.title}
        </h1>
        {value.subtitle && <p className="mx-auto mt-4 max-w-2xl text-base text-white/85">{value.subtitle}</p>}
      </div>
    </section>
  );
}

/** Shown in place of a page the administrator has switched off. */
export function PageUnavailable() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold text-ink">This page is not available</h1>
      <p className="mt-2 text-sm text-muted">It may have moved, or it is not published at the moment.</p>
      <a
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-strong"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to the home page
      </a>
    </div>
  );
}

/** A friendly note for a page that is switched on but has nothing in it yet. */
export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="mx-auto max-w-md rounded-2xl border border-dashed border-line bg-canvas px-6 py-10 text-center text-sm text-muted">
      {children}
    </p>
  );
}

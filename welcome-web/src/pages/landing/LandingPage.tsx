// The public website: header, hero, the sections chosen in the content, sign-in band and footer.
import { useEffect } from 'react';
import { shownSections } from '../../config/navigation';
import type { SiteContent } from '../../contracts';
import { AnnouncementStrip } from './AnnouncementStrip';
import { HeroSection } from './HeroSection';
import { SectionBody } from './sections/SectionBody';
import { SignInBand } from './SignInBand';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { useActiveSection } from './useActiveSection';

/**
 * The public website. Everything it says, the order of its sections and its colours come
 * from the content saved in the administration portal. All of it is rendered as text.
 */
export function LandingPage({ content }: { content: SiteContent }) {
  const shown = shownSections(content);
  const active = useActiveSection(shown.map((section) => section.key));

  // Arriving from another page at "/#contact": the section exists only after this first
  // render, so the browser's own jump may have missed it.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(decodeURIComponent(id))?.scrollIntoView?.();
  }, []);

  return (
    <div className="min-h-screen bg-white text-ink">
      <AnnouncementStrip announcement={content.announcement} />

      <SiteHeader content={content} shown={shown} active={active} />

      <main id="top">
        <HeroSection hero={content.hero} />

        {shown.map((section) => (
          <section key={section.key} id={section.key} aria-label={section.navLabel}>
            <SectionBody content={content} sectionKey={section.key} />
          </section>
        ))}

        <SignInBand brand={content.brand} login={content.login} />
      </main>

      <SiteFooter content={content} shown={shown} />
    </div>
  );
}

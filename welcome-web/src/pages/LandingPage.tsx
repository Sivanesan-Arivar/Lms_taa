// The public website: header, hero, the sections chosen in the content, sign-in band and footer.
import type { SiteContent } from '../contracts';
import { AnnouncementStrip } from './landing/AnnouncementStrip';
import { HeroSection } from './landing/HeroSection';
import { hasContent, SectionBody } from './landing/sections/SectionBody';
import { SignInBand } from './landing/SignInBand';
import { SiteFooter } from './landing/SiteFooter';
import { SiteHeader } from './landing/SiteHeader';
import { useActiveSection } from './landing/useActiveSection';

/**
 * The public website. Everything it says, the order of its sections and its colours come
 * from the content saved in the administration portal. All of it is rendered as text.
 */
export function LandingPage({ content }: { content: SiteContent }) {
  const shown = content.sections.filter((section) => section.visible && hasContent(content, section.key));
  const active = useActiveSection(shown.map((section) => section.key));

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

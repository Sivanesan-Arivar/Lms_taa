// Picks the section component for a key of the landing page.
import type { SiteContent, SiteSectionKey } from '../../../contracts';
import { AchieversSection } from './AchieversSection';
import { ContactSection } from './ContactSection';
import { FaqsSection } from './FaqsSection';
import { FeaturesSection } from './FeaturesSection';
import { ProgrammesSection } from './ProgrammesSection';
import { StatsSection } from './StatsSection';
import { TestimonialsSection } from './TestimonialsSection';

/** A section with nothing in it is left out, whatever its switch says. */
export function hasContent(content: SiteContent, key: SiteSectionKey): boolean {
  return key === 'contact' ? true : content[key].items.length > 0;
}

/** The parts of the page below the hero, by key. Each is shown only when it has something in it. */
export function SectionBody({ content, sectionKey }: { content: SiteContent; sectionKey: SiteSectionKey }) {
  switch (sectionKey) {
    case 'stats':
      return <StatsSection stats={content.stats} />;
    case 'programmes':
      return <ProgrammesSection programmes={content.programmes} enquireUrl={content.contact.buttonUrl} />;
    case 'features':
      return <FeaturesSection features={content.features} />;
    case 'achievers':
      return <AchieversSection achievers={content.achievers} />;
    case 'testimonials':
      return <TestimonialsSection testimonials={content.testimonials} />;
    case 'faqs':
      return <FaqsSection faqs={content.faqs} />;
    case 'contact':
      return <ContactSection contact={content.contact} />;
  }
}

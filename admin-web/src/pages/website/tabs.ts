// The website editor's tabs, the content each tab edits, and the shared editing types.
import type { SiteContent, SiteSectionKey } from '../../contracts';

export const linkHint = 'A web address (https://…), mailto:, tel:, "#contact" for a part of the page, or "/login".';

export const tabs = [
  { id: 'design', label: 'Design' },
  { id: 'header', label: 'Header' },
  { id: 'hero', label: 'Top banner' },
  { id: 'sections', label: 'Page order' },
  { id: 'stats', label: 'Results' },
  { id: 'programmes', label: 'Courses' },
  { id: 'features', label: 'Online classroom' },
  { id: 'achievers', label: 'Achievers' },
  { id: 'testimonials', label: 'Testimonials' },
  { id: 'faqs', label: 'FAQs' },
  { id: 'contact', label: 'Contact' },
  { id: 'login', label: 'Login page' },
  { id: 'footer', label: 'Footer' },
  { id: 'about', label: 'About page' },
  { id: 'faculty', label: 'Faculty page' },
  { id: 'gallery', label: 'Gallery page' },
  { id: 'seo', label: 'Search engines' },
  { id: 'pictures', label: 'Pictures' },
] as const;
export type TabId = (typeof tabs)[number]['id'];

export const sectionNames: Record<SiteSectionKey, string> = {
  stats: 'Results',
  programmes: 'Courses',
  features: 'Online classroom',
  achievers: 'Achievers',
  testimonials: 'Testimonials',
  faqs: 'FAQs',
  contact: 'Contact',
};

type ObjectKey = Exclude<keyof SiteContent, 'sections'>;
export type Change = <K extends ObjectKey>(key: K, patch: Partial<SiteContent[K]>) => void;

/** What every tab panel receives: the draft and a way to change one part of it. */
export interface TabProps {
  draft: SiteContent;
  change: Change;
}

/** Which tab a part of the content is edited on, to point at the tab that holds a mistake. */
export const tabOf: Record<keyof SiteContent, TabId> = {
  brand: 'design',
  theme: 'design',
  announcement: 'header',
  header: 'header',
  hero: 'hero',
  sections: 'sections',
  stats: 'stats',
  programmes: 'programmes',
  features: 'features',
  achievers: 'achievers',
  testimonials: 'testimonials',
  faqs: 'faqs',
  contact: 'contact',
  login: 'login',
  footer: 'footer',
  about: 'about',
  faculty: 'faculty',
  gallery: 'gallery',
  seo: 'seo',
};

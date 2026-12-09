// The website's menus: landing-page sections, the optional pages, and links that work from any page.
import type { SiteContent, SiteSectionKey } from '../contracts';
import { OPTIONAL_PAGES, pathFor, type OptionalPage } from '../lib/seo';

export type Section = SiteContent['sections'][number];

export interface PageLink {
  key: OptionalPage;
  label: string;
  href: string;
}

/** A section with nothing in it is left out, whatever its switch says. */
export function hasContent(content: SiteContent, key: SiteSectionKey): boolean {
  return key === 'contact' ? true : content[key].items.length > 0;
}

/** The landing-page sections that are shown, in their saved order. */
export function shownSections(content: SiteContent): Section[] {
  return content.sections.filter((section) => section.visible && hasContent(content, section.key));
}

/** The About, Faculty and Gallery pages that are switched on, as real links. */
export function pageLinks(content: SiteContent): PageLink[] {
  return OPTIONAL_PAGES.filter((key) => content[key].visible).map((key) => ({
    key,
    label: content[key].navLabel,
    href: pathFor(key),
  }));
}

/**
 * A link that also works away from the landing page: "#contact" becomes "/#contact" there,
 * so it opens the home page at that section. Other addresses are unchanged.
 */
export function siteHref(url: string, onHome: boolean): string {
  return !onHome && url.startsWith('#') ? `/${url}` : url;
}

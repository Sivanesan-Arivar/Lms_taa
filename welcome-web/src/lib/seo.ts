// Search-engine and link-preview details in <head>: title, description, canonical, Open Graph, JSON-LD.
import type { SiteContent } from '../contracts';

/** Every page of the website. */
export type SiteRoute = 'home' | 'about' | 'faculty' | 'gallery' | 'admission' | 'login';
/** The pages an administrator can switch on and off. */
export type OptionalPage = 'about' | 'faculty' | 'gallery';

export const OPTIONAL_PAGES: readonly OptionalPage[] = ['about', 'faculty', 'gallery'];

const ROUTE_PATHS: Record<SiteRoute, string> = {
  home: '/',
  about: '/about',
  faculty: '/faculty',
  gallery: '/gallery',
  admission: '/admission',
  login: '/login',
};

/** Which page a browser path opens. Anything unknown is the home page. */
export function routeFor(pathname: string): SiteRoute {
  const path = pathname.replace(/\/+$/, '') || '/';
  const match = (Object.keys(ROUTE_PATHS) as SiteRoute[]).find((route) => ROUTE_PATHS[route] === path);
  return match ?? 'home';
}

export const pathFor = (route: SiteRoute): string => ROUTE_PATHS[route];

/** True for an optional page that the administrator has switched off. */
export function isHiddenPage(content: SiteContent, route: SiteRoute): boolean {
  return (OPTIONAL_PAGES as readonly string[]).includes(route) && !content[route as OptionalPage].visible;
}

/** An image address as a full URL, as link previews need. */
export function absoluteUrl(url: string, origin: string): string {
  return /^https?:\/\//i.test(url) ? url : `${origin.replace(/\/+$/, '')}${url.startsWith('/') ? '' : '/'}${url}`;
}

export interface PageMeta {
  title: string;
  description: string;
  /** Full canonical address; empty when the site's public address is not set. */
  canonical: string;
  image: string;
  indexable: boolean;
}

/** The title, description and addresses for one page. `origin` is used when siteUrl is empty. */
export function pageMeta(content: SiteContent, route: SiteRoute, origin: string): PageMeta {
  const { seo } = content;
  const base = seo.siteUrl || origin;
  const withSuffix = (label: string) => `${label} · ${seo.title}`;
  const hidden = isHiddenPage(content, route);

  let title = seo.title;
  let description = seo.description;
  if (hidden) {
    title = withSuffix('Page not available');
  } else if (route === 'about' || route === 'faculty' || route === 'gallery') {
    const page = content[route];
    title = withSuffix(page.navLabel);
    description = page.subtitle || seo.description;
  } else if (route === 'admission') {
    title = withSuffix('Admission');
    description = `Apply for admission to ${content.brand.name}. ${seo.description}`.trim().slice(0, 300);
  } else if (route === 'login') {
    title = withSuffix(content.header.loginLabel);
    description = content.login.subtitle || seo.description;
  }

  return {
    title,
    description,
    canonical: seo.siteUrl ? `${seo.siteUrl}${pathFor(route)}` : '',
    image: absoluteUrl(seo.shareImageUrl || content.brand.logoUrl, base),
    indexable: !hidden,
  };
}

/** The academy as schema.org structured data, for search results and maps. */
export function organizationJsonLd(content: SiteContent, origin: string): Record<string, unknown> {
  const { brand, contact, footer, seo } = content;
  const base = seo.siteUrl || origin;
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: brand.name,
    url: `${base.replace(/\/+$/, '')}/`,
    logo: absoluteUrl(brand.logoUrl, base),
  };
  if (seo.description) data.description = seo.description;
  if (contact.phones.length > 0) data.telephone = contact.phones.length === 1 ? contact.phones[0] : contact.phones;
  if (contact.emails.length > 0) data.email = contact.emails.length === 1 ? contact.emails[0] : contact.emails;
  if (contact.addressLines.length > 0 || seo.city || seo.region) {
    const address: Record<string, string> = { '@type': 'PostalAddress' };
    if (contact.addressLines.length > 0) address.streetAddress = contact.addressLines.join(', ');
    if (seo.city) address.addressLocality = seo.city;
    if (seo.region) address.addressRegion = seo.region;
    data.address = address;
  }
  const sameAs = footer.links.map((link) => link.url).filter((url) => /^https?:\/\//i.test(url));
  if (sameAs.length > 0) data.sameAs = sameAs;
  return data;
}

// ---- Writing to <head> ----

/** Finds the <meta> with this name or property, creating it once; never duplicates. */
function setMeta(attribute: 'name' | 'property', key: string, value: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!value) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', value);
}

function setCanonical(href: string): void {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', 'canonical');
    document.head.appendChild(element);
  }
  element.setAttribute('href', href);
}

const JSON_LD_ID = 'site-structured-data';

function setJsonLd(data: Record<string, unknown>): void {
  let element = document.getElementById(JSON_LD_ID);
  if (!element) {
    element = document.createElement('script');
    element.id = JSON_LD_ID;
    element.setAttribute('type', 'application/ld+json');
    document.head.appendChild(element);
  }
  // Text only, never markup. "<" is escaped too, so the JSON can never close the script tag.
  element.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
}

/** Puts the page's title, description, preview tags and structured data in <head>. Safe to call again. */
export function applySeo(content: SiteContent, route: SiteRoute, origin: string = window.location.origin): void {
  const meta = pageMeta(content, route, origin);
  const { seo, brand } = content;

  document.title = meta.title;
  setMeta('name', 'description', meta.description);
  setMeta('name', 'keywords', seo.keywords);
  setMeta('name', 'robots', meta.indexable ? 'index, follow' : 'noindex');
  setCanonical(meta.canonical);

  setMeta('property', 'og:type', 'website');
  setMeta('property', 'og:site_name', brand.name);
  setMeta('property', 'og:title', meta.title);
  setMeta('property', 'og:description', meta.description);
  setMeta('property', 'og:url', meta.canonical);
  setMeta('property', 'og:image', meta.image);

  setMeta('name', 'twitter:card', seo.shareImageUrl ? 'summary_large_image' : 'summary');
  setMeta('name', 'twitter:title', meta.title);
  setMeta('name', 'twitter:description', meta.description);
  setMeta('name', 'twitter:image', meta.image);

  setJsonLd(organizationJsonLd(content, origin));
}

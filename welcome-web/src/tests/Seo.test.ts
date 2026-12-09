// The search-engine and link-preview details written to <head>.
import { afterEach, describe, expect, it } from 'vitest';
import { defaultSiteContent, type SiteContent } from '../contracts';
import { applySeo, organizationJsonLd, routeFor } from '../lib/seo';

const content: SiteContent = {
  ...defaultSiteContent,
  seo: { ...defaultSiteContent.seo, siteUrl: 'https://www.academy.example' },
  footer: {
    ...defaultSiteContent.footer,
    links: [
      { label: 'YouTube', url: 'https://youtube.com/@academy' },
      { label: 'Admission', url: '/admission' },
    ],
  },
};

const meta = (selector: string) => document.head.querySelector(selector)?.getAttribute('content');

afterEach(() => {
  document.head.replaceChildren();
});

describe('routeFor', () => {
  it('maps paths to pages, ignoring a trailing slash', () => {
    expect(routeFor('/')).toBe('home');
    expect(routeFor('/about/')).toBe('about');
    expect(routeFor('/gallery')).toBe('gallery');
    expect(routeFor('/nowhere')).toBe('home');
  });
});

describe('applySeo', () => {
  it('sets title, description, canonical and Open Graph for a page', () => {
    applySeo(content, 'about', 'http://localhost:5170');

    expect(document.title).toBe(`About · ${content.seo.title}`);
    expect(meta('meta[name="description"]')).toBe(content.about.subtitle);
    expect(meta('meta[name="keywords"]')).toBe(content.seo.keywords);
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://www.academy.example/about');
    expect(meta('meta[property="og:title"]')).toBe(`About · ${content.seo.title}`);
    expect(meta('meta[property="og:type"]')).toBe('website');
    expect(meta('meta[property="og:url"]')).toBe('https://www.academy.example/about');
    expect(meta('meta[property="og:image"]')).toBe('https://www.academy.example/taa-logo.png');
    expect(meta('meta[property="og:site_name"]')).toBe(content.brand.name);
    expect(meta('meta[name="twitter:card"]')).toBe('summary');
  });

  it('uses the plain title on the home page and updates tags in place', () => {
    applySeo(content, 'about', 'http://localhost:5170');
    applySeo(content, 'home', 'http://localhost:5170');

    expect(document.title).toBe(content.seo.title);
    expect(meta('meta[name="description"]')).toBe(content.seo.description);
    expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.head.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(1);
  });

  it('leaves out the canonical link without a public address, and uses the share image', () => {
    const local: SiteContent = {
      ...content,
      seo: { ...content.seo, siteUrl: '', shareImageUrl: '/share.png' },
    };
    applySeo(local, 'home', 'http://localhost:5170');

    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.head.querySelector('meta[property="og:url"]')).toBeNull();
    expect(meta('meta[property="og:image"]')).toBe('http://localhost:5170/share.png');
    expect(meta('meta[name="twitter:card"]')).toBe('summary_large_image');
  });

  it('marks a switched-off page as not for indexing', () => {
    applySeo(content, 'faculty', 'http://localhost:5170');
    expect(document.title).toBe(`Page not available · ${content.seo.title}`);
    expect(meta('meta[name="robots"]')).toBe('noindex');
  });

  it('writes the academy as JSON-LD, as text', () => {
    const hostile: SiteContent = { ...content, brand: { ...content.brand, name: 'Academy</script><script>alert(1)</script>' } };
    applySeo(hostile, 'home', 'http://localhost:5170');

    const script = document.head.querySelector('script[type="application/ld+json"]');
    expect(script?.textContent).not.toContain('</script>');
    expect(document.head.querySelectorAll('script')).toHaveLength(1);
    const data = JSON.parse(script?.textContent ?? '{}');
    expect(data['@type']).toBe('EducationalOrganization');
    expect(data.name).toBe(hostile.brand.name);
  });
});

describe('organizationJsonLd', () => {
  it('describes the academy from the content', () => {
    const data = organizationJsonLd(content, 'http://localhost:5170');

    expect(data).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'EducationalOrganization',
      name: content.brand.name,
      url: 'https://www.academy.example/',
      logo: 'https://www.academy.example/taa-logo.png',
      telephone: content.contact.phones,
      email: content.contact.emails,
      address: {
        '@type': 'PostalAddress',
        streetAddress: content.contact.addressLines.join(', '),
        addressLocality: 'Thanjavur',
        addressRegion: 'Tamil Nadu',
      },
      sameAs: ['https://youtube.com/@academy'],
    });
  });
});

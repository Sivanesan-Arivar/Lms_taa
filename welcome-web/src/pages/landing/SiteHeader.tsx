// The sticky site header: logo, location, phone, login, and the section menus.
import { Menu, Phone, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { pageLinks, siteHref } from '../../config/navigation';
import type { SiteContent } from '../../contracts';
import { telHref } from '../../lib/phone';
import type { SiteRoute } from '../../lib/seo';
import { LocationText, type Section } from './HeaderParts';
import { MobileMenu } from './MobileMenu';
import { SectionNav } from './SectionNav';

interface SiteHeaderProps {
  content: SiteContent;
  shown: Section[];
  active: string | null;
  /** The page being shown. Away from the home page, section links lead back to it. */
  current?: SiteRoute;
}

export function SiteHeader({ content, shown, active, current = 'home' }: SiteHeaderProps) {
  const { brand, header } = content;
  const onHome = current === 'home';
  const extraLinks = header.extraLinks
    .filter((link) => link.url !== '')
    .map((link) => ({ ...link, url: siteHref(link.url, onHome) }));
  const pages = pageLinks(content);
  const locationUrl = siteHref(header.locationUrl || '#contact', onHome);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  // The phone menu closes with Escape, and focus goes back to its button.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="sticky top-0 z-20 bg-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:h-[4.5rem]">
        <div className="flex min-w-0 items-center gap-4">
          <a href={onHome ? '#top' : '/'} aria-label={`${brand.name} home`} className="shrink-0">
            <img src={brand.logoUrl} alt={brand.name} className="h-9 w-auto sm:h-11" />
          </a>
          {header.locationLabel && (
            <a
              href={locationUrl}
              className="hidden items-center gap-2 rounded-full bg-primary-soft px-4 py-2 text-sm font-medium text-ink hover:bg-accent-soft sm:inline-flex"
            >
              <LocationText header={header} />
            </a>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {header.phone && (
            <a
              href={telHref(header.phone)}
              aria-label={`Call ${header.phone}`}
              className="inline-flex items-center gap-2 rounded-full bg-primary-soft p-1.5 text-sm font-semibold text-primary-strong hover:bg-accent-soft md:pr-4"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white">
                <Phone size={15} aria-hidden="true" />
              </span>
              <span className="hidden md:inline">{header.phone}</span>
            </a>
          )}
          <a
            href="/login"
            className="inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white shadow-md hover:bg-primary-strong sm:px-6 sm:py-2.5"
          >
            {header.loginLabel}
          </a>
          <button
            ref={menuButton}
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink hover:bg-primary-soft md:hidden"
          >
            {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <MobileMenu
          content={content}
          shown={shown}
          pages={pages}
          extraLinks={extraLinks}
          current={current}
          locationUrl={locationUrl}
          onClose={closeMenu}
        />
      )}

      <SectionNav shown={shown} pages={pages} extraLinks={extraLinks} active={active} current={current} />
    </header>
  );
}

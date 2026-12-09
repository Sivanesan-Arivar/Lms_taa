// The phone menu opened from the header: section links, pages, extra links, logins and location.
import type { PageLink } from '../../config/navigation';
import type { SiteContent } from '../../contracts';
import type { SiteRoute } from '../../lib/seo';
import { LocationText, NavBadge, type ExtraLink, type Section } from './HeaderParts';

interface MobileMenuProps {
  content: SiteContent;
  shown: Section[];
  pages: PageLink[];
  extraLinks: ExtraLink[];
  current: SiteRoute;
  locationUrl: string;
  onClose: () => void;
}

const itemClass = 'flex items-center gap-2 py-3 text-[15px] font-medium text-ink hover:text-primary';

export function MobileMenu({ content, shown, pages, extraLinks, current, locationUrl, onClose }: MobileMenuProps) {
  const { header, login } = content;
  const onHome = current === 'home';
  return (
    <nav id="site-menu" aria-label="Menu" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-white px-4 pb-5 pt-2 shadow-lg md:hidden">
      <ul className="divide-y divide-line">
        {shown.map((section) => (
          <li key={section.key}>
            <a href={onHome ? `#${section.key}` : `/#${section.key}`} onClick={onClose} className={itemClass}>
              {section.navLabel}
            </a>
          </li>
        ))}
        {pages.map((page) => (
          <li key={page.key}>
            <a
              href={page.href}
              onClick={onClose}
              aria-current={current === page.key ? 'page' : undefined}
              className={`${itemClass} ${current === page.key ? 'text-primary-strong' : ''}`}
            >
              {page.label}
            </a>
          </li>
        ))}
        {extraLinks.map((link) => (
          <li key={`${link.label}-${link.url}`}>
            <a href={link.url} onClick={onClose} className={itemClass}>
              {link.label}
              {link.badge && <NavBadge>{link.badge}</NavBadge>}
            </a>
          </li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <a href="/login?portal=student" className="rounded-lg bg-primary px-3 py-2.5 text-center text-sm font-semibold text-white hover:bg-primary-strong">
          {login.studentLabel}
        </a>
        <a href="/login?portal=guardian" className="rounded-lg border border-primary px-3 py-2.5 text-center text-sm font-semibold text-primary-strong hover:bg-primary-soft">
          {login.guardianLabel}
        </a>
      </div>
      {header.locationLabel && (
        <a href={locationUrl} onClick={onClose} className="mt-4 flex items-center gap-2 text-sm text-muted hover:text-primary">
          <LocationText header={header} />
        </a>
      )}
    </nav>
  );
}

// The row of links under the header on wider screens: sections, pages and extra links.
import type { PageLink } from '../../config/navigation';
import type { SiteRoute } from '../../lib/seo';
import { NavBadge, type ExtraLink, type Section } from './HeaderParts';

interface SectionNavProps {
  shown: Section[];
  pages: PageLink[];
  extraLinks: ExtraLink[];
  active: string | null;
  current: SiteRoute;
}

const linkClass = 'site-nav-link relative inline-flex items-center whitespace-nowrap py-3.5 hover:text-primary';
const activeClass = 'is-active font-medium text-primary-strong';

export function SectionNav({ shown, pages, extraLinks, active, current }: SectionNavProps) {
  const onHome = current === 'home';
  return (
    <nav aria-label="Sections" className="hidden border-t border-line md:block">
      <ul className="mx-auto flex max-w-6xl items-stretch gap-8 overflow-x-auto px-4 text-[15px] text-ink">
        {shown.map((section) => {
          const isActive = onHome && active === section.key;
          return (
            <li key={section.key} className="shrink-0">
              <a
                href={onHome ? `#${section.key}` : `/#${section.key}`}
                aria-current={isActive ? 'true' : undefined}
                className={`${linkClass} ${isActive ? activeClass : ''}`}
              >
                {section.navLabel}
              </a>
            </li>
          );
        })}
        {pages.map((page) => (
          <li key={page.key} className="shrink-0">
            <a
              href={page.href}
              aria-current={current === page.key ? 'page' : undefined}
              className={`${linkClass} ${current === page.key ? activeClass : ''}`}
            >
              {page.label}
            </a>
          </li>
        ))}
        {extraLinks.map((link) => (
          <li key={`${link.label}-${link.url}`} className="shrink-0">
            <a href={link.url} className={`${linkClass} gap-1.5`}>
              {link.label}
              {link.badge && <NavBadge>{link.badge}</NavBadge>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

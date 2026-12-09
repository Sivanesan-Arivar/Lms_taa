// The row of section links under the header on wider screens, underlining the one on screen.
import { NavBadge, type ExtraLink, type Section } from './HeaderParts';

interface SectionNavProps {
  shown: Section[];
  extraLinks: ExtraLink[];
  active: string | null;
}

export function SectionNav({ shown, extraLinks, active }: SectionNavProps) {
  return (
    <nav aria-label="Sections" className="hidden border-t border-line md:block">
      <ul className="mx-auto flex max-w-6xl items-stretch gap-8 overflow-x-auto px-4 text-[15px] text-ink">
        {shown.map((section) => (
          <li key={section.key} className="shrink-0">
            <a
              href={`#${section.key}`}
              aria-current={active === section.key ? 'true' : undefined}
              className={`site-nav-link relative inline-flex items-center whitespace-nowrap py-3.5 hover:text-primary ${
                active === section.key ? 'is-active font-medium text-primary-strong' : ''
              }`}
            >
              {section.navLabel}
            </a>
          </li>
        ))}
        {extraLinks.map((link) => (
          <li key={`${link.label}-${link.url}`} className="shrink-0">
            <a
              href={link.url}
              className="site-nav-link relative inline-flex items-center gap-1.5 whitespace-nowrap py-3.5 hover:text-primary"
            >
              {link.label}
              {link.badge && <NavBadge>{link.badge}</NavBadge>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

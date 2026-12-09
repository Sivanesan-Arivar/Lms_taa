// The site footer: about text, page links, login links and contact details.
import { pageLinks, siteHref } from '../../config/navigation';
import type { SiteContent } from '../../contracts';
import { telHref } from '../../lib/phone';
import type { Section } from './HeaderParts';

interface SiteFooterProps {
  content: SiteContent;
  shown: Section[];
  /** False away from the home page, where section links lead back to it. */
  onHome?: boolean;
}

export function SiteFooter({ content, shown, onHome = true }: SiteFooterProps) {
  const { brand, contact, footer, login } = content;
  const pages = pageLinks(content);
  return (
    <footer className="bg-[#0d1030] text-white/80">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <span className="inline-flex rounded-xl bg-white px-3 py-2">
            <img src={brand.logoUrl} alt="" className="h-10 w-auto" />
          </span>
          {brand.tagline && <p className="mt-4 text-sm font-semibold text-white">{brand.tagline}</p>}
          {footer.about && <p className="mt-2 text-sm">{footer.about}</p>}
        </div>
        <nav aria-label="Explore">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white">Explore</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {shown.map((section) => (
              <li key={section.key}>
                <a href={onHome ? `#${section.key}` : `/#${section.key}`} className="hover:text-white">
                  {section.navLabel}
                </a>
              </li>
            ))}
            {pages.map((page) => (
              <li key={page.key}>
                <a href={page.href} className="hover:text-white">
                  {page.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Login and links">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white">Login</h2>
          <ul className="mt-4 space-y-2 text-sm">
            <li>
              <a href="/login?portal=student" className="hover:text-white">
                {login.studentLabel}
              </a>
            </li>
            <li>
              <a href="/login?portal=guardian" className="hover:text-white">
                {login.guardianLabel}
              </a>
            </li>
            {footer.links
              .filter((link) => link.url !== '')
              .map((link) => (
                <li key={`${link.label}-${link.url}`}>
                  <a href={siteHref(link.url, onHome)} className="hover:text-white">
                    {link.label}
                  </a>
                </li>
              ))}
          </ul>
        </nav>
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white">Contact</h2>
          <address className="mt-4 space-y-2 text-sm not-italic">
            {contact.addressLines.length > 0 && <p>{contact.addressLines.join(', ')}</p>}
            {contact.phones.length > 0 && (
              <p>
                {contact.phones.map((phone, index) => (
                  <span key={phone}>
                    {index > 0 && ' · '}
                    <a href={telHref(phone)} className="hover:text-white">
                      {phone}
                    </a>
                  </span>
                ))}
              </p>
            )}
            {contact.emails[0] && (
              <p>
                <a href={`mailto:${contact.emails[0]}`} className="[overflow-wrap:anywhere] hover:text-white">
                  {contact.emails[0]}
                </a>
              </p>
            )}
          </address>
        </div>
      </div>
      {footer.copyright && (
        <p className="border-t border-white/10 px-4 py-5 text-center text-xs text-white/70">
          © {new Date().getFullYear()} {footer.copyright}
        </p>
      )}
    </footer>
  );
}

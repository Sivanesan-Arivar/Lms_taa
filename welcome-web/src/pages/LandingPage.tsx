import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  GraduationCap,
  Mail,
  MapPin,
  Menu,
  Phone,
  PlayCircle,
  Plus,
  Quote,
  ShieldCheck,
  Star,
  Target,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { staffLoginUrl } from '../config/portals';
import type { SiteContent, SiteIcon, SiteSectionKey } from '../contracts';

const icons: Record<SiteIcon, LucideIcon> = {
  video: PlayCircle,
  test: FileCheck2,
  assignment: ClipboardList,
  results: Award,
  calendar: CalendarCheck,
  parents: UsersRound,
  book: BookOpen,
  target: Target,
  clock: Clock,
  star: Star,
  shield: ShieldCheck,
  teacher: GraduationCap,
};

/** A dialling link. Ten-digit numbers are Indian mobile numbers without the country code. */
export function telHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  return `tel:${/^\d{10}$/.test(digits) ? `+91${digits}` : digits}`;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

/** A section with nothing in it is left out, whatever its switch says. */
function hasContent(content: SiteContent, key: SiteSectionKey): boolean {
  return key === 'contact' ? true : content[key].items.length > 0;
}

/** Which section of the page is on screen, so its link in the header can be underlined. */
function useActiveSection(keys: string[]): string | null {
  const [active, setActive] = useState<string | null>(null);
  const watched = keys.join(',');
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
      },
      // A section counts once it reaches the middle band of the window.
      { rootMargin: '-40% 0px -50% 0px' },
    );
    for (const key of watched.split(',')) {
      const element = document.getElementById(key);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [watched]);
  return active;
}

function Heading({ value, light }: { value: { eyebrow: string; title: string; subtitle: string }; light?: boolean }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      {value.eyebrow && (
        <p className={`text-xs font-semibold uppercase tracking-widest ${light ? 'text-white/80' : 'text-accent'}`}>
          {value.eyebrow}
        </p>
      )}
      <h2 className={`mt-2 text-2xl font-semibold sm:text-3xl ${light ? 'text-white' : 'text-ink'}`}>{value.title}</h2>
      {value.subtitle && (
        <p className={`mt-3 text-sm sm:text-base ${light ? 'text-white/85' : 'text-muted'}`}>{value.subtitle}</p>
      )}
    </div>
  );
}

const solidButton =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-strong';

/** The parts of the page below the hero, by key. Each is shown only when it has something in it. */
function sectionBody(content: SiteContent, key: SiteSectionKey): ReactNode {
  const { contact } = content;
  switch (key) {
    case 'stats':
      return (
        <div className="site-band text-white">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <Heading value={content.stats} light />
            <dl className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {content.stats.items.map((item) => (
                <div key={item.label} className="rounded-2xl border border-white/15 bg-white/10 p-5 text-center">
                  <dd className="text-3xl font-bold sm:text-4xl">{item.value}</dd>
                  <dt className="mt-1.5 text-sm text-white/85">{item.label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </div>
      );

    case 'programmes':
      return (
        <div className="mx-auto max-w-6xl px-4 py-16">
          <Heading value={content.programmes} />
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {content.programmes.items.map((item) => (
              <li key={item.name} className="site-card flex flex-col rounded-2xl border border-line bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <GraduationCap size={20} aria-hidden="true" />
                  </span>
                  {item.badge && (
                    <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent">
                      {item.badge}
                    </span>
                  )}
                </div>
                <h3 className="mt-4 text-base font-semibold text-ink">{item.name}</h3>
                {item.audience && <p className="mt-0.5 text-xs font-medium text-primary">{item.audience}</p>}
                {item.detail && <p className="mt-2 flex-1 text-sm text-muted">{item.detail}</p>}
                {contact.buttonUrl && (
                  <a
                    href={contact.buttonUrl}
                    aria-label={`Enquire about ${item.name}`}
                    className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-strong hover:text-accent"
                  >
                    Enquire <ArrowRight size={15} aria-hidden="true" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      );

    case 'features':
      return (
        <div className="bg-canvas">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <Heading value={content.features} />
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {content.features.items.map((item) => {
                const Icon = icons[item.icon];
                return (
                  <li key={item.title} className="site-card rounded-2xl border border-line bg-white p-6">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white">
                      <Icon size={24} aria-hidden="true" />
                    </span>
                    <h3 className="mt-4 text-base font-semibold text-ink">{item.title}</h3>
                    {item.detail && <p className="mt-1.5 text-sm text-muted">{item.detail}</p>}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      );

    case 'achievers':
      return (
        <div className="mx-auto max-w-6xl px-4 py-16">
          <Heading value={content.achievers} />
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {content.achievers.items.map((item) => (
              <li
                key={`${item.name}-${item.achievement}`}
                className="site-card rounded-2xl border border-line bg-white p-5 text-center"
              >
                <span
                  aria-hidden="true"
                  className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-lg font-semibold text-white"
                >
                  {initials(item.name)}
                </span>
                <h3 className="mt-3 text-base font-semibold text-ink">{item.name}</h3>
                <p className="mt-1 inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                  {item.achievement}
                </p>
                {item.detail && <p className="mt-2 text-sm text-muted">{item.detail}</p>}
              </li>
            ))}
          </ul>
        </div>
      );

    case 'testimonials':
      return (
        <div className="bg-canvas">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <Heading value={content.testimonials} />
            <ul className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {content.testimonials.items.map((item) => (
                <li
                  key={`${item.name}-${item.quote.slice(0, 24)}`}
                  className="site-card rounded-2xl border border-line bg-white p-6"
                >
                  <figure>
                    <Quote size={26} aria-hidden="true" className="text-accent" />
                    <blockquote className="mt-3 text-sm text-ink">{item.quote}</blockquote>
                    <figcaption className="mt-4 text-sm">
                      <span className="font-semibold text-ink">{item.name}</span>
                      {item.role && <span className="block text-xs text-muted">{item.role}</span>}
                    </figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </div>
        </div>
      );

    case 'faqs':
      return (
        <div className="mx-auto max-w-3xl px-4 py-16">
          <Heading value={content.faqs} />
          <div className="mt-8 space-y-3">
            {content.faqs.items.map((item) => (
              <details key={item.question} className="site-faq rounded-2xl border border-line bg-white px-5 py-4">
                <summary className="flex items-center justify-between gap-4 text-[15px] font-semibold text-ink">
                  {item.question}
                  <span className="site-faq-mark flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary transition-transform">
                    <Plus size={16} aria-hidden="true" />
                  </span>
                </summary>
                <p className="mt-3 text-sm text-muted">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      );

    case 'contact':
      return (
        <div className="bg-canvas">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <Heading value={contact} />
            <ul className="mt-10 grid gap-5 md:grid-cols-3">
              {contact.addressLines.length > 0 && (
                <li className="rounded-2xl border border-line bg-white p-6">
                  <MapPin size={22} aria-hidden="true" className="text-primary" />
                  <h3 className="mt-3 text-base font-semibold text-ink">Visit</h3>
                  <p className="mt-1 text-sm text-muted">
                    {contact.addressLines.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </p>
                  {contact.hours && <p className="mt-2 text-sm text-ink">{contact.hours}</p>}
                  {contact.mapUrl && (
                    <a
                      href={contact.mapUrl}
                      className="mt-2 inline-block text-sm font-semibold text-primary-strong hover:underline"
                    >
                      Open in maps
                    </a>
                  )}
                </li>
              )}
              {contact.phones.length > 0 && (
                <li className="rounded-2xl border border-line bg-white p-6">
                  <Phone size={22} aria-hidden="true" className="text-primary" />
                  <h3 className="mt-3 text-base font-semibold text-ink">Call</h3>
                  <ul className="mt-1 space-y-0.5 text-sm">
                    {contact.phones.map((phone) => (
                      <li key={phone}>
                        <a href={telHref(phone)} className="text-primary-strong hover:underline">
                          {phone}
                        </a>
                      </li>
                    ))}
                  </ul>
                </li>
              )}
              {contact.emails.length > 0 && (
                <li className="rounded-2xl border border-line bg-white p-6">
                  <Mail size={22} aria-hidden="true" className="text-primary" />
                  <h3 className="mt-3 text-base font-semibold text-ink">Email</h3>
                  <ul className="mt-1 space-y-0.5">
                    {contact.emails.map((email) => (
                      <li key={email}>
                        <a
                          href={`mailto:${email}`}
                          className="text-xs text-primary-strong [overflow-wrap:anywhere] hover:underline"
                        >
                          {email}
                        </a>
                      </li>
                    ))}
                  </ul>
                </li>
              )}
            </ul>
            {contact.buttonLabel && contact.buttonUrl && (
              <p className="mt-8 text-center">
                <a href={contact.buttonUrl} className={solidButton}>
                  {contact.buttonLabel} <ArrowRight size={16} aria-hidden="true" />
                </a>
              </p>
            )}
          </div>
        </div>
      );
  }
}

/**
 * The public website. Everything it says, the order of its sections and its colours come
 * from the content saved in the administration portal. All of it is rendered as text.
 */
export function LandingPage({ content }: { content: SiteContent }) {
  const { brand, header, hero, announcement, contact, footer, login } = content;
  const shown = content.sections.filter((section) => section.visible && hasContent(content, section.key));
  const active = useActiveSection(shown.map((section) => section.key));
  const extraLinks = header.extraLinks.filter((link) => link.url !== '');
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
    <div className="min-h-screen bg-white text-ink">
      {announcement.visible && announcement.text && (
        <p className="site-strip px-4 py-2 text-center text-[13px] font-medium text-white">
          {announcement.text}
          {announcement.linkLabel && announcement.linkUrl && (
            <a href={announcement.linkUrl} className="ml-2 underline underline-offset-2 hover:no-underline">
              {announcement.linkLabel}
            </a>
          )}
        </p>
      )}

      <header className="sticky top-0 z-20 bg-white shadow-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:h-[4.5rem]">
          <div className="flex min-w-0 items-center gap-4">
            <a href="#top" aria-label={`${brand.name} home`} className="shrink-0">
              <img src={brand.logoUrl} alt={brand.name} className="h-9 w-auto sm:h-11" />
            </a>
            {header.locationLabel && (
              <a
                href={header.locationUrl || '#contact'}
                className="hidden items-center gap-2 rounded-full bg-primary-soft px-4 py-2 text-sm font-medium text-ink hover:bg-accent-soft sm:inline-flex"
              >
                <MapPin size={16} aria-hidden="true" className="text-primary" />
                {header.locationLabel}
                {header.locationLinkLabel && <span className="text-primary-strong">{header.locationLinkLabel}</span>}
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
          <nav id="site-menu" aria-label="Menu" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-white px-4 pb-5 pt-2 shadow-lg md:hidden">
            <ul className="divide-y divide-line">
              {shown.map((section) => (
                <li key={section.key}>
                  <a href={`#${section.key}`} onClick={closeMenu} className="block py-3 text-[15px] font-medium text-ink hover:text-primary">
                    {section.navLabel}
                  </a>
                </li>
              ))}
              {extraLinks.map((link) => (
                <li key={`${link.label}-${link.url}`}>
                  <a href={link.url} onClick={closeMenu} className="flex items-center gap-2 py-3 text-[15px] font-medium text-ink hover:text-primary">
                    {link.label}
                    {link.badge && (
                      <span className="rounded-full bg-star px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                        {link.badge}
                      </span>
                    )}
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
              <a href={header.locationUrl || '#contact'} onClick={closeMenu} className="mt-4 flex items-center gap-2 text-sm text-muted hover:text-primary">
                <MapPin size={16} aria-hidden="true" className="text-primary" />
                {header.locationLabel}
                {header.locationLinkLabel && <span className="text-primary-strong">{header.locationLinkLabel}</span>}
              </a>
            )}
          </nav>
        )}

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
                  {link.badge && (
                    <span className="rounded-full bg-star px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                      {link.badge}
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main id="top">
        <section className="site-hero relative overflow-hidden text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 lg:grid-cols-[1.1fr_1fr] lg:py-20">
            <div>
              {hero.eyebrow && (
                <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide">
                  <Star size={13} aria-hidden="true" className="text-star" fill="currentColor" />
                  {hero.eyebrow}
                </p>
              )}
              <h1 className="mt-5 text-3xl font-bold leading-tight sm:text-[2.9rem] sm:leading-[1.12]">{hero.title}</h1>
              {hero.subtitle && <p className="mt-4 max-w-xl text-base text-white/85">{hero.subtitle}</p>}
              <div className="mt-7 flex flex-wrap gap-3">
                {hero.primaryLabel && hero.primaryUrl && (
                  <a
                    href={hero.primaryUrl}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-primary-strong shadow-lg hover:bg-primary-soft"
                  >
                    {hero.primaryLabel} <ArrowRight size={16} aria-hidden="true" />
                  </a>
                )}
                {hero.secondaryLabel && hero.secondaryUrl && (
                  <a
                    href={hero.secondaryUrl}
                    className="inline-flex items-center justify-center rounded-lg border border-white/60 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
                  >
                    {hero.secondaryLabel}
                  </a>
                )}
              </div>
              {hero.points.length > 0 && (
                <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/90">
                  {hero.points.map((point) => (
                    <li key={point} className="inline-flex items-center gap-2">
                      <CheckCircle2 size={16} aria-hidden="true" className="text-star" />
                      {point}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {hero.tiles.length > 0 && (
              <ul className="grid grid-cols-2 gap-4" aria-label="What students prepare for">
                {hero.tiles.map((tile) => (
                  <li key={tile.title} className="rounded-2xl bg-white p-5 text-ink shadow-xl">
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: tile.colour }}
                    >
                      <Target size={22} aria-hidden="true" />
                    </span>
                    <p className="mt-4 text-lg font-semibold" style={{ color: tile.colour }}>
                      {tile.title}
                    </p>
                    {tile.detail && <p className="mt-1 text-xs text-muted">{tile.detail}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {shown.map((section) => (
          <section key={section.key} id={section.key} aria-label={section.navLabel}>
            {sectionBody(content, section.key)}
          </section>
        ))}

        <section aria-label="Sign in" className="site-band text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-12">
            <div>
              <h2 className="text-2xl font-semibold">Already studying with {brand.shortName}?</h2>
              {login.subtitle && <p className="mt-1.5 text-sm text-white/85">{login.subtitle}</p>}
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                href="/login?portal=student"
                className="inline-flex items-center justify-center rounded-lg bg-white px-6 py-3 text-sm font-semibold text-primary-strong hover:bg-primary-soft"
              >
                {login.studentLabel}
              </a>
              <a
                href="/login?portal=guardian"
                className="inline-flex items-center justify-center rounded-lg border border-white/60 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
              >
                {login.guardianLabel}
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#0d1030] text-white/80">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span className="inline-flex rounded-xl bg-white px-3 py-2">
              <img src={brand.logoUrl} alt="" className="h-10 w-auto" />
            </span>
            {brand.tagline && <p className="mt-4 text-sm font-semibold text-white">{brand.tagline}</p>}
            {footer.about && <p className="mt-2 text-sm">{footer.about}</p>}
          </div>
          <nav aria-label="On this page">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white">Explore</h2>
            <ul className="mt-4 space-y-2 text-sm">
              {shown.map((section) => (
                <li key={section.key}>
                  <a href={`#${section.key}`} className="hover:text-white">
                    {section.navLabel}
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
              {login.showStaffLink && (
                <li>
                  <a href={staffLoginUrl} className="hover:text-white">
                    Staff login
                  </a>
                </li>
              )}
              {footer.links
                .filter((link) => link.url !== '')
                .map((link) => (
                  <li key={`${link.label}-${link.url}`}>
                    <a href={link.url} className="hover:text-white">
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
    </div>
  );
}

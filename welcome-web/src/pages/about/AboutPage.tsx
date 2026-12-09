// The About page: the academy's story, highlight figures, and its mission and vision.
import { ArrowRight, Compass, Target } from 'lucide-react';
import type { SiteContent } from '../../contracts';
import { PageHero, PageUnavailable, SitePageShell } from '../landing';

/** One row on wide screens for up to four figures; two rows of three for five or six. */
const highlightColumns: Record<number, string> = {
  1: 'grid-cols-1 max-w-sm',
  2: 'grid-cols-2 max-w-3xl',
  3: 'grid-cols-2 max-w-6xl lg:grid-cols-3',
  4: 'grid-cols-2 max-w-6xl lg:grid-cols-4',
};

export function AboutPage({ content }: { content: SiteContent }) {
  const { about, contact } = content;
  if (!about.visible) {
    return (
      <SitePageShell content={content} current="about">
        <PageUnavailable />
      </SitePageShell>
    );
  }

  const aims = [
    { key: 'mission', title: 'Our mission', text: about.mission, Icon: Target },
    { key: 'vision', title: 'Our vision', text: about.vision, Icon: Compass },
  ].filter((aim) => aim.text);

  return (
    <SitePageShell content={content} current="about">
      <PageHero value={about} />

      {(about.paragraphs.length > 0 || about.imageUrl) && (
        <section aria-label="Our story" className="mx-auto max-w-6xl px-4 py-16">
          <div className={`grid items-center gap-10 ${about.imageUrl ? 'lg:grid-cols-2' : ''}`}>
            {about.imageUrl && (
              <img
                src={about.imageUrl}
                alt={about.title}
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] w-full rounded-2xl object-cover shadow-xl"
              />
            )}
            <div className={`space-y-4 text-base leading-relaxed text-ink ${about.imageUrl ? '' : 'mx-auto max-w-3xl'}`}>
              {about.paragraphs.map((paragraph, index) => (
                <p key={index} className="whitespace-pre-wrap">
                  {paragraph}
                </p>
              ))}
            </div>
          </div>
        </section>
      )}

      {about.highlights.length > 0 && (
        <section aria-label="Highlights" className="site-band text-white">
          <dl className={`mx-auto grid gap-4 px-4 py-12 ${highlightColumns[about.highlights.length] ?? 'grid-cols-2 max-w-6xl lg:grid-cols-3'}`}>
            {about.highlights.map((item) => (
              <div key={`${item.value}-${item.label}`} className="rounded-2xl border border-white/15 bg-white/10 p-5 text-center">
                <dd className="text-3xl font-bold sm:text-4xl">{item.value}</dd>
                <dt className="mt-1.5 text-sm text-white/85">{item.label}</dt>
              </div>
            ))}
          </dl>
        </section>
      )}

      {aims.length > 0 && (
        <section aria-label="Mission and vision" className="bg-canvas">
          <ul className={`mx-auto grid gap-5 px-4 py-16 ${aims.length > 1 ? 'max-w-6xl md:grid-cols-2' : 'max-w-3xl'}`}>
            {aims.map(({ key, title, text, Icon }) => (
              <li key={key} className="site-card rounded-2xl border border-line bg-white p-7">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <Icon size={24} aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-lg font-semibold text-ink">{title}</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted">{text}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Get in touch" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-14">
        <div>
          <h2 className="text-2xl font-semibold text-ink">{contact.title}</h2>
          {contact.subtitle && <p className="mt-1.5 text-sm text-muted">{contact.subtitle}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          {contact.buttonLabel && contact.buttonUrl && (
            <a
              href={contact.buttonUrl.startsWith('#') ? `/${contact.buttonUrl}` : contact.buttonUrl}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-strong"
            >
              {contact.buttonLabel} <ArrowRight size={16} aria-hidden="true" />
            </a>
          )}
          <a
            href="/#contact"
            className="inline-flex items-center rounded-lg border border-primary px-5 py-2.5 text-sm font-semibold text-primary-strong hover:bg-primary-soft"
          >
            Contact details
          </a>
        </div>
      </section>
    </SitePageShell>
  );
}

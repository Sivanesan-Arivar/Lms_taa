// The contact cards (visit, call, email) and the contact button.
import { ArrowRight, Mail, MapPin, Phone } from 'lucide-react';
import type { SiteContent } from '../../../contracts';
import { telHref } from '../../../lib/phone';
import { SectionHeading } from '../SectionHeading';

const solidButton =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-strong';

export function ContactSection({ contact }: { contact: SiteContent['contact'] }) {
  return (
    <div className="bg-canvas">
      <div className="mx-auto max-w-6xl px-4 py-16">
        <SectionHeading value={contact} />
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

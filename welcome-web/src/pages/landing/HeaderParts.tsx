// Small pieces repeated in the header's menus: a link badge and the location label.
import { MapPin } from 'lucide-react';
import type { SiteContent } from '../../contracts';

export type { Section } from '../../config/navigation';
export type ExtraLink = SiteContent['header']['extraLinks'][number];

export function NavBadge({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-star px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{children}</span>
  );
}

/** The pin, place name and link text shown in a location link. */
export function LocationText({ header }: { header: SiteContent['header'] }) {
  return (
    <>
      <MapPin size={16} aria-hidden="true" className="text-primary" />
      {header.locationLabel}
      {header.locationLinkLabel && <span className="text-primary-strong">{header.locationLinkLabel}</span>}
    </>
  );
}

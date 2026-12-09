// The optional announcement line above the header.
import type { SiteContent } from '../../contracts';

export function AnnouncementStrip({ announcement }: { announcement: SiteContent['announcement'] }) {
  if (!(announcement.visible && announcement.text)) return null;
  return (
    <p className="site-strip px-4 py-2 text-center text-[13px] font-medium text-white">
      {announcement.text}
      {announcement.linkLabel && announcement.linkUrl && (
        <a href={announcement.linkUrl} className="ml-2 underline underline-offset-2 hover:no-underline">
          {announcement.linkLabel}
        </a>
      )}
    </p>
  );
}

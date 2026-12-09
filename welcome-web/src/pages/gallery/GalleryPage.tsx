// The Gallery page: pictures in columns, filtered by album, opened large in a viewer.
import { ImageOff } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { FilterChips } from '../../components/FilterChips';
import type { SiteContent } from '../../contracts';
import { distinct } from '../../lib/distinct';
import { EmptyNote, PageHero, PageUnavailable, SitePageShell } from '../landing';
import { Lightbox, pictureLabel } from './Lightbox';

export type GalleryItem = SiteContent['gallery']['items'][number];

export function GalleryPage({ content }: { content: SiteContent }) {
  const { gallery } = content;
  const [album, setAlbum] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastOpened = useRef<number>(0);

  const close = useCallback(() => {
    setOpen(null);
    // Focus goes back to the picture that was being viewed.
    thumbs.current[lastOpened.current]?.focus();
  }, []);
  const moveTo = useCallback((index: number) => {
    lastOpened.current = index;
    setOpen(index);
  }, []);

  if (!gallery.visible) {
    return (
      <SitePageShell content={content} current="gallery">
        <PageUnavailable />
      </SitePageShell>
    );
  }

  const albums = distinct(gallery.items.map((item) => item.album));
  const items = album ? gallery.items.filter((item) => item.album.trim() === album) : gallery.items;
  const chooseAlbum = (value: string | null) => {
    setAlbum(value);
    setOpen(null);
  };

  return (
    <SitePageShell content={content} current="gallery">
      <PageHero value={gallery} />
      <section aria-label="Pictures" className="mx-auto max-w-6xl px-4 py-14">
        {gallery.items.length === 0 ? (
          <EmptyNote>
            <ImageOff size={28} aria-hidden="true" className="mx-auto mb-3 text-muted" />
            Pictures will be added here soon.
          </EmptyNote>
        ) : (
          <>
            {albums.length >= 2 && (
              <div className="mb-10">
                <FilterChips label="Filter by album" options={albums} value={album} onChange={chooseAlbum} />
              </div>
            )}
            <ul className="columns-1 gap-4 sm:columns-2 lg:columns-3">
              {items.map((item, index) => (
                <li key={`${item.imageUrl}-${index}`} className="mb-4 break-inside-avoid">
                  <button
                    ref={(element) => {
                      thumbs.current[index] = element;
                    }}
                    type="button"
                    onClick={() => moveTo(index)}
                    aria-label={`Open ${pictureLabel(item, index)}`}
                    className="group site-card block w-full overflow-hidden rounded-2xl border border-line bg-white text-left"
                  >
                    <img
                      src={item.imageUrl}
                      alt={pictureLabel(item, index)}
                      loading="lazy"
                      decoding="async"
                      className="block w-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    {item.caption && <span className="block px-4 py-3 text-sm text-ink">{item.caption}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {open !== null && <Lightbox items={items} index={open} onMove={moveTo} onClose={close} />}
    </SitePageShell>
  );
}

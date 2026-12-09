// A full-screen picture viewer: Escape closes, arrow keys move, focus stays inside while open.
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { GalleryItem } from './GalleryPage';

interface LightboxProps {
  items: GalleryItem[];
  index: number;
  onMove: (index: number) => void;
  onClose: () => void;
}

export const pictureLabel = (item: GalleryItem, index: number) => item.caption || `Picture ${index + 1}`;

export function Lightbox({ items, index, onMove, onClose }: LightboxProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const item = items[index];
  const count = items.length;
  const move = (step: number) => onMove((index + step + count) % count);

  // Focus starts on Close; the page behind does not scroll while the viewer is open.
  useEffect(() => {
    closeButton.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowRight' && count > 1) {
        event.preventDefault();
        onMove((index + 1) % count);
      } else if (event.key === 'ArrowLeft' && count > 1) {
        event.preventDefault();
        onMove((index - 1 + count) % count);
      } else if (event.key === 'Tab' && dialog.current) {
        // Keep Tab inside the viewer.
        const focusable = [...dialog.current.querySelectorAll<HTMLElement>('button')];
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [index, count, onMove, onClose]);

  if (!item) return null;
  const label = pictureLabel(item, index);
  const navButton =
    'absolute top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/30';

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-50 flex flex-col bg-[#0a0c22]/95 p-3 sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex items-center justify-between gap-3 text-sm text-white/80">
        <span aria-live="polite">
          {index + 1} / {count}
        </span>
        <button
          ref={closeButton}
          type="button"
          onClick={onClose}
          aria-label="Close picture"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/30"
        >
          <X size={22} aria-hidden="true" />
        </button>
      </div>

      <figure
        className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-3 py-3"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <img src={item.imageUrl} alt={label} className="max-h-full min-h-0 max-w-full rounded-lg object-contain shadow-2xl" />
        {(item.caption || item.album) && (
          <figcaption className="max-w-3xl text-center text-sm text-white">
            {item.caption}
            {item.album && <span className="ml-2 rounded-full bg-white/15 px-2.5 py-0.5 text-xs text-white/85">{item.album}</span>}
          </figcaption>
        )}
        {count > 1 && (
          <>
            <button type="button" onClick={() => move(-1)} aria-label="Previous picture" className={`${navButton} left-0 sm:left-2`}>
              <ChevronLeft size={26} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => move(1)} aria-label="Next picture" className={`${navButton} right-0 sm:right-2`}>
              <ChevronRight size={26} aria-hidden="true" />
            </button>
          </>
        )}
      </figure>
    </div>
  );
}

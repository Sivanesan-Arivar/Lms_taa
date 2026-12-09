// Tracks which landing-page section is on screen.
import { useEffect, useState } from 'react';

/** Which section of the page is on screen, so its link in the header can be underlined. */
export function useActiveSection(keys: string[]): string | null {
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

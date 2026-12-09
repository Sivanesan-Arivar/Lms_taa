// Open/close state, keyboard handling and focus for the phone's slide-out menu.
import { useEffect, useRef, useState } from 'react';

export function useMobileMenu(pathname: string) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // Choosing a page closes the slide-out menu.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // While the menu is open: Escape closes it, and focus starts on its close button and
  // returns to the menu button afterwards.
  useEffect(() => {
    if (!menuOpen) return;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const opener = menuButton.current;
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [menuOpen]);

  return { menuOpen, setMenuOpen, menuButton, closeButton };
}

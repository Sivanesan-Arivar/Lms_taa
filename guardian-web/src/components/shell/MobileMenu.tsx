// The slide-out menu used on a phone in place of the sidebar.
import { X } from 'lucide-react';
import type { RefObject } from 'react';
import { cornerButton, SidebarContent } from './SidebarContent';

interface MobileMenuProps {
  closeButton: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}

export function MobileMenu({ closeButton, onClose }: MobileMenuProps) {
  return (
    <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
        className="drawer-backdrop absolute inset-0 h-full w-full bg-ink/40"
      />
      <div className="drawer-panel relative flex h-full w-72 max-w-[85vw] flex-col bg-white px-3 py-4 shadow-2xl">
        <SidebarContent
          compact={false}
          corner={
            <button ref={closeButton} type="button" onClick={onClose} aria-label="Close menu" className={cornerButton}>
              <X size={20} aria-hidden="true" />
            </button>
          }
        />
      </div>
    </div>
  );
}

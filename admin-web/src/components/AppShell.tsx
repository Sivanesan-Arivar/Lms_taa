import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { cornerButton, SidebarContent } from './shell/SidebarContent';
import { TopBar } from './shell/TopBar';

/**
 * The frame every page sits in: sidebar, top bar, content area. From tablet width up the
 * sidebar is always there and can be collapsed to icons; on a phone it is a slide-out menu
 * opened from the top bar, with full labels.
 */
export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();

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

  return (
    <div className="h-dvh bg-canvas">
      <div className="flex h-full w-full overflow-hidden bg-white">
        <aside
          className={`hidden shrink-0 flex-col border-r border-line px-3 py-4 md:flex ${collapsed ? 'w-[68px]' : 'w-56'}`}
        >
          <SidebarContent
            compact={collapsed}
            corner={
              collapsed ? null : (
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  aria-label="Collapse sidebar"
                  aria-expanded
                  className={cornerButton}
                >
                  <PanelLeftClose size={18} aria-hidden="true" />
                </button>
              )
            }
          />
          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              aria-expanded={false}
              className={`mx-auto mt-3 ${cornerButton}`}
            >
              <PanelLeftOpen size={18} aria-hidden="true" />
            </button>
          )}
        </aside>

        {menuOpen && (
          <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => setMenuOpen(false)}
              className="drawer-backdrop absolute inset-0 h-full w-full bg-ink/40"
            />
            <div className="drawer-panel relative flex h-full w-72 max-w-[85vw] flex-col bg-white px-3 py-4 shadow-2xl">
              <SidebarContent
                compact={false}
                corner={
                  <button
                    ref={closeButton}
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label="Close menu"
                    className={cornerButton}
                  >
                    <X size={20} aria-hidden="true" />
                  </button>
                }
              />
            </div>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar menuButton={menuButton} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />

          <main className="flex-1 overflow-y-auto bg-canvas p-3 sm:p-4 lg:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}

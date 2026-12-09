// The frame around every signed-in page: sidebar, slide-out menu, top bar and content area.
import { Outlet, useLocation } from 'react-router-dom';
import { DesktopSidebar } from './shell/DesktopSidebar';
import { MobileMenu } from './shell/MobileMenu';
import { TopBar } from './shell/TopBar';
import { useMobileMenu } from './shell/useMobileMenu';

/**
 * The frame every page sits in: sidebar, top bar, content area. From tablet width up the
 * sidebar is always there and can be collapsed to icons; on a phone it is a slide-out menu
 * opened from the top bar, with full labels.
 */
export function AppShell() {
  const { pathname } = useLocation();
  const { menuOpen, setMenuOpen, menuButton, closeButton } = useMobileMenu(pathname);

  return (
    <div className="h-dvh bg-canvas">
      <div className="flex h-full w-full overflow-hidden bg-white">
        <DesktopSidebar />

        {menuOpen && <MobileMenu closeButton={closeButton} onClose={() => setMenuOpen(false)} />}

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar pathname={pathname} menuOpen={menuOpen} menuButton={menuButton} onOpenMenu={() => setMenuOpen(true)} />

          <main className="flex-1 overflow-y-auto bg-canvas p-3 sm:p-4 lg:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}

// The header above every page: menu button (phones), page title, notifications, the signed-in user and sign out.
import { Bell, LogOut, Menu, UserRound } from 'lucide-react';
import type { RefObject } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { brand } from '../../config/brand';
import { navItems } from '../../config/navigation';
import { activeMembership, roleLabels } from '../../config/portals';
import { initials } from '../../lib/initials';
import { useAuth, useSession } from '../../session/SessionProvider';

function currentTitle(pathname: string): string {
  const match = navItems.find((item) =>
    item.path === '/' ? pathname === '/' : pathname.startsWith(item.path),
  );
  return match?.label ?? brand.portalName;
}

export function TopBar(props: {
  menuButton: RefObject<HTMLButtonElement | null>;
  menuOpen: boolean;
  onOpenMenu: () => void;
}) {
  const { pathname } = useLocation();
  const session = useSession();
  const { signOut } = useAuth();
  const membership = activeMembership(session);
  const notifications = navItems.find((item) => item.path === '/notifications');

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line px-3 sm:px-5 lg:px-7">
      <div className="flex min-w-0 items-center gap-2">
        <button
          ref={props.menuButton}
          type="button"
          onClick={props.onOpenMenu}
          aria-label="Open menu"
          aria-expanded={props.menuOpen}
          className="shrink-0 rounded-lg p-2 text-ink hover:bg-primary-soft md:hidden"
        >
          <Menu size={22} aria-hidden="true" />
        </button>
        <h1 className="truncate text-lg font-semibold text-ink">{currentTitle(pathname)}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {notifications && (
          <Link
            to={notifications.path}
            aria-label="Notifications"
            className="rounded-full p-2 text-ink hover:bg-primary-soft"
          >
            <Bell size={20} aria-hidden="true" />
          </Link>
        )}
        <span className="hidden h-6 w-px bg-line sm:block" aria-hidden="true" />
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white"
          >
            {initials(session.user.fullName) || <UserRound size={18} />}
          </span>
          <div className="hidden leading-tight sm:block">
            <p className="text-sm font-medium text-ink">{session.user.fullName}</p>
            <p className="text-xs text-muted">
              {membership
                ? `${roleLabels[membership.role]} · ${membership.academyName}`
                : 'System administrator'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-primary-soft"
          >
            <LogOut size={16} aria-hidden="true" />
            <span className="sr-only md:not-sr-only">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}

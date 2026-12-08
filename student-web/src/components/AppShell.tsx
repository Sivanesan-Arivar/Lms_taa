import { Bell, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { brand } from '../config/brand';
import { navItems, visibleNavigation } from '../config/navigation';
import { activeMembership, roleLabels } from '../config/portals';
import { useAuth, useSession } from '../session/SessionProvider';

function currentTitle(pathname: string): string {
  const match = navItems.find((item) =>
    item.path === '/' ? pathname === '/' : pathname.startsWith(item.path),
  );
  return match?.label ?? brand.portalName;
}

/** Up to two initials for the avatar, for example "Jane Cooper" gives "JC". Letters only. */
export function initials(fullName: string): string {
  const words = fullName
    .replace(/[^\p{L}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

interface SidebarProps {
  /** Icons only: the collapsed sidebar on a wide screen. */
  compact: boolean;
  /** Shown at the top right of the sidebar: collapse on a wide screen, close in the menu. */
  corner: ReactNode;
}

/** The logo, menu filter, menu and portal card: the same in the sidebar and the slide-out menu. */
function SidebarContent({ compact, corner }: SidebarProps) {
  const [filter, setFilter] = useState('');
  const session = useSession();
  const membership = activeMembership(session);

  const query = filter.trim().toLowerCase();
  const groups = visibleNavigation(session)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.label.toLowerCase().includes(query)),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <div className={`flex items-center gap-2 px-2 ${compact ? 'justify-center' : 'justify-between'}`}>
        <Link to="/" className="flex items-center gap-2.5" aria-label={`${brand.productName} home`}>
          {compact ? (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-[11px] font-bold text-white">
              {brand.shortName}
            </span>
          ) : (
            <img src={brand.logo} alt="" className="h-10 w-auto" />
          )}
        </Link>
        {corner}
      </div>

      {!compact && (
        <label className="relative mt-5 block">
          <span className="sr-only">Filter menu</span>
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter menu"
            className="w-full rounded-lg border border-line py-2 pl-9 pr-3 text-sm text-ink placeholder:text-muted"
          />
        </label>
      )}

      <nav aria-label="Main" className="mt-4 flex-1 space-y-4 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.title}>
            {!compact && (
              <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wide text-muted">{group.title}</p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    end={item.path === '/'}
                    title={compact ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        isActive ? 'bg-primary text-white' : 'text-ink hover:bg-primary-soft'
                      } ${compact ? 'justify-center' : 'justify-start'}`
                    }
                  >
                    <item.icon size={18} aria-hidden="true" className="shrink-0" />
                    {/* Labels stay available to screen readers when only the icons are visible. */}
                    <span className={compact ? 'sr-only' : undefined}>{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {groups.length === 0 && <p className="px-3 text-sm text-muted">No menu items match.</p>}
      </nav>

      {!compact && (
        <div className="mt-4 rounded-xl bg-primary px-4 py-3 text-white">
          <p className="text-sm font-semibold">{brand.portalName}</p>
          <p className="mt-1 text-xs">{membership?.academyName ?? 'Platform administration'}</p>
        </div>
      )}
    </>
  );
}

const cornerButton = 'rounded-md p-1.5 text-muted hover:bg-primary-soft hover:text-ink';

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
  const session = useSession();
  const { signOut } = useAuth();
  const membership = activeMembership(session);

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

  const notifications = navItems.find((item) => item.path === '/notifications');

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
          <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line px-3 sm:px-5 lg:px-7">
            <div className="flex min-w-0 items-center gap-2">
              <button
                ref={menuButton}
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open menu"
                aria-expanded={menuOpen}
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

          <main className="flex-1 overflow-y-auto bg-canvas p-3 sm:p-4 lg:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}

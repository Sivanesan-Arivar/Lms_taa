// Logo, menu filter, navigation and portal card, shared by the sidebar and the phone slide-out menu.
import { Search } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { brand } from '../../config/brand';
import { visibleNavigation } from '../../config/navigation';
import { activeMembership } from '../../config/portals';
import { useSession } from '../../session/SessionProvider';

export const cornerButton = 'rounded-md p-1.5 text-muted hover:bg-primary-soft hover:text-ink';

interface SidebarProps {
  /** Icons only: the collapsed sidebar on a wide screen. */
  compact: boolean;
  /** Shown at the top right of the sidebar: collapse on a wide screen, close in the menu. */
  corner: ReactNode;
}

/** The logo, menu filter, menu and portal card: the same in the sidebar and the slide-out menu. */
export function SidebarContent({ compact, corner }: SidebarProps) {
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

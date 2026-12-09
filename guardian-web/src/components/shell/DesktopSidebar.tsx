// The sidebar shown from tablet width up, which can be collapsed to icons.
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useState } from 'react';
import { cornerButton, SidebarContent } from './SidebarContent';

export function DesktopSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  return (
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
  );
}

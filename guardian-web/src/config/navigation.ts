import {
  Award,
  Bell,
  BookOpen,
  Calendar,
  FileCheck2,
  CalendarCheck,
  LayoutDashboard,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import type { SessionInfo } from '../contracts';
import { brand } from './brand';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const navigation: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { label: 'Overview', path: '/', icon: LayoutDashboard },
      { label: 'Connect', path: '/connect', icon: Bell },
    ],
  },
  {
    // Every entry here is about the linked child chosen at the top of the page.
    title: 'My child',
    items: [
      { label: 'Attendance', path: '/attendance', icon: CalendarCheck },
      { label: 'Results', path: '/results', icon: Award },
      { label: 'Coursework', path: '/coursework', icon: BookOpen },
      { label: 'Calendar', path: '/calendar', icon: Calendar },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Admission', path: '/admission', icon: FileCheck2 },
      { label: 'Profile & Settings', path: '/profile', icon: Settings },
    ],
  },
];

export const navItems: NavItem[] = navigation.flatMap((group) => group.items);

/** The heading shown in the top bar for the page at this address. */
export function currentTitle(pathname: string): string {
  const match = navItems.find((item) =>
    item.path === '/' ? pathname === '/' : pathname.startsWith(item.path),
  );
  return match?.label ?? brand.portalName;
}

/** Every role allowed into this portal sees the same menu. */
export function visibleNavigation(_session: SessionInfo): NavGroup[] {
  return navigation;
}

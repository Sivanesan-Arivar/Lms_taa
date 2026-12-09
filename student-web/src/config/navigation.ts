import {
  Award,
  Bell,
  BookOpen,
  Calendar,
  Clock,
  CalendarCheck,
  ClipboardList,
  FileCheck2,
  LayoutDashboard,
  Library,
  Settings,
  Target,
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
    title: 'Learning',
    items: [
      { label: 'Dashboard', path: '/', icon: LayoutDashboard },
      { label: 'Connect', path: '/connect', icon: Bell },
      { label: 'Courses', path: '/courses', icon: BookOpen },
      { label: 'Study Material', path: '/materials', icon: Library },
      { label: 'Assignments', path: '/assignments', icon: ClipboardList },
      { label: 'Exams & Quizzes', path: '/assessments', icon: FileCheck2 },
      { label: 'Results', path: '/results', icon: Award },
      { label: 'Practice', path: '/practice', icon: Target },
    ],
  },
  {
    title: 'Schedule',
    items: [
      { label: 'Attendance', path: '/attendance', icon: CalendarCheck },
      { label: 'Timetable', path: '/timetable', icon: Clock },
      { label: 'Calendar', path: '/calendar', icon: Calendar },
    ],
  },
  {
    title: 'Account',
    items: [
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

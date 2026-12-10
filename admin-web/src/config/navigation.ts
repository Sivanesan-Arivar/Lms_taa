import {
  Award,
  BookOpen,
  Building2,
  Calendar,
  CalendarCheck,
  ClipboardList,
  Clock,
  FileCheck2,
  FileQuestion,
  Globe,
  GraduationCap,
  LayoutDashboard,
  Library,
  MessageCircleQuestion,
  BellRing,
  School,
  ScrollText,
  Settings,
  TrendingUp,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { MembershipRole, SessionInfo } from '../contracts';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  /**
   * Who sees the entry: 'everyone', 'platform' (system administrators) or the listed academy
   * roles. Absent means any academy member in this portal. The API enforces access itself;
   * this only keeps the menu free of entries that would be refused.
   */
  audience?: 'everyone' | 'platform' | MembershipRole[];
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const navigation: NavGroup[] = [
  {
    title: 'Overview',
    // Academy members only: a system administrator's home is Academies.
    items: [{ label: 'Dashboard', path: '/', icon: LayoutDashboard }],
  },
  {
    title: 'Organisation',
    items: [
      { label: 'Academies', path: '/academies', icon: Building2, audience: 'platform' },
      { label: 'Website', path: '/website', icon: Globe, audience: 'platform' },
      { label: 'Users', path: '/users', icon: Users, audience: ['ACADEMY_ADMIN'] },
      { label: 'Admissions', path: '/admissions', icon: UserPlus, audience: ['ACADEMY_ADMIN'] },
      { label: 'Academic Setup', path: '/academics', icon: School },
      { label: 'Classes', path: '/classes', icon: GraduationCap },
    ],
  },
  {
    title: 'Teaching',
    items: [
      { label: 'Courses', path: '/courses', icon: BookOpen },
      { label: 'Study Material', path: '/materials', icon: Library },
      { label: 'Doubts', path: '/doubts', icon: MessageCircleQuestion },
      { label: 'Connect', path: '/connect', icon: BellRing },
      { label: 'Question Bank', path: '/question-bank', icon: FileQuestion },
      { label: 'Assessments', path: '/assessments', icon: FileCheck2 },
      { label: 'Marking', path: '/grading', icon: Award },
      { label: 'Assignments', path: '/assignments', icon: ClipboardList },
      { label: 'Attendance', path: '/attendance', icon: CalendarCheck },
      { label: 'Timetable', path: '/timetable', icon: Clock },
      { label: 'Calendar', path: '/calendar', icon: Calendar },
    ],
  },
  {
    title: 'Insight',
    items: [
      { label: 'Reports', path: '/reports', icon: TrendingUp },
      { label: 'Audit Log', path: '/audit-log', icon: ScrollText, audience: ['ACADEMY_ADMIN'] },
      { label: 'My Account', path: '/settings', icon: Settings, audience: 'everyone' },
    ],
  },
];

export const navItems: NavItem[] = navigation.flatMap((group) => group.items);

/** The menu for the signed-in user: entries their role or platform access can actually use. */
export function visibleNavigation(session: SessionInfo): NavGroup[] {
  const role = session.memberships.find((m) => m.id === session.activeMembershipId)?.role;
  const sees = (item: NavItem) => {
    if (item.audience === 'everyone') return true;
    if (item.audience === 'platform') return session.user.isSystemAdmin;
    return role !== undefined && (item.audience === undefined || item.audience.includes(role));
  };
  return navigation
    .map((group) => ({ ...group, items: group.items.filter(sees) }))
    .filter((group) => group.items.length > 0);
}

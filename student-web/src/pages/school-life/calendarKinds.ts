// One colour, icon and label per calendar item kind, shared by the month grid, the list and the legend.
import { CalendarDays, ClipboardList, FileCheck2, type LucideIcon } from 'lucide-react';
import type { CalendarItem } from '../../contracts';

type Kind = CalendarItem['kind'];

export const KIND_ORDER: Kind[] = ['EVENT', 'ASSESSMENT', 'ASSIGNMENT'];

export const kindStyle: Record<Kind, { label: string; legend: string; icon: LucideIcon; dot: string; chip: string; tile: string }> = {
  EVENT: {
    label: 'Event',
    legend: 'Event',
    icon: CalendarDays,
    dot: 'bg-primary',
    chip: 'bg-primary-soft text-primary-strong',
    tile: 'bg-primary-soft text-primary',
  },
  ASSESSMENT: {
    label: 'Assessment opens',
    legend: 'Test',
    icon: FileCheck2,
    dot: 'bg-accent',
    chip: 'bg-accent-soft text-accent',
    tile: 'bg-accent-soft text-accent',
  },
  ASSIGNMENT: {
    label: 'Assignment due',
    legend: 'Assignment',
    icon: ClipboardList,
    dot: 'bg-amber-500',
    chip: 'bg-amber-50 text-amber-800',
    tile: 'bg-amber-50 text-amber-700',
  },
};

export const timeText = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { timeStyle: 'short' });

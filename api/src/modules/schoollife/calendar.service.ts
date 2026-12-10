// The calendar: dated items for a period (events, homework due, assessments) and event shapes.
import type { Prisma } from '@prisma/client';
import { calendarQuerySchema, type CalendarEvent, type CalendarItem } from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { invalid } from '../shared/errors.js';
import { DAY_MS, iso, toDate } from '../shared/format.js';
import { classIdsOf } from './class-checks.js';

/**
 * Everything dated between two instants. With a student, only what concerns that student:
 * academy-wide events, events of the student's classes, and published work for those classes.
 */
export async function calendarFor(
  db: TenantClient,
  range: { from: Date; to: Date },
  studentMembershipId?: string,
  staffReach: { events: Prisma.CalendarEventWhereInput; work: object } = { events: {}, work: {} },
): Promise<CalendarItem[]> {
  const within = { gte: range.from, lt: range.to };
  const classIds = studentMembershipId ? await classIdsOf(db, studentMembershipId) : null;
  const forClasses = classIds ? { classes: { some: { classGroupId: { in: classIds } } } } : {};
  const publishedOnly = classIds ? { status: 'PUBLISHED' as const } : {};

  const [events, assignments, assessments] = await Promise.all([
    db.calendarEvent.findMany({
      where: {
        startsAt: within,
        ...(classIds ? { OR: [{ classGroupId: null }, { classGroupId: { in: classIds } }] } : staffReach.events),
      },
      include: { classGroup: true },
    }),
    db.assignment.findMany({ where: { dueAt: within, ...publishedOnly, ...forClasses, ...(classIds ? {} : staffReach.work) } }),
    db.assessment.findMany({ where: { opensAt: within, ...publishedOnly, ...forClasses, ...(classIds ? {} : staffReach.work) } }),
  ]);

  const items: CalendarItem[] = [
    ...events.map((event) => ({
      id: event.id,
      kind: 'EVENT' as const,
      title: event.title,
      startsAt: event.startsAt.toISOString(),
      endsAt: iso(event.endsAt),
      detail: [event.classGroup?.name ?? 'Whole academy', event.description].filter(Boolean).join(' · '),
    })),
    ...assignments.map((assignment) => ({
      id: assignment.id,
      kind: 'ASSIGNMENT' as const,
      title: assignment.title,
      startsAt: assignment.dueAt.toISOString(),
      endsAt: null,
      detail: '',
    })),
    ...assessments.map((assessment) => ({
      id: assessment.id,
      kind: 'ASSESSMENT' as const,
      title: assessment.title,
      startsAt: (assessment.opensAt ?? assessment.createdAt).toISOString(),
      endsAt: iso(assessment.closesAt),
      detail: `${assessment.durationMinutes} minutes`,
    })),
  ];
  return items.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** The requested window, or by default from a week ago to two months ahead. At most a year. */
export function calendarRange(query: unknown): { from: Date; to: Date } {
  const { from, to } = calendarQuerySchema.parse(query);
  const start = from ? toDate(from) : new Date(Date.now() - 7 * DAY_MS);
  const end = to ? new Date(toDate(to).getTime() + DAY_MS) : new Date(start.getTime() + 67 * DAY_MS);
  if (end <= start) throw invalid('The end of the period must be after its start');
  if (end.getTime() - start.getTime() > 366 * DAY_MS) throw invalid('Ask for at most one year at a time');
  return { from: start, to: end };
}

export const toEvent = (row: Prisma.CalendarEventGetPayload<{ include: { classGroup: true } }>): CalendarEvent => ({
  id: row.id,
  title: row.title,
  description: row.description,
  startsAt: row.startsAt.toISOString(),
  endsAt: iso(row.endsAt),
  class: row.classGroup ? { id: row.classGroup.id, name: row.classGroup.name } : null,
});

export function eventPeriod(startsAt: string, endsAt: string | null | undefined) {
  const start = new Date(startsAt);
  const end = endsAt ? new Date(endsAt) : null;
  if (end && end < start) throw invalid('The end cannot be before the start');
  return { startsAt: start, endsAt: end };
}

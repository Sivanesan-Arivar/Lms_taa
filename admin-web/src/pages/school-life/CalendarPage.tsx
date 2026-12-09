// Calendar page: manage events beside the "Coming up" agenda.
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../api/client';
import { useClasses } from '../../api/queries';
import { ResourceSection } from '../../components/ResourceSection';
import { card } from '../../components/styles';
import { calendarResponseSchema, eventSchema } from '../../contracts';
import { formatWhen, fromLocalInput, localToday, toLocalInput } from '../../lib/dates';
import { errorText } from '../../lib/errors';
import { Agenda } from './Agenda';

export function CalendarPage() {
  const classes = useClasses();
  const calendar = useQuery({
    queryKey: ['calendar'],
    queryFn: ({ signal }) => apiGet(`/calendar?from=${localToday()}`, calendarResponseSchema, { signal }),
    retry: false,
  });
  const classOptions = [
    { value: '', label: 'Whole academy' },
    ...(classes.data?.rows ?? []).map((group) => ({ value: group.id, label: group.name })),
  ];
  const items = calendar.data?.data ?? [];

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <ResourceSection
        title="Events"
        description="Dates everyone should know about: holidays, meetings, trips. Choose a class to limit an event to it."
        path="/events"
        schema={eventSchema}
        queryKey={['events']}
        alsoRefresh={[['calendar']]}
        addLabel="Add event"
        emptyMessage="No events yet."
        fields={[
          { name: 'title', label: 'Title' },
          { name: 'description', label: 'Details', optional: true },
          { name: 'startsAt', label: 'Starts', type: 'datetime-local' },
          { name: 'endsAt', label: 'Ends', type: 'datetime-local', optional: true },
          { name: 'classId', label: 'For', type: 'select', options: classOptions, optional: true },
        ]}
        toForm={(event) => ({
          title: event.title,
          description: event.description,
          startsAt: toLocalInput(event.startsAt),
          endsAt: toLocalInput(event.endsAt),
          classId: event.class?.id ?? '',
        })}
        toBody={(values) => ({
          title: values.title,
          description: values.description ?? '',
          startsAt: fromLocalInput(values.startsAt),
          endsAt: fromLocalInput(values.endsAt),
          classId: values.classId || null,
        })}
        columns={[
          { header: 'Event', cell: (event) => <span className="font-medium text-ink">{event.title}</span> },
          { header: 'Starts', cell: (event) => formatWhen(event.startsAt) },
          { header: 'Ends', cell: (event) => formatWhen(event.endsAt) },
          { header: 'For', cell: (event) => event.class?.name ?? 'Whole academy' },
        ]}
      />

      <section className={`${card} p-5`} aria-labelledby="agenda-title">
        <h2 id="agenda-title" className="text-base font-semibold text-ink">
          Coming up
        </h2>
        <p className="mt-1 text-sm text-muted">Events, assignment due dates and assessments in the next two months.</p>
        <div className="mt-4">
          {calendar.isPending && <p className="text-sm text-muted">Loading…</p>}
          {calendar.isError && (
            <p role="alert" className="text-sm text-danger">
              {errorText(calendar.error)}
            </p>
          )}
          {calendar.data && items.length === 0 && <p className="text-sm text-muted">Nothing is scheduled.</p>}
          <Agenda items={items} />
        </div>
      </section>
    </div>
  );
}

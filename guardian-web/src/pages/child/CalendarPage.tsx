// What is coming up for the child in the next 30 days.
import { ChildPage } from '../../components/ChildContext';
import { card } from '../../lib/styles';
import { Agenda } from './Agenda';

export function CalendarPage() {
  return (
    <ChildPage>
      {(overview) => (
        <section className={`${card} p-5`} aria-labelledby="calendar-title">
          <h2 id="calendar-title" className="text-base font-semibold text-ink">
            Coming up
          </h2>
          <p className="mt-1 text-sm text-muted">Events, assignment due dates and assessments in the next 30 days.</p>
          <div className="mt-4">
            <Agenda items={overview.upcoming} />
          </div>
        </section>
      )}
    </ChildPage>
  );
}

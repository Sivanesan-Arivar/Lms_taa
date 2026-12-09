// What is coming up for the child in the next 30 days, as a month grid or a list.
import { ChildPage } from '../../components/ChildContext';
import { card } from '../../lib/styles';
import { CalendarBoard } from './CalendarBoard';

export function CalendarPage() {
  return (
    <ChildPage>
      {(overview) => (
        <section className={`${card} p-4 sm:p-5`} aria-labelledby="calendar-title">
          <h2 id="calendar-title" className="text-base font-semibold text-ink">
            Coming up
          </h2>
          <p className="mt-1 text-sm text-muted">Events, assignment due dates and tests. Pick a day to see what is on.</p>
          <div className="mt-4">
            <CalendarBoard items={overview.upcoming} rangeNote="Shows the next 30 days." />
          </div>
        </section>
      )}
    </ChildPage>
  );
}

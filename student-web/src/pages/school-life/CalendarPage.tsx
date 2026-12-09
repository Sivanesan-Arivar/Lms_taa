// The student's calendar page: a month grid or a list of what is on.
import { Failed, Loading } from '../../components/Status';
import { card } from '../../lib/styles';
import { CalendarBoard } from './CalendarBoard';
import { useMyCalendar } from './queries';

export function CalendarPage() {
  const { data, isPending, isError } = useMyCalendar();
  if (isPending) return <Loading />;
  if (isError) return <Failed>Your calendar could not be loaded. Try again shortly.</Failed>;
  return (
    <section className={`${card} p-4 sm:p-5`} aria-labelledby="calendar-title">
      <h2 id="calendar-title" className="text-base font-semibold text-ink">
        Your calendar
      </h2>
      <p className="mt-1 text-sm text-muted">Events, assignment due dates and tests. Pick a day to see what is on.</p>
      <div className="mt-4">
        <CalendarBoard items={data.data} rangeNote="Shows from last week to two months ahead." />
      </div>
    </section>
  );
}

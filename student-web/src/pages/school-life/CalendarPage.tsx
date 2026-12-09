// The student's calendar page.
import { Failed, Loading } from '../../components/Status';
import { card } from '../../lib/styles';
import { Agenda } from './Agenda';
import { useMyCalendar } from './queries';

export function CalendarPage() {
  const { data, isPending, isError } = useMyCalendar();
  if (isPending) return <Loading />;
  if (isError) return <Failed>Your calendar could not be loaded. Try again shortly.</Failed>;
  return (
    <section className={`${card} p-5`} aria-labelledby="calendar-title">
      <h2 id="calendar-title" className="text-base font-semibold text-ink">
        Your calendar
      </h2>
      <p className="mt-1 text-sm text-muted">
        Events, assignment due dates and assessments, from last week to two months ahead.
      </p>
      <div className="mt-4">
        {data.data.length === 0 ? <p className="text-sm text-muted">Nothing is scheduled.</p> : <Agenda items={data.data} />}
      </div>
    </section>
  );
}

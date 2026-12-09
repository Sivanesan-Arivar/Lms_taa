// The child's attendance: totals and the day-by-day list.
import { ChildPage } from '../../components/ChildContext';
import { Empty } from '../../components/Empty';
import { Pill } from '../../components/Pill';
import { attendanceLabels, type AttendanceOverview } from '../../contracts';
import { card } from '../../lib/styles';
import { attendanceRate, attendanceTone } from './status';

function AttendanceView({ overview }: { overview: AttendanceOverview }) {
  const { summary, records } = overview;
  const rate = attendanceRate(summary);
  const counts: [string, number][] = [
    ['Present', summary.present],
    ['Late', summary.late],
    ['Absent', summary.absent],
    ['Excused', summary.excused],
  ];
  return (
    <>
      <dl className="grid gap-4 sm:grid-cols-5">
        <div className="rounded-2xl bg-primary p-4 text-white">
          <dt className="text-xs">Attendance</dt>
          <dd className="mt-1 text-2xl font-semibold">{rate === null ? '—' : `${rate}%`}</dd>
        </div>
        {counts.map(([label, value]) => (
          <div key={label} className={`${card} p-4`}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <section className={card} aria-labelledby="attendance-days">
        <h2 id="attendance-days" className="px-5 pt-5 text-base font-semibold text-ink">
          Day by day
        </h2>
        {records.length === 0 ? (
          <Empty>No attendance has been recorded yet.</Empty>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {records.map((record) => (
              <li key={`${record.date}-${record.className}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span>
                  <span className="block text-sm font-medium text-ink">
                    {new Date(`${record.date}T00:00:00`).toLocaleDateString(undefined, {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </span>
                  <span className="block text-xs text-muted">
                    {record.className}
                    {record.note && ` · ${record.note}`}
                  </span>
                </span>
                <Pill tone={attendanceTone[record.status]}>{attendanceLabels[record.status]}</Pill>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export function AttendancePage() {
  return <ChildPage>{(overview) => <AttendanceView overview={overview.attendance} />}</ChildPage>;
}

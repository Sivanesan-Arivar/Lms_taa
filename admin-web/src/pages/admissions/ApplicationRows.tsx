// Application list shown as a table on wide screens and as cards on narrow ones.
import { Link } from 'react-router-dom';
import type { AdmissionSummary } from '../../contracts';
import { formatDay, telHref } from './format';
import { Stage } from './Stage';

interface RowsProps {
  rows: AdmissionSummary[];
  /** Loading, or loaded with nothing to show (and no error): show the empty line. */
  showEmpty: boolean;
  loading: boolean;
  filtered: boolean;
  /** Today as YYYY-MM-DD; follow-ups on or before it are overdue. */
  due: string;
}

export function ApplicationTable({ rows, showEmpty, loading, filtered, due }: RowsProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Applications</caption>
        <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
          <tr>
            <th scope="col" className="px-5 py-3 font-medium">Student</th>
            <th scope="col" className="px-5 py-3 font-medium">Course</th>
            <th scope="col" className="px-5 py-3 font-medium">Parent</th>
            <th scope="col" className="px-5 py-3 font-medium">Applied</th>
            <th scope="col" className="px-5 py-3 font-medium">Follow up</th>
            <th scope="col" className="px-5 py-3 font-medium">Stage</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {showEmpty && (
            <tr>
              <td colSpan={6} className="px-5 py-10 text-center text-muted">
                {loading ? 'Loading…' : filtered ? 'No application matches.' : 'No applications yet. They arrive from the website’s admission form.'}
              </td>
            </tr>
          )}
          {rows.map((row) => {
            const overdue = row.nextFollowUpOn !== null && row.nextFollowUpOn <= due;
            return (
              <tr key={row.id}>
                <td className="px-5 py-3">
                  <Link to={`/admissions/${row.id}`} className="font-medium text-primary-strong hover:underline">
                    {row.studentName}
                  </Link>
                  <span className="block text-xs text-muted">{row.grade}</span>
                </td>
                <td className="px-5 py-3 text-ink">{row.programme}</td>
                <td className="px-5 py-3">
                  <span className="block text-ink">{row.parentName}</span>
                  <a href={telHref(row.phone)} className="text-xs text-primary-strong hover:underline">
                    {row.phone}
                  </a>
                </td>
                <td className="whitespace-nowrap px-5 py-3 text-ink">{formatDay(row.createdAt)}</td>
                <td className={`whitespace-nowrap px-5 py-3 ${overdue ? 'font-medium text-danger' : 'text-ink'}`}>
                  {formatDay(row.nextFollowUpOn)}
                  {overdue && <span className="sr-only"> (due)</span>}
                </td>
                <td className="px-5 py-3">
                  <Stage status={row.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ApplicationCards({ rows, showEmpty, loading, filtered, due }: RowsProps) {
  return (
    <ul className="divide-y divide-line" aria-label="Applications">
      {showEmpty && (
        <li className="px-5 py-8 text-center text-sm text-muted">
          {loading ? 'Loading…' : filtered ? 'No application matches.' : 'No applications yet.'}
        </li>
      )}
      {rows.map((row) => {
        const overdue = row.nextFollowUpOn !== null && row.nextFollowUpOn <= due;
        return (
          <li key={row.id} className="px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <Link to={`/admissions/${row.id}`} className="min-w-0 font-medium text-primary-strong hover:underline">
                {row.studentName}
              </Link>
              <Stage status={row.status} />
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {row.programme} · {row.grade} · applied {formatDay(row.createdAt)}
            </p>
            <p className="mt-2 text-sm text-ink">
              {row.parentName} ·{' '}
              <a href={telHref(row.phone)} className="text-primary-strong hover:underline">
                {row.phone}
              </a>
            </p>
            {row.nextFollowUpOn && (
              <p className={`mt-1 text-xs ${overdue ? 'font-medium text-danger' : 'text-muted'}`}>
                Follow up {formatDay(row.nextFollowUpOn)}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

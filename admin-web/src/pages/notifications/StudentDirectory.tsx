// Students with their classes and guardians: search, filter, flag those without a guardian,
// and pick students to notify.
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Search, Send } from 'lucide-react';
import { useState } from 'react';
import { useClasses } from '../../api/queries';
import { listAll } from '../../api/resources';
import { Pill } from '../../components/Pill';
import { card, inlineInputClass, primaryIconButton } from '../../components/styles';
import { directoryStudentSchema, type DirectoryStudent } from '../../contracts';
import { errorText } from '../../lib/errors';

export interface DirectoryFilters {
  search: string;
  classId: string;
  withoutGuardian: boolean;
}

/** The directory request for the chosen filters. */
export function directoryPath({ search, classId, withoutGuardian }: DirectoryFilters): string {
  const query = new URLSearchParams();
  if (search.trim()) query.set('search', search.trim());
  if (classId) query.set('classId', classId);
  if (withoutGuardian) query.set('withoutGuardian', 'true');
  const text = query.toString();
  return text ? `/students/directory?${text}` : '/students/directory';
}

export function StudentDirectory({ onNotify }: { onNotify: (students: DirectoryStudent[]) => void }) {
  const classes = useClasses().data?.rows ?? [];
  const [filters, setFilters] = useState<DirectoryFilters>({ search: '', classId: '', withoutGuardian: false });
  const [picked, setPicked] = useState<Map<string, DirectoryStudent>>(new Map());
  const list = useQuery({
    queryKey: ['directory', filters],
    queryFn: ({ signal }) => listAll(directoryPath(filters), directoryStudentSchema, signal),
    retry: false,
  });
  const rows = list.data?.rows ?? [];
  const missing = rows.filter((row) => row.guardians.length === 0).length;
  const allPicked = rows.length > 0 && rows.every((row) => picked.has(row.membershipId));

  const toggle = (row: DirectoryStudent) =>
    setPicked((current) => {
      const next = new Map(current);
      if (next.has(row.membershipId)) next.delete(row.membershipId);
      else next.set(row.membershipId, row);
      return next;
    });
  const toggleAll = () =>
    setPicked((current) => {
      const next = new Map(current);
      for (const row of rows) {
        if (allPicked) next.delete(row.membershipId);
        else next.set(row.membershipId, row);
      }
      return next;
    });

  return (
    <section className={`${card} p-5`} aria-label="Students and guardians">
      <div className="flex flex-wrap items-end gap-3">
        <label className="relative min-w-60 flex-1 text-sm font-medium text-ink">
          <span className="sr-only">Search students or guardians</span>
          <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={filters.search}
            onChange={(event) => setFilters({ ...filters, search: event.target.value })}
            placeholder="Search a student, email or guardian…"
            className={`${inlineInputClass} w-full pl-9`}
          />
        </label>
        <select
          aria-label="Class"
          value={filters.classId}
          onChange={(event) => setFilters({ ...filters, classId: event.target.value })}
          className={inlineInputClass}
        >
          <option value="">All classes</option>
          {classes.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={filters.withoutGuardian} onChange={(event) => setFilters({ ...filters, withoutGuardian: event.target.checked })} />
          No guardian linked
        </label>
        <button type="button" disabled={picked.size === 0} onClick={() => onNotify([...picked.values()])} className={primaryIconButton}>
          <Send size={16} aria-hidden="true" /> Notify {picked.size > 0 ? `${picked.size} selected` : 'selected'}
        </button>
      </div>

      {missing > 0 && !filters.withoutGuardian && (
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertTriangle size={16} aria-hidden="true" />
          {missing} {missing === 1 ? 'student has' : 'students have'} no guardian linked. An academy administrator can link one under Users → Guardian links.
        </p>
      )}
      {list.isError && (
        <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(list.error)}
        </p>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="w-10 py-2">
                <input type="checkbox" aria-label="Select every student shown" checked={allPicked} onChange={toggleAll} />
              </th>
              <th className="py-2">Student</th>
              <th className="py-2">Classes</th>
              <th className="py-2">Guardians</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.isPending && (
              <tr>
                <td colSpan={4} className="py-6 text-center text-muted">
                  Loading…
                </td>
              </tr>
            )}
            {list.isSuccess && rows.length === 0 && (
              <tr>
                <td colSpan={4} className="py-6 text-center text-muted">
                  No students match.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.membershipId} className={picked.has(row.membershipId) ? 'bg-primary-soft/40' : ''}>
                <td className="py-3">
                  <input type="checkbox" aria-label={`Select ${row.fullName}`} checked={picked.has(row.membershipId)} onChange={() => toggle(row)} />
                </td>
                <td className="py-3">
                  <p className="font-medium text-ink">{row.fullName}</p>
                  <p className="text-xs text-muted">{row.email}</p>
                </td>
                <td className="py-3">{row.classes.length > 0 ? row.classes.map((group) => group.name).join(', ') : <span className="text-muted">No class</span>}</td>
                <td className="py-3">
                  {row.guardians.length === 0 ? (
                    <Pill tone="warn">No guardian linked</Pill>
                  ) : (
                    <ul className="space-y-1">
                      {row.guardians.map((guardian) => (
                        <li key={guardian.membershipId}>
                          <span className="font-medium text-ink">{guardian.fullName}</span>{' '}
                          <span className="text-xs text-muted">
                            ({guardian.relationship}) · {guardian.email}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.data && list.data.total > rows.length && (
        <p className="mt-3 text-xs text-muted">
          Showing the first {rows.length} of {list.data.total}. Search or pick a class to narrow the list.
        </p>
      )}
    </section>
  );
}

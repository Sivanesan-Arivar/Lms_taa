import { useQuery } from '@tanstack/react-query';
import { GraduationCap } from 'lucide-react';
import { apiGet } from '../api/client';
import { myClassListResponseSchema } from '../contracts';

/** The classes the signed-in student belongs to. The API decides which ones; no id is sent. */
export function MyClassesCard() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-classes'],
    queryFn: ({ signal }) => apiGet('/student/classes', myClassListResponseSchema, { signal }),
    retry: false,
  });
  const classes = data?.data ?? [];

  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="my-classes">
      <h2 id="my-classes" className="text-base font-semibold text-ink">
        My classes
      </h2>
      {isPending && <p className="mt-3 text-sm text-muted">Loading…</p>}
      {isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          Your classes could not be loaded. Try again shortly.
        </p>
      )}
      {!isPending && !isError && classes.length === 0 && (
        <p className="mt-3 text-sm text-muted">You have not been added to a class yet.</p>
      )}
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {classes.map((group) => (
          <li key={group.id} className="flex items-center gap-3 rounded-xl bg-canvas p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <GraduationCap size={20} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-medium text-ink">{group.name}</span>
              <span className="block text-xs text-muted">{group.academicYearName}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

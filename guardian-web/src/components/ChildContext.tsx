import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { apiGet } from '../api/client';
import { childListResponseSchema, studentOverviewResponseSchema, type Child } from '../contracts';

interface ChildValue {
  children: Child[];
  /** The child every page is about; null while loading or when no student is linked. */
  selected: Child | null;
  select: (membershipId: string) => void;
  isPending: boolean;
  isError: boolean;
}

const ChildContext = createContext<ChildValue | null>(null);

/**
 * Keeps which linked child the guardian is looking at while they move between pages.
 * The list comes from the API (it decides who is linked); the choice is held in memory.
 */
export function ChildLayout() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-children'],
    queryFn: ({ signal }) => apiGet('/guardian/children', childListResponseSchema, { signal }),
    retry: false,
  });
  const [chosen, setChosen] = useState<string | null>(null);

  const value = useMemo<ChildValue>(() => {
    const children = data?.data ?? [];
    const selected = children.find((child) => child.membershipId === chosen) ?? children[0] ?? null;
    return { children, selected, select: setChosen, isPending, isError };
  }, [data, chosen, isPending, isError]);

  return (
    <ChildContext.Provider value={value}>
      <Outlet />
    </ChildContext.Provider>
  );
}

export function useChildren(): ChildValue {
  const value = useContext(ChildContext);
  if (!value) throw new Error('useChildren must be used inside <ChildLayout>');
  return value;
}

/** Everything the academy shares about the selected child. The API refuses unlinked students. */
export function useChildOverview() {
  const { selected } = useChildren();
  const id = selected?.membershipId ?? '';
  return useQuery({
    queryKey: ['child-overview', id],
    queryFn: ({ signal }) => apiGet(`/guardian/children/${id}/overview`, studentOverviewResponseSchema, { signal }),
    enabled: id !== '',
    retry: false,
  });
}

/** The name of the child a page is about, with a chooser when more than one is linked. */
export function ChildPicker() {
  const { children, selected, select } = useChildren();
  if (!selected) return null;
  if (children.length === 1) {
    return (
      <p className="text-sm text-muted">
        Showing <span className="font-medium text-ink">{selected.fullName}</span>
        {selected.classes.length > 0 && ` · ${selected.classes.join(', ')}`}
      </p>
    );
  }
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm text-muted">
      Showing
      <select
        value={selected.membershipId}
        onChange={(event) => select(event.target.value)}
        className="rounded-lg border border-line bg-white px-3 py-2 text-sm font-medium text-ink"
      >
        {children.map((child) => (
          <option key={child.membershipId} value={child.membershipId}>
            {child.fullName}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Page frame: the chooser, then loading, error and "no child linked" states, then the page. */
export function ChildPage({ children: render }: { children: (overview: NonNullable<ReturnType<typeof useChildOverview>['data']>['data']) => ReactNode }) {
  const family = useChildren();
  const overview = useChildOverview();

  if (family.isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (family.isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        Your linked students could not be loaded. Try again shortly.
      </p>
    );
  }
  if (!family.selected) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
        <h2 className="text-lg font-semibold text-ink">No student is linked to your account yet</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted">
          Your child appears here once the academy admits them or links you to them. Their attendance, results and
          coursework will then show here.
        </p>
        <Link
          to="/admission"
          className="mt-5 inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong"
        >
          See my admission application
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <ChildPicker />
      {overview.isPending && <p className="text-sm text-muted">Loading…</p>}
      {overview.isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          This information could not be loaded. Try again shortly.
        </p>
      )}
      {overview.data && render(overview.data.data)}
    </div>
  );
}

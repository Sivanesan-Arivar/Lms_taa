import type { ReactNode } from 'react';
import { ApiError } from '../api/client';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  caption: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  isPending: boolean;
  error: unknown;
  emptyMessage: string;
  page: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.status === 403 ? 'Your role does not have access to this page.' : error.message;
  }
  return 'Something went wrong while loading this page.';
}

/** A paginated table with loading, empty and error states. */
export function DataTable<T>(props: DataTableProps<T>) {
  const { caption, columns, rows, rowKey, isPending, error, emptyMessage, page, total, pageSize } = props;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));

  if (error) {
    return (
      <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
        {errorMessage(error)}
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
            <tr>
              {columns.map((column) => (
                <th key={column.header} scope="col" className="px-4 py-3 font-medium">
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {isPending && (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-muted">
                  Loading…
                </td>
              </tr>
            )}
            {!isPending && rows?.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-muted">
                  {emptyMessage}
                </td>
              </tr>
            )}
            {rows?.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((column) => (
                  <td key={column.header} className="px-4 py-3 text-ink">
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-line px-4 py-3 text-sm text-muted">
        <span>
          {total} {total === 1 ? 'entry' : 'entries'} · page {page} of {lastPage}
        </span>
        <span className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => props.onPageChange(page - 1)}
            className="rounded-lg border border-line px-3 py-1.5 font-medium text-ink hover:bg-primary-soft disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= lastPage}
            onClick={() => props.onPageChange(page + 1)}
            className="rounded-lg border border-line px-3 py-1.5 font-medium text-ink hover:bg-primary-soft disabled:opacity-50"
          >
            Next
          </button>
        </span>
      </div>
    </div>
  );
}

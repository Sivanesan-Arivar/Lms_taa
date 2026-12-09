// The records of a ResourceSection: a table on wide screens, one card per record on phones.
import type { ReactNode } from 'react';
import type { Column } from './types';

interface RowsProps<T extends { id: string }> {
  title: string;
  columns: Column<T>[];
  rows: T[];
  /** "Loading…" or the empty message, shown in place of the rows; null when there is nothing to say. */
  placeholder: string | null;
  /** The buttons of one record, or null when the section has none. */
  actions: ((row: T) => ReactNode) | null;
}

export function ResourceTable<T extends { id: string }>({ title, columns, rows, placeholder, actions }: RowsProps<T>) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{title}</caption>
        <thead className="border-y border-line bg-canvas text-xs uppercase tracking-wide text-muted">
          <tr>
            {columns.map((column) => (
              <th key={column.header} scope="col" className="px-5 py-3 font-medium">
                {column.header}
              </th>
            ))}
            {actions && (
              <th scope="col" className="px-5 py-3 text-right font-medium">
                Actions
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {placeholder !== null && (
            <tr>
              <td colSpan={columns.length + (actions ? 1 : 0)} className="px-5 py-8 text-center text-muted">
                {placeholder}
              </td>
            </tr>
          )}
          {rows.map((row) => (
            <tr key={row.id}>
              {columns.map((column) => (
                <td key={column.header} className="px-5 py-3 text-ink">
                  {column.cell(row)}
                </td>
              ))}
              {actions && (
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-2">{actions(row)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Phones: one card per record, the first column as its title and the rest labelled. */
export function ResourceCards<T extends { id: string }>({ title, columns, rows, placeholder, actions }: RowsProps<T>) {
  return (
    <ul className="mt-4 divide-y divide-line border-t border-line" aria-label={title}>
      {placeholder !== null && <li className="px-5 py-8 text-center text-sm text-muted">{placeholder}</li>}
      {rows.map((row) => {
        const [first, ...rest] = columns;
        return (
          <li key={row.id} className="px-5 py-4">
            {first && <div className="text-sm font-medium text-ink">{first.cell(row)}</div>}
            {rest.length > 0 && (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                {rest.map((column) => (
                  <div key={column.header} className="contents">
                    <dt className="text-xs text-muted">{column.header}</dt>
                    <dd className="min-w-0 text-ink [overflow-wrap:anywhere]">{column.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {actions && <div className="mt-3 flex flex-wrap gap-2">{actions(row)}</div>}
          </li>
        );
      })}
    </ul>
  );
}

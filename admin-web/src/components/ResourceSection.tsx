import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import type { z } from 'zod';
import { ApiError } from '../api/client';
import { createResource, deleteResource, listAll, updateResource } from '../api/resources';
import { Modal, ModalActions } from './Modal';
import { showToast } from './Toaster';
import { useMediaQuery, WIDE } from './useMediaQuery';

export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'password' | 'date' | 'datetime-local' | 'time' | 'url' | 'number' | 'select';
  options?: { value: string; label: string }[];
  optional?: boolean;
  hint?: string;
}

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
}

interface ResourceSectionProps<S extends z.ZodType<{ id: string }>> {
  title: string;
  description?: string;
  /** Collection path under /api/v1, for example "/subjects". */
  path: string;
  /** Path used for the list request when it differs from `path` (for example a filter). */
  listPath?: string;
  schema: S;
  queryKey: readonly unknown[];
  /** Other cached lists to refresh after a change. */
  alsoRefresh?: readonly (readonly unknown[])[];
  columns: Column<z.infer<S>>[];
  fields: Field[];
  /** Values shown in the form when editing a row. Omit to disable editing. */
  toForm?: (row: z.infer<S>) => Record<string, string>;
  /** Shapes the form values into the request body. Defaults to the values themselves. */
  toBody?: (values: Record<string, string>) => unknown;
  canCreate?: boolean;
  canDelete?: boolean;
  /** List only: no add, edit or delete. The API enforces this regardless. */
  readOnly?: boolean;
  rowActions?: (row: z.infer<S>) => ReactNode;
  emptyMessage: string;
  addLabel: string;
  /** Label of the form's save button when adding. Defaults to "Save". */
  createLabel?: string;
  /** Called with the new record's id, for example to open it straight away. */
  onCreated?: (id: string) => void;
  /** Extra buttons beside Add, for example Import or Export. */
  headerActions?: ReactNode;
}

const inputClass = 'mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink';
export const smallButton =
  'inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft disabled:opacity-50';

const message = (error: unknown) =>
  error instanceof ApiError
    ? error.status === 403
      ? 'Your role does not have access to this.'
      : error.message
    : 'Something went wrong. Try again.';

/** One list of records with add, edit and delete, all through the API. */
export function ResourceSection<S extends z.ZodType<{ id: string }>>(props: ResourceSectionProps<S>) {
  type Row = z.infer<S>;
  const { path, queryKey, fields, readOnly = false } = props;
  const canCreate = !readOnly && (props.canCreate ?? true);
  const canDelete = !readOnly && (props.canDelete ?? true);
  const canEdit = !readOnly && Boolean(props.toForm);
  const formId = useId();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const list = useQuery({
    queryKey,
    queryFn: ({ signal }) => listAll(props.listPath ?? path, props.schema, signal),
    retry: false,
  });

  const refresh = async () => {
    await Promise.all([queryKey, ...(props.alsoRefresh ?? [])].map((key) => queryClient.invalidateQueries({ queryKey: key })));
  };

  const save = useMutation({
    mutationFn: () => {
      const cleaned = Object.fromEntries(
        Object.entries(values).filter(([name, value]) => value !== '' || !fields.find((f) => f.name === name)?.optional),
      );
      const body = props.toBody ? props.toBody(cleaned) : cleaned;
      return editing !== 'new' && editing
        ? updateResource(path, editing.id, body).then(() => null)
        : createResource(path, body);
    },
    onSuccess: async (createdId) => {
      showToast(editing === 'new' ? 'Added' : 'Changes saved');
      setEditing(null);
      await refresh();
      if (createdId) props.onCreated?.(createdId);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteResource(path, id),
    onSuccess: async () => {
      showToast('Deleted');
      setConfirming(null);
      setActionError(null);
      await refresh();
    },
    onError: (error) => {
      setConfirming(null);
      setActionError(message(error));
    },
  });

  function open(row: Row | 'new') {
    save.reset();
    setEditing(row);
    setValues(
      row === 'new' || !props.toForm
        ? Object.fromEntries(fields.map((field) => [field.name, field.type === 'select' ? (field.options?.[0]?.value ?? '') : '']))
        : props.toForm(row),
    );
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  // "Add subject" becomes "Edit subject" when an existing record is open.
  const formTitle = editing === 'new' ? props.addLabel : props.addLabel.replace(/^Add(?= |$)/, 'Edit');
  const closeForm = () => setEditing(null);

  const wide = useMediaQuery(WIDE, true);

  /** The buttons of one record: the page's own, then Edit and Delete (delete asks once more). */
  const actions = (row: Row) => (
    <>
      {props.rowActions?.(row)}
      {canEdit && (
        <button type="button" onClick={() => open(row)} className={smallButton}>
          <Pencil size={14} aria-hidden="true" /> Edit
        </button>
      )}
      {canDelete &&
        (confirming === row.id ? (
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => remove.mutate(row.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-60"
          >
            Confirm delete
          </button>
        ) : (
          <button type="button" onClick={() => setConfirming(row.id)} className={smallButton}>
            <Trash2 size={14} aria-hidden="true" /> Delete
          </button>
        ))}
    </>
  );

  const rows = list.data?.rows ?? [];
  const hasActions = Boolean(canEdit || canDelete || props.rowActions);

  return (
    <section className="rounded-2xl border border-line bg-white" aria-labelledby={`${formId}-title`}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h2 id={`${formId}-title`} className="text-base font-semibold text-ink">
            {props.title}
          </h2>
          {props.description && <p className="mt-1 text-sm text-muted">{props.description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {props.headerActions}
        {canCreate && (
          <button
            type="button"
            onClick={() => open('new')}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-white hover:bg-primary-strong"
          >
            <Plus size={16} aria-hidden="true" /> {props.addLabel}
          </button>
        )}
        </div>
      </div>

      {editing !== null && (
        <Modal title={formTitle} description={props.title} onClose={closeForm} busy={save.isPending} size={fields.length > 4 ? 'lg' : 'md'}>
        <form onSubmit={onSubmit} aria-label={formTitle}>
          <div className={`grid gap-4 ${fields.length > 1 ? 'sm:grid-cols-2' : ''}`}>
            {fields.map((field) => (
              <label key={field.name} className="block text-sm font-medium text-ink">
                {field.label}
                {field.optional && <span className="font-normal text-muted"> (optional)</span>}
                {field.type === 'select' ? (
                  <select
                    required={!field.optional}
                    value={values[field.name] ?? ''}
                    onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                    className={inputClass}
                  >
                    {field.options?.length === 0 && <option value="">Nothing to choose from yet</option>}
                    {field.options?.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={field.type ?? 'text'}
                    required={!field.optional}
                    autoComplete={field.type === 'password' ? 'new-password' : 'off'}
                    value={values[field.name] ?? ''}
                    onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                    className={inputClass}
                  />
                )}
                {field.hint && <span className="mt-1 block text-xs font-normal text-muted">{field.hint}</span>}
              </label>
            ))}
          </div>
          {save.isError && (
            <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {message(save.error)}
            </p>
          )}
          <ModalActions>
            <button type="button" onClick={closeForm} disabled={save.isPending} className={smallButton}>
              <X size={14} aria-hidden="true" /> Cancel
            </button>
            <button
              type="submit"
              disabled={save.isPending}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-60"
            >
              {save.isPending ? 'Saving…' : editing === 'new' ? (props.createLabel ?? 'Save') : 'Save'}
            </button>
          </ModalActions>
        </form>
        </Modal>
      )}

      {(list.isError || actionError) && (
        <p role="alert" className="mx-5 mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {list.isError ? message(list.error) : actionError}
        </p>
      )}

      {wide ? (
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{props.title}</caption>
          <thead className="border-y border-line bg-canvas text-xs uppercase tracking-wide text-muted">
            <tr>
              {props.columns.map((column) => (
                <th key={column.header} scope="col" className="px-5 py-3 font-medium">
                  {column.header}
                </th>
              ))}
              {hasActions && (
                <th scope="col" className="px-5 py-3 text-right font-medium">
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(list.isPending || rows.length === 0) && !list.isError && (
              <tr>
                <td colSpan={props.columns.length + (hasActions ? 1 : 0)} className="px-5 py-8 text-center text-muted">
                  {list.isPending ? 'Loading…' : props.emptyMessage}
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.id}>
                {props.columns.map((column) => (
                  <td key={column.header} className="px-5 py-3 text-ink">
                    {column.cell(row)}
                  </td>
                ))}
                {hasActions && (
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">{actions(row)}</div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      ) : (
        // Phones: one card per record, the first column as its title and the rest labelled.
        <ul className="mt-4 divide-y divide-line border-t border-line" aria-label={props.title}>
          {(list.isPending || rows.length === 0) && !list.isError && (
            <li className="px-5 py-8 text-center text-sm text-muted">{list.isPending ? 'Loading…' : props.emptyMessage}</li>
          )}
          {rows.map((row) => {
            const [first, ...rest] = props.columns;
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
                {hasActions && <div className="mt-3 flex flex-wrap gap-2">{actions(row)}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {list.data && list.data.total > rows.length && (
        <p className="border-t border-line px-5 py-3 text-xs text-muted">
          Showing the first {rows.length} of {list.data.total}.
        </p>
      )}
    </section>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import type { z } from 'zod';
import { ApiError } from '../api/client';
import { createResource, deleteResource, listAll, updateResource } from '../api/resources';
import { ResourceForm } from './resource-section/ResourceForm';
import { ResourceCards, ResourceTable } from './resource-section/ResourceRows';
import type { Column, Field } from './resource-section/types';
import { smallButton } from './styles';
import { showToast } from './Toaster';
import { useMediaQuery, WIDE } from './useMediaQuery';

export type { Column, Field } from './resource-section/types';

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
  const placeholder =
    (list.isPending || rows.length === 0) && !list.isError ? (list.isPending ? 'Loading…' : props.emptyMessage) : null;
  const rowProps = { title: props.title, columns: props.columns, rows, placeholder, actions: hasActions ? actions : null };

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
        <ResourceForm
          title={formTitle}
          sectionTitle={props.title}
          fields={fields}
          values={values}
          onChange={setValues}
          onSubmit={onSubmit}
          onClose={closeForm}
          busy={save.isPending}
          error={save.isError ? message(save.error) : null}
          submitLabel={editing === 'new' ? (props.createLabel ?? 'Save') : 'Save'}
        />
      )}

      {(list.isError || actionError) && (
        <p role="alert" className="mx-5 mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {list.isError ? message(list.error) : actionError}
        </p>
      )}

      {wide ? <ResourceTable {...rowProps} /> : <ResourceCards {...rowProps} />}
      {list.data && list.data.total > rows.length && (
        <p className="border-t border-line px-5 py-3 text-xs text-muted">
          Showing the first {rows.length} of {list.data.total}.
        </p>
      )}
    </section>
  );
}

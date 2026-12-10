// Academies (tenants), for the system administrator.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { createResource, listAll } from '../../api/resources';
import { Modal } from '../../components/Modal';
import { ResourceSection, type Field } from '../../components/ResourceSection';
import { ResourceForm } from '../../components/resource-section/ResourceForm';
import { smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { PASSWORD_MIN_LENGTH, academySchema, memberSchema, type AcademySummary } from '../../contracts';
import { errorText } from '../../lib/errors';
import { initials } from '../../lib/initials';
import { passwordHint } from './format';
import { StatusBadge, StatusToggle } from './status';

/** The administrator's fields; "First administrator: full name" in the new-academy form, "Full name" alone. */
const adminFields = (labelPrefix = ''): Field[] => {
  const label = (text: string) => (labelPrefix ? labelPrefix + text : text[0]!.toUpperCase() + text.slice(1));
  return [
    { name: 'adminFullName', label: label('full name') },
    { name: 'adminEmail', label: label('email'), type: 'email' },
    {
      name: 'adminPassword',
      label: label('password'),
      type: 'password',
      hint: `${passwordHint} Ignored if this email already has an account.`,
      minLength: PASSWORD_MIN_LENGTH,
    },
  ];
};

const adminsKey = (academyId: string) => ['academies', academyId, 'admins'] as const;

type Admin = z.infer<typeof memberSchema>;

function Avatar({ admin, size = 'sm' }: { admin: Admin; size?: 'sm' | 'md' }) {
  return (
    <span
      aria-hidden="true"
      title={admin.fullName}
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-white ${
        size === 'md' ? 'h-9 w-9 text-xs' : 'h-7 w-7 text-[11px]'
      } ${admin.status === 'ACTIVE' ? 'bg-primary-soft text-primary' : 'bg-line text-muted'}`}
    >
      {initials(admin.fullName) || '?'}
    </span>
  );
}

/** How many avatars the table shows before "+N". */
const STACK = 3;

/**
 * Who administers one academy, kept to one line however many there are: a stack of avatars
 * and a count. Clicking it opens the full list.
 */
function Administrators({ academy }: { academy: AcademySummary }) {
  const [open, setOpen] = useState(false);
  const admins = useQuery({
    queryKey: adminsKey(academy.id),
    queryFn: ({ signal }) => listAll(`/academies/${academy.id}/admins`, memberSchema, signal),
    retry: false,
  });
  if (admins.isPending) return <span className="text-xs text-muted">Loading…</span>;
  if (admins.isError) return <span className="text-xs text-danger">{errorText(admins.error)}</span>;
  const rows = admins.data.rows;
  if (rows.length === 0) {
    return <span className="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-medium text-danger">No administrator</span>;
  }
  const count = `${rows.length} administrator${rows.length === 1 ? '' : 's'}`;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`View ${count} of ${academy.name}`}
        className="group inline-flex items-center gap-2.5 rounded-full py-0.5 pl-0.5 pr-3 hover:bg-primary-soft/60"
      >
        <span className="flex -space-x-2">
          {rows.slice(0, STACK).map((admin) => (
            <Avatar key={admin.id} admin={admin} />
          ))}
          {rows.length > STACK && (
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-canvas text-[11px] font-semibold text-muted ring-2 ring-white">
              +{rows.length - STACK}
            </span>
          )}
        </span>
        <span className="text-xs font-medium text-muted group-hover:text-primary">{count}</span>
      </button>
      {open && (
        <Modal title="Administrators" description={`${academy.name} · ${count}`} onClose={() => setOpen(false)}>
          <ul aria-label={`Administrators of ${academy.name}`} className="max-h-[60vh] divide-y divide-line overflow-y-auto">
            {rows.map((admin) => (
              <li key={admin.id} className="flex items-center gap-3 py-2.5">
                <Avatar admin={admin} size="md" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-medium text-ink">{admin.fullName}</span>
                  <a href={`mailto:${admin.email}`} className="block truncate text-xs text-muted hover:text-primary hover:underline">
                    {admin.email}
                  </a>
                </span>
                <StatusBadge status={admin.status} />
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}

const EMPTY_ADMIN = { adminFullName: '', adminEmail: '', adminPassword: '' };

/** Adds another administrator to an academy that already exists. */
function AddAdministrator({ academy }: { academy: AcademySummary }) {
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const queryClient = useQueryClient();
  const add = useMutation({
    mutationFn: (input: Record<string, string>) =>
      createResource(`/academies/${academy.id}/admins`, {
        fullName: input.adminFullName,
        email: input.adminEmail,
        password: input.adminPassword,
      }),
    onSuccess: async () => {
      showToast(`Administrator added to ${academy.name}`);
      setValues(null);
      // Show the new administrator in the list at once.
      await queryClient.invalidateQueries({ queryKey: adminsKey(academy.id) });
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (values) add.mutate(values);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          add.reset();
          setValues(EMPTY_ADMIN);
        }}
        aria-label={`Add administrator to ${academy.name}`}
        className={smallButton}
      >
        <UserPlus size={14} aria-hidden="true" /> Add administrator
      </button>
      {values && (
        <ResourceForm
          title="Add administrator"
          sectionTitle={academy.name}
          fields={adminFields()}
          values={values}
          onChange={setValues}
          onSubmit={onSubmit}
          onClose={() => setValues(null)}
          busy={add.isPending}
          error={add.isError ? errorText(add.error) : null}
          submitLabel="Add administrator"
        />
      )}
    </>
  );
}

export function AcademiesPage() {
  return (
    <ResourceSection
      title="Academies"
      description="Each academy is a separate tenant. Suspending one blocks all of its users at once."
      path="/academies"
      schema={academySchema}
      queryKey={['academies']}
      addLabel="Add academy"
      emptyMessage="No academies yet."
      canDelete={false}
      fields={[
        { name: 'name', label: 'Academy name' },
        { name: 'slug', label: 'Short identifier', hint: 'Lower-case letters, digits and hyphens, for example "thamarai-annex".' },
        ...adminFields('First administrator: '),
      ]}
      toBody={(values) => ({
        name: values.name,
        slug: values.slug,
        admin: { fullName: values.adminFullName, email: values.adminEmail, password: values.adminPassword },
      })}
      columns={[
        { header: 'Name', cell: (academy) => <span className="font-medium">{academy.name}</span> },
        { header: 'Identifier', cell: (academy) => academy.slug },
        { header: 'Administrators', cell: (academy) => <Administrators academy={academy} /> },
        { header: 'Status', cell: (academy) => <StatusBadge status={academy.status} /> },
      ]}
      rowActions={(academy) => (
        <>
          <AddAdministrator academy={academy} />
          <StatusToggle
            path="/academies"
            id={academy.id}
            status={academy.status}
            queryKey={['academies']}
            label={academy.name}
          />
        </>
      )}
    />
  );
}

// Academies (tenants), for the system administrator.
import { ResourceSection } from '../../components/ResourceSection';
import { academySchema } from '../../contracts';
import { passwordHint } from './format';
import { StatusBadge, StatusToggle } from './status';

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
        { name: 'slug', label: 'Short identifier', hint: 'Lower-case letters, digits and hyphens.' },
        { name: 'adminFullName', label: 'First administrator: full name' },
        { name: 'adminEmail', label: 'First administrator: email', type: 'email' },
        { name: 'adminPassword', label: 'First administrator: password', type: 'password', hint: passwordHint },
      ]}
      toBody={(values) => ({
        name: values.name,
        slug: values.slug,
        admin: { fullName: values.adminFullName, email: values.adminEmail, password: values.adminPassword },
      })}
      columns={[
        { header: 'Name', cell: (academy) => <span className="font-medium">{academy.name}</span> },
        { header: 'Identifier', cell: (academy) => academy.slug },
        { header: 'Status', cell: (academy) => <StatusBadge status={academy.status} /> },
      ]}
      rowActions={(academy) => (
        <StatusToggle
          path="/academies"
          id={academy.id}
          status={academy.status}
          queryKey={['academies']}
          label={academy.name}
        />
      )}
    />
  );
}

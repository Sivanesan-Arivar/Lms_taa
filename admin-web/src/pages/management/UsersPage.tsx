// Academy members with import/export, and the guardian-to-student links.
import { FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { listEverything } from '../../api/resources';
import { ExportButton } from '../../components/ExportButton';
import { ImportDialog, studentImport } from '../../components/ImportDialog';
import { ResourceSection } from '../../components/ResourceSection';
import { smallButton } from '../../components/styles';
import { activeMembership, roleLabels } from '../../config/portals';
import { MEMBERSHIP_ROLES, guardianLinkSchema, memberSchema } from '../../contracts';
import { useSession } from '../../session/SessionProvider';
import { passwordHint } from './format';
import { useMemberOptions } from './hooks';
import { StatusBadge, StatusToggle } from './status';

export function UsersPage() {
  const session = useSession();
  const own = activeMembership(session);
  const guardians = useMemberOptions('GUARDIAN');
  const students = useMemberOptions('STUDENT');
  const [importing, setImporting] = useState(false);

  return (
    <div className="space-y-6">
      {importing && <ImportDialog spec={studentImport} onClose={() => setImporting(false)} />}
      <ResourceSection
        headerActions={
          <>
            <ExportButton
              fileName="users"
              load={async () => [
                ['Name', 'Email', 'Role', 'Status', 'Added'],
                ...(await listEverything('/members', memberSchema)).map((member) => [
                  member.fullName,
                  member.email,
                  roleLabels[member.role],
                  member.status === 'ACTIVE' ? 'Active' : 'Suspended',
                  member.createdAt.slice(0, 10),
                ]),
              ]}
            />
            <button type="button" onClick={() => setImporting(true)} className={smallButton}>
              <FileSpreadsheet size={14} aria-hidden="true" /> Import students
            </button>
          </>
        }
        title="Users"
        description={`People who belong to ${own?.academyName ?? 'your academy'}, with their role there. Add a teacher with their email and they are emailed a link to set their password.`}
        path="/members"
        schema={memberSchema}
        queryKey={['members']}
        addLabel="Add user"
        emptyMessage="This academy has no members yet."
        canDelete={false}
        fields={[
          { name: 'fullName', label: 'Full name' },
          { name: 'email', label: 'Email', type: 'email' },
          {
            name: 'role',
            label: 'Role',
            type: 'select',
            options: MEMBERSHIP_ROLES.map((role) => ({ value: role, label: roleLabels[role] })),
          },
          {
            name: 'password',
            label: 'Initial password',
            type: 'password',
            optional: true,
            hint: `Leave empty to email them a link to set their own password (best for teachers). Or ${passwordHint.charAt(0).toLowerCase()}${passwordHint.slice(1)}`,
          },
        ]}
        columns={[
          { header: 'Name', cell: (member) => <span className="font-medium">{member.fullName}</span> },
          { header: 'Email', cell: (member) => member.email },
          { header: 'Role', cell: (member) => roleLabels[member.role] },
          { header: 'Status', cell: (member) => <StatusBadge status={member.status} /> },
        ]}
        rowActions={(member) =>
          member.id === own?.id ? null : (
            <StatusToggle
              path="/members"
              id={member.id}
              status={member.status}
              queryKey={['members']}
              label={member.fullName}
            />
          )
        }
      />
      <ResourceSection
        title="Guardian links"
        description="A guardian sees only the students linked to them here."
        path="/guardian-links"
        schema={guardianLinkSchema}
        queryKey={['guardian-links']}
        addLabel="Link guardian to student"
        emptyMessage="No guardians are linked to students yet."
        fields={[
          { name: 'guardianMembershipId', label: 'Guardian', type: 'select', options: guardians },
          { name: 'studentMembershipId', label: 'Student', type: 'select', options: students },
          { name: 'relationship', label: 'Relationship', hint: 'For example Mother, Father, Guardian.' },
        ]}
        columns={[
          { header: 'Guardian', cell: (link) => <span className="font-medium">{link.guardian.fullName}</span> },
          { header: 'Student', cell: (link) => link.student.fullName },
          { header: 'Relationship', cell: (link) => link.relationship },
        ]}
      />
    </div>
  );
}

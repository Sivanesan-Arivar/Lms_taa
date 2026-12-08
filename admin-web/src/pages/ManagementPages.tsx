import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, UserMinus, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { ApiError, apiGet } from '../api/client';
import { createResource, deleteResource, listAll, listEverything, updateResource } from '../api/resources';
import { ExportButton } from '../components/ExportButton';
import { ImportDialog, studentImport } from '../components/ImportDialog';
import { Modal } from '../components/Modal';
import { showToast } from '../components/Toaster';
import { ResourceSection, smallButton, type Field } from '../components/ResourceSection';
import { activeMembership, roleLabels } from '../config/portals';
import {
  MEMBERSHIP_ROLES,
  PASSWORD_MIN_LENGTH,
  academicYearSchema,
  academySchema,
  classSchema,
  classStudentListResponseSchema,
  guardianLinkSchema,
  memberSchema,
  subjectSchema,
  termSchema,
  type ClassGroup,
} from '../contracts';
import { useSession } from '../session/SessionProvider';

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' });

const passwordHint = `At least ${PASSWORD_MIN_LENGTH} characters.`;

function StatusBadge({ status }: { status: 'ACTIVE' | 'SUSPENDED' }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        status === 'ACTIVE' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'
      }`}
    >
      {status === 'ACTIVE' ? 'Active' : 'Suspended'}
    </span>
  );
}

/** Suspend or reactivate one record through PATCH { status }. */
function StatusToggle(props: {
  path: string;
  id: string;
  status: 'ACTIVE' | 'SUSPENDED';
  queryKey: readonly unknown[];
  label: string;
}) {
  const queryClient = useQueryClient();
  const next = props.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
  const toggle = useMutation({
    mutationFn: () => updateResource(props.path, props.id, { status: next }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: props.queryKey }),
  });
  return (
    <button
      type="button"
      disabled={toggle.isPending}
      onClick={() => toggle.mutate()}
      aria-label={`${next === 'SUSPENDED' ? 'Suspend' : 'Reactivate'} ${props.label}`}
      title={toggle.isError && toggle.error instanceof ApiError ? toggle.error.message : undefined}
      className={smallButton}
    >
      {next === 'SUSPENDED' ? 'Suspend' : 'Reactivate'}
    </button>
  );
}

function useYearOptions() {
  const { data } = useQuery({
    queryKey: ['academic-years'],
    queryFn: ({ signal }) => listAll('/academic-years', academicYearSchema, signal),
    retry: false,
  });
  return (data?.rows ?? []).map((year) => ({ value: year.id, label: year.name }));
}

/** Only an academy administrator may change academic records; teachers read them. */
function useCanWrite() {
  return activeMembership(useSession())?.role === 'ACADEMY_ADMIN';
}

function useMemberOptions(role: 'STUDENT' | 'GUARDIAN', enabled = true) {
  const { data } = useQuery({
    queryKey: ['members', role],
    queryFn: ({ signal }) => listAll(`/members?role=${role}`, memberSchema, signal),
    retry: false,
    enabled,
  });
  return (data?.rows ?? [])
    .filter((member) => member.status === 'ACTIVE')
    .map((member) => ({ value: member.id, label: `${member.fullName} (${member.email})` }));
}

// ---------------------------------------------------------------- Academic setup

export function AcademicSetupPage() {
  const years = useYearOptions();
  const readOnly = !useCanWrite();
  const period: Field[] = [
    { name: 'startsOn', label: 'Starts on', type: 'date' },
    { name: 'endsOn', label: 'Ends on', type: 'date' },
  ];

  return (
    <div className="space-y-6">
      <ResourceSection
        title="Academic years"
        readOnly={readOnly}
        description="The school years classes and terms belong to."
        path="/academic-years"
        schema={academicYearSchema}
        queryKey={['academic-years']}
        alsoRefresh={[['terms'], ['classes']]}
        addLabel="Add academic year"
        emptyMessage="No academic years yet. Add one to start creating terms and classes."
        fields={[{ name: 'name', label: 'Name', hint: 'For example 2026/27.' }, ...period]}
        toForm={(year) => ({ name: year.name, startsOn: year.startsOn, endsOn: year.endsOn })}
        columns={[
          { header: 'Name', cell: (year) => <span className="font-medium">{year.name}</span> },
          { header: 'Starts', cell: (year) => formatDate(year.startsOn) },
          { header: 'Ends', cell: (year) => formatDate(year.endsOn) },
        ]}
      />
      <ResourceSection
        title="Terms"
        readOnly={readOnly}
        description="Periods inside an academic year."
        path="/terms"
        schema={termSchema}
        queryKey={['terms']}
        addLabel="Add term"
        emptyMessage="No terms yet."
        fields={[
          { name: 'academicYearId', label: 'Academic year', type: 'select', options: years },
          { name: 'name', label: 'Name' },
          ...period,
        ]}
        toForm={(term) => ({
          academicYearId: term.academicYearId,
          name: term.name,
          startsOn: term.startsOn,
          endsOn: term.endsOn,
        })}
        columns={[
          { header: 'Name', cell: (term) => <span className="font-medium">{term.name}</span> },
          { header: 'Academic year', cell: (term) => term.academicYearName },
          { header: 'Starts', cell: (term) => formatDate(term.startsOn) },
          { header: 'Ends', cell: (term) => formatDate(term.endsOn) },
        ]}
      />
      <ResourceSection
        title="Subjects"
        readOnly={readOnly}
        description="What the academy teaches. Courses are built on subjects."
        path="/subjects"
        schema={subjectSchema}
        queryKey={['subjects']}
        addLabel="Add subject"
        emptyMessage="No subjects yet."
        fields={[
          { name: 'name', label: 'Name' },
          { name: 'code', label: 'Short code', optional: true },
        ]}
        toForm={(subject) => ({ name: subject.name, code: subject.code ?? '' })}
        columns={[
          { header: 'Name', cell: (subject) => <span className="font-medium">{subject.name}</span> },
          { header: 'Code', cell: (subject) => subject.code ?? '—' },
        ]}
      />
    </div>
  );
}

// ---------------------------------------------------------------- Classes

/** Who is in one class, in a window opened from the class list. */
function ClassStudentsPanel({ group, readOnly, onClose }: { group: ClassGroup; readOnly: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const students = useMemberOptions('STUDENT', !readOnly);
  const [chosen, setChosen] = useState('');
  const key = ['class-students', group.id];
  const path = `/classes/${group.id}/students`;

  const list = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => apiGet(`${path}?pageSize=100`, classStudentListResponseSchema, { signal }),
    retry: false,
  });
  const refresh = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ['classes'] })]);
  const nameOf = (membershipId: string) =>
    list.data?.data.find((student) => student.membershipId === membershipId)?.fullName ??
    students.find((option) => option.value === membershipId)?.label.split(' (')[0] ??
    'Student';
  const add = useMutation({
    mutationFn: (membershipId: string) => createResource(path, { membershipId }),
    onSuccess: async (_id, membershipId) => {
      showToast(`${nameOf(membershipId)} added to ${group.name}`);
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (membershipId: string) => deleteResource(path, membershipId),
    onSuccess: async (_data, membershipId) => {
      showToast(`${nameOf(membershipId)} removed from ${group.name}`);
      await refresh();
    },
  });

  const enrolled = new Set(list.data?.data.map((student) => student.membershipId));
  const available = students.filter((option) => !enrolled.has(option.value));
  const selected = available.some((option) => option.value === chosen) ? chosen : (available[0]?.value ?? '');
  const failure = add.error ?? remove.error ?? list.error;

  return (
    <Modal
      title={`Students in ${group.name}`}
      description={`${group.academicYearName} · ${list.data?.data.length ?? group.studentCount} ${
        (list.data?.data.length ?? group.studentCount) === 1 ? 'student' : 'students'
      }`}
      onClose={onClose}
      busy={add.isPending || remove.isPending}
      size="lg"
    >
      {!readOnly && (
      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-64 flex-1 text-sm font-medium text-ink">
          Add a student
          <select
            value={selected}
            onChange={(event) => setChosen(event.target.value)}
            className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
          >
            {available.length === 0 && <option value="">Every student is already in this class</option>}
            {available.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={!selected || add.isPending}
          onClick={() => add.mutate(selected)}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-60"
        >
          <UserPlus size={16} aria-hidden="true" /> Add to class
        </button>
      </div>
      )}

      {failure && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {failure instanceof ApiError ? failure.message : 'Something went wrong. Try again.'}
        </p>
      )}

      <ul className="mt-4 divide-y divide-line">
        {list.isPending && <li className="py-4 text-sm text-muted">Loading…</li>}
        {list.data?.data.length === 0 && <li className="py-4 text-sm text-muted">No students in this class yet.</li>}
        {list.data?.data.map((student) => (
          <li key={student.membershipId} className="flex items-center justify-between gap-4 py-3">
            <span className="min-w-0 text-sm">
              <span className="block font-medium text-ink">{student.fullName}</span>
              <span className="block truncate text-xs text-muted">{student.email}</span>
            </span>
            {!readOnly && (
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(student.membershipId)}
                aria-label={`Remove ${student.fullName} from ${group.name}`}
                className={smallButton}
              >
                <UserMinus size={14} aria-hidden="true" /> Remove
              </button>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}

export function ClassesPage() {
  const years = useYearOptions();
  const readOnly = !useCanWrite();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data } = useQuery({
    queryKey: ['classes'],
    queryFn: ({ signal }) => listAll('/classes', classSchema, signal),
    retry: false,
  });
  const selected = data?.rows.find((group) => group.id === selectedId);

  return (
    <div className="space-y-6">
      <ResourceSection
        title="Classes"
        readOnly={readOnly}
        description="Groups of students in an academic year. Use Students to see who is in a class and add or take students out."
        path="/classes"
        schema={classSchema}
        queryKey={['classes']}
        addLabel="Add class"
        emptyMessage="No classes yet. Create an academic year first, then add a class."
        fields={[
          { name: 'academicYearId', label: 'Academic year', type: 'select', options: years },
          { name: 'name', label: 'Name', hint: 'For example Grade 7A.' },
        ]}
        toForm={(group) => ({ academicYearId: group.academicYearId, name: group.name })}
        columns={[
          { header: 'Class', cell: (group) => <span className="font-medium">{group.name}</span> },
          { header: 'Academic year', cell: (group) => group.academicYearName },
          { header: 'Students', cell: (group) => group.studentCount },
        ]}
        rowActions={(group) => (
          <button
            type="button"
            onClick={() => setSelectedId(group.id)}
            aria-label={`Manage students in ${group.name}`}
            className={smallButton}
          >
            <Users size={14} aria-hidden="true" /> Students
          </button>
        )}
      />
      {selected && <ClassStudentsPanel group={selected} readOnly={readOnly} onClose={() => setSelectedId(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------- Users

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

// ---------------------------------------------------------------- Academies (system administrator)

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

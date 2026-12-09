// Window listing the students or the teachers of one class, with add and remove.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { apiGet } from '../../api/client';
import { createResource, deleteResource } from '../../api/resources';
import { Modal } from '../../components/Modal';
import { smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { classStudentListResponseSchema, type ClassGroup } from '../../contracts';
import { errorText } from '../../lib/errors';
import { useMemberOptions } from './hooks';

export type ClassMemberKind = 'students' | 'teachers';

const WORDS: Record<ClassMemberKind, { one: string; many: string; role: 'STUDENT' | 'TEACHER'; empty: string; allIn: string }> = {
  students: { one: 'student', many: 'students', role: 'STUDENT', empty: 'No students in this class yet.', allIn: 'Every student is already in this class' },
  teachers: { one: 'teacher', many: 'teachers', role: 'TEACHER', empty: 'No teacher assigned yet.', allIn: 'Every teacher already teaches this class' },
};

/** Who is in (or teaches) one class, in a window opened from the class list. */
export function ClassMembersPanel(props: { group: ClassGroup; kind: ClassMemberKind; readOnly: boolean; onClose: () => void }) {
  const { group, kind, readOnly, onClose } = props;
  const words = WORDS[kind];
  const queryClient = useQueryClient();
  const options = useMemberOptions(words.role, !readOnly);
  const [chosen, setChosen] = useState('');
  const key = ['class-members', kind, group.id];
  const path = `/classes/${group.id}/${kind}`;

  const list = useQuery({
    queryKey: key,
    // Both lists have the same shape: people with name and email.
    queryFn: ({ signal }) => apiGet(`${path}?pageSize=100`, classStudentListResponseSchema, { signal }),
    retry: false,
  });
  const refresh = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ['classes'] })]);
  const nameOf = (membershipId: string) =>
    list.data?.data.find((person) => person.membershipId === membershipId)?.fullName ??
    options.find((option) => option.value === membershipId)?.label.split(' (')[0] ??
    words.one;
  const add = useMutation({
    mutationFn: (membershipId: string) => createResource(path, { membershipId }),
    onSuccess: async (_id, membershipId) => {
      showToast(kind === 'teachers' ? `${nameOf(membershipId)} now teaches ${group.name}` : `${nameOf(membershipId)} added to ${group.name}`);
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

  const people = list.data?.data ?? [];
  const inClass = new Set(people.map((person) => person.membershipId));
  const available = options.filter((option) => !inClass.has(option.value));
  const selected = available.some((option) => option.value === chosen) ? chosen : (available[0]?.value ?? '');
  const failure = add.error ?? remove.error ?? list.error;
  const count = list.data ? people.length : kind === 'students' ? group.studentCount : group.teachers.length;
  const title = kind === 'teachers' ? `Teachers of ${group.name}` : `Students in ${group.name}`;

  return (
    <Modal
      title={title}
      description={`${group.academicYearName} · ${count} ${count === 1 ? words.one : words.many}`}
      onClose={onClose}
      busy={add.isPending || remove.isPending}
      size="lg"
    >
      {!readOnly && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="block min-w-64 flex-1 text-sm font-medium text-ink">
            {kind === 'teachers' ? 'Assign a teacher' : 'Add a student'}
            <select
              value={selected}
              onChange={(event) => setChosen(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
            >
              {available.length === 0 && <option value="">{options.length === 0 ? `No ${words.many} yet: add them under Users` : words.allIn}</option>}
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
            <UserPlus size={16} aria-hidden="true" /> {kind === 'teachers' ? 'Assign' : 'Add to class'}
          </button>
        </div>
      )}

      {failure && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(failure)}
        </p>
      )}

      <ul className="mt-4 divide-y divide-line">
        {list.isPending && <li className="py-4 text-sm text-muted">Loading…</li>}
        {list.data && people.length === 0 && <li className="py-4 text-sm text-muted">{words.empty}</li>}
        {people.map((person) => (
          <li key={person.membershipId} className="flex items-center justify-between gap-4 py-3">
            <span className="min-w-0 text-sm">
              <span className="block font-medium text-ink">{person.fullName}</span>
              <span className="block truncate text-xs text-muted">{person.email}</span>
            </span>
            {!readOnly && (
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(person.membershipId)}
                aria-label={`Remove ${person.fullName} from ${group.name}`}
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

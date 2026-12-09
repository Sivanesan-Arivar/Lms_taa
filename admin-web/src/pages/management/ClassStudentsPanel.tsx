// Window listing the students of one class, with add and remove.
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

/** Who is in one class, in a window opened from the class list. */
export function ClassStudentsPanel({ group, readOnly, onClose }: { group: ClassGroup; readOnly: boolean; onClose: () => void }) {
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
          {errorText(failure)}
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

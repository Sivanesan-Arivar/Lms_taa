// The editable attendance register for one class on one day.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiSend } from '../../api/client';
import { inlineInputClass as inputClass, primaryButton, smallButton } from '../../components/styles';
import { ATTENDANCE_STATUSES, attendanceLabels, type AttendanceRegister, type AttendanceStatus } from '../../contracts';
import { errorText } from '../../lib/errors';

type Marks = Record<string, { status: AttendanceStatus | null; note: string }>;

const statusTone: Record<AttendanceStatus, string> = {
  PRESENT: 'border-success bg-success-soft text-success',
  ABSENT: 'border-danger bg-danger-soft text-danger',
  LATE: 'border-star bg-white text-ink',
  EXCUSED: 'border-primary bg-primary-soft text-primary-strong',
};

/** The editable register. Remounted (by key) whenever the class or the day changes. */
export function Register({ classId, register }: { classId: string; register: AttendanceRegister }) {
  const queryClient = useQueryClient();
  const [marks, setMarks] = useState<Marks>(() =>
    Object.fromEntries(
      register.records.map((record) => [record.student.membershipId, { status: record.status, note: record.note }]),
    ),
  );
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      apiSend('PUT', `/classes/${classId}/attendance`, {
        date: register.date,
        records: Object.entries(marks).flatMap(([membershipId, mark]) =>
          mark.status ? [{ membershipId, status: mark.status, note: mark.note.trim() || undefined }] : [],
        ),
      }),
    onSuccess: async () => {
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: ['attendance', classId] });
    },
  });

  const change = (id: string, patch: Partial<Marks[string]>) => {
    setSaved(false);
    setMarks((current) => ({ ...current, [id]: { ...current[id]!, ...patch } }));
  };
  const markAllPresent = () => {
    setSaved(false);
    setMarks((current) =>
      Object.fromEntries(Object.entries(current).map(([id, mark]) => [id, { ...mark, status: mark.status ?? 'PRESENT' }])),
    );
  };
  const unmarked = Object.values(marks).filter((mark) => mark.status === null).length;

  if (register.records.length === 0) {
    return (
      <p className="px-5 py-10 text-center text-sm text-muted">
        This class has no students yet. Add them under Classes first.
      </p>
    );
  }

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <p className="text-sm text-muted">
          {register.taken ? 'This register has been taken. Saving again corrects it.' : 'Not taken yet.'}
          {unmarked > 0 && ` ${unmarked} student${unmarked === 1 ? '' : 's'} not marked.`}
        </p>
        <button type="button" onClick={markAllPresent} className={smallButton}>
          <ClipboardCheck size={14} aria-hidden="true" /> Mark the rest present
        </button>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {register.records.map(({ student }) => {
          const mark = marks[student.membershipId]!;
          return (
            <li key={student.membershipId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
              <span className="min-w-48 flex-1">
                <span className="block text-sm font-medium text-ink">{student.fullName}</span>
                <span className="block text-xs text-muted">{student.email}</span>
              </span>
              <span role="radiogroup" aria-label={`Attendance of ${student.fullName}`} className="flex flex-wrap gap-1.5">
                {ATTENDANCE_STATUSES.map((status) => {
                  const chosen = mark.status === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      role="radio"
                      aria-checked={chosen}
                      onClick={() => change(student.membershipId, { status })}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        chosen ? statusTone[status] : 'border-line bg-white text-muted hover:bg-canvas'
                      }`}
                    >
                      {attendanceLabels[status]}
                    </button>
                  );
                })}
              </span>
              <input
                value={mark.note}
                onChange={(event) => change(student.membershipId, { note: event.target.value })}
                maxLength={200}
                placeholder="Note (optional)"
                aria-label={`Note for ${student.fullName}`}
                className={`${inputClass} w-full sm:w-56`}
              />
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4">
        <button type="submit" disabled={save.isPending} className={primaryButton}>
          {save.isPending ? 'Saving…' : 'Save register'}
        </button>
        {saved && (
          <p role="status" className="text-sm text-success">
            Register saved.
          </p>
        )}
        {save.isError && (
          <p role="alert" className="text-sm text-danger">
            {errorText(save.error)}
          </p>
        )}
      </div>
    </form>
  );
}

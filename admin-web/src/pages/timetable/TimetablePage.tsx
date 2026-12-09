import { useQuery } from '@tanstack/react-query';
import { Video } from 'lucide-react';
import { useState } from 'react';
import { listAll } from '../../api/resources';
import { ResourceSection } from '../../components/ResourceSection';
import { WEEKDAYS, classSchema, memberSchema, subjectSchema, timetableSlotSchema } from '../../contracts';

const useOptions = <T,>(key: string, path: string, schema: Parameters<typeof listAll>[1], label: (row: T) => string) => {
  const { data } = useQuery({ queryKey: [key], queryFn: ({ signal }) => listAll(path, schema, signal), retry: false });
  return ((data?.rows ?? []) as (T & { id: string })[]).map((row) => ({ value: row.id, label: label(row) }));
};

/** The weekly timetable: when each class meets, for what, with whom, where, and its live class link. */
export function TimetablePage() {
  const classes = useOptions<{ name: string; academicYearName: string }>('classes', '/classes', classSchema, (row) => `${row.name} · ${row.academicYearName}`);
  const subjects = useOptions<{ name: string }>('subjects', '/subjects', subjectSchema, (row) => row.name);
  // Only academy administrators may list members; for teachers the list stays empty.
  const teachers = useOptions<{ fullName: string; role: string }>('members-teachers', '/members?role=TEACHER', memberSchema, (row) => row.fullName);
  const [classId, setClassId] = useState('');
  const days = WEEKDAYS.map((day, index) => ({ value: String(index + 1), label: day }));

  return (
    <div className="space-y-4">
      <label className="flex flex-wrap items-center gap-3 text-sm font-medium text-ink">
        Show
        <select
          value={classId}
          onChange={(event) => setClassId(event.target.value)}
          className="rounded-lg border border-line bg-white px-3 py-2 text-sm"
        >
          <option value="">Every class</option>
          {classes.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <ResourceSection
        title="Timetable"
        description="When each class meets every week. Add a live class link (Zoom, Google Meet…) and students get a Join button when the class starts."
        path="/timetable"
        listPath={classId ? `/timetable?classId=${classId}` : '/timetable'}
        schema={timetableSlotSchema}
        queryKey={['timetable', classId]}
        alsoRefresh={[['timetable']]}
        addLabel="Add class time"
        emptyMessage="No classes in the timetable yet."
        fields={[
          { name: 'classId', label: 'Class', type: 'select', options: classes },
          { name: 'weekday', label: 'Day', type: 'select', options: days },
          { name: 'startTime', label: 'Starts', type: 'time' },
          { name: 'endTime', label: 'Ends', type: 'time' },
          { name: 'subjectId', label: 'Subject', type: 'select', options: [{ value: '', label: 'No subject' }, ...subjects], optional: true },
          { name: 'teacherMembershipId', label: 'Teacher', type: 'select', options: [{ value: '', label: 'Not set' }, ...teachers], optional: true },
          { name: 'room', label: 'Room', optional: true },
          { name: 'meetingUrl', label: 'Live class link', type: 'url', optional: true, hint: 'The https:// link of the online class, if it is held online.' },
        ]}
        toForm={(slot) => ({
          classId: slot.classId,
          weekday: String(slot.weekday),
          startTime: slot.startTime,
          endTime: slot.endTime,
          subjectId: slot.subject?.id ?? '',
          teacherMembershipId: slot.teacher?.membershipId ?? '',
          room: slot.room,
          meetingUrl: slot.meetingUrl,
        })}
        toBody={(values) => ({
          classId: values.classId,
          weekday: Number(values.weekday),
          startTime: values.startTime,
          endTime: values.endTime,
          subjectId: values.subjectId || null,
          teacherMembershipId: values.teacherMembershipId || null,
          room: values.room ?? '',
          meetingUrl: values.meetingUrl ?? '',
        })}
        columns={[
          { header: 'Day', cell: (slot) => <span className="font-medium">{WEEKDAYS[slot.weekday - 1]}</span> },
          { header: 'Time', cell: (slot) => `${slot.startTime}–${slot.endTime}` },
          { header: 'Class', cell: (slot) => slot.className },
          { header: 'Subject', cell: (slot) => slot.subject?.name ?? '—' },
          { header: 'Teacher', cell: (slot) => slot.teacher?.fullName ?? '—' },
          { header: 'Room', cell: (slot) => slot.room || '—' },
          {
            header: 'Live class',
            cell: (slot) =>
              slot.meetingUrl ? (
                <a href={slot.meetingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-strong hover:underline">
                  <Video size={14} aria-hidden="true" /> Link
                </a>
              ) : (
                '—'
              ),
          },
        ]}
      />
    </div>
  );
}

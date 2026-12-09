// Writing a notification: what to say, to which classes or students, and whether students,
// guardians or both get it. Reports who was reached and whose guardians could not be told.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Send, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiSend } from '../../api/client';
import { useClasses } from '../../api/queries';
import { listAll } from '../../api/resources';
import { card, inputClass, primaryIconButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { classSchema, notificationSendResultSchema, type DirectoryStudent } from '../../contracts';
import { errorText } from '../../lib/errors';

/** Ready-made messages a teacher can start from. */
export const TEMPLATES: { label: string; title: string; body: string }[] = [
  { label: 'Test reminder', title: 'Test reminder', body: 'Reminder: there is a test on [day] at [time]. Topics: [topics]. Please revise and be on time.' },
  { label: 'Absent today', title: 'Absent from class today', body: 'Your child was absent from class today. Please let us know the reason, and help them catch up on the missed lesson.' },
  { label: 'Homework due', title: 'Homework due soon', body: 'Homework "[title]" is due on [date]. Please make sure it is handed in on time.' },
  { label: 'Holiday', title: 'Holiday notice', body: 'The academy will be closed on [date] for [reason]. Classes resume on [date].' },
  { label: 'Fee reminder', title: 'Fee reminder', body: 'This is a reminder that the fee for [term] is due on [date]. Please contact the office with any questions.' },
];

type Result = { students: number; guardians: number; withoutGuardian: { membershipId: string; fullName: string }[] };

export function ComposeNotification(props: { students: DirectoryStudent[]; onClearStudents: () => void; onSent: () => void }) {
  const queryClient = useQueryClient();
  const classes = useClasses().data?.rows ?? [];
  const mine = useQuery({
    queryKey: ['classes', 'mine'],
    queryFn: ({ signal }) => listAll('/classes?mine=true', classSchema, signal),
    retry: false,
  });
  const myIds = new Set((mine.data?.rows ?? []).map((group) => group.id));
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [classIds, setClassIds] = useState<string[]>([]);
  const [toStudents, setToStudents] = useState(true);
  const [toGuardians, setToGuardians] = useState(true);
  const [alsoEmail, setAlsoEmail] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const send = useMutation({
    mutationFn: () =>
      apiSend(
        'POST',
        '/notifications',
        { title, body, classIds, studentIds: props.students.map((student) => student.membershipId), toStudents, toGuardians, alsoEmail },
        notificationSendResultSchema,
      ),
    onSuccess: async (response) => {
      setResult(response.data);
      showToast('Notification sent');
      setTitle('');
      setBody('');
      setClassIds([]);
      props.onClearStudents();
      await queryClient.invalidateQueries({ queryKey: ['sent-notifications'] });
    },
  });

  const toggleClass = (id: string) => setClassIds((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  const hasAudience = classIds.length + props.students.length > 0;
  const sorted = [...classes].sort((a, b) => Number(myIds.has(b.id)) - Number(myIds.has(a.id)));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setResult(null);
    send.mutate();
  }

  return (
    <form onSubmit={onSubmit} className={`${card} space-y-5 p-5`} aria-label="Send a notification">
      {result && (
        <div className="rounded-xl border border-success bg-success-soft p-4 text-sm text-ink">
          <p className="flex items-center gap-2 font-semibold text-success">
            <CheckCircle2 size={18} aria-hidden="true" /> Sent to {result.students} {result.students === 1 ? 'student' : 'students'} and {result.guardians}{' '}
            {result.guardians === 1 ? 'guardian' : 'guardians'}.
          </p>
          {result.withoutGuardian.length > 0 && (
            <p className="mt-2 text-danger">
              No guardian linked, so their parents were not told: {result.withoutGuardian.map((student) => student.fullName).join(', ')}.
            </p>
          )}
        </div>
      )}

      <div>
        <p className="text-sm font-medium text-ink">Start from a template</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {TEMPLATES.map((template) => (
            <button
              key={template.label}
              type="button"
              onClick={() => {
                setTitle(template.title);
                setBody(template.body);
              }}
              className={smallButton}
            >
              {template.label}
            </button>
          ))}
        </div>
      </div>

      <label className="block text-sm font-medium text-ink">
        Title
        <input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} placeholder="e.g. Physics test on Monday" />
      </label>
      <label className="block text-sm font-medium text-ink">
        Message
        <textarea required rows={5} maxLength={4000} value={body} onChange={(event) => setBody(event.target.value)} className={inputClass} />
        <span className="mt-1 block text-xs font-normal text-muted">{body.length}/4000</span>
      </label>

      <fieldset>
        <legend className="text-sm font-medium text-ink">Who is it for?</legend>
        <p className="text-xs text-muted">Pick classes, and/or students from the Students & guardians tab.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {sorted.map((group) => (
            <label
              key={group.id}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${classIds.includes(group.id) ? 'border-primary bg-primary-soft text-primary-strong' : 'border-line text-ink'}`}
            >
              <input type="checkbox" className="sr-only" checked={classIds.includes(group.id)} onChange={() => toggleClass(group.id)} />
              {group.name}
              <span className="text-xs text-muted">({group.studentCount})</span>
              {myIds.has(group.id) && <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-white">Mine</span>}
            </label>
          ))}
          {classes.length === 0 && <span className="text-sm text-muted">No classes yet.</span>}
        </div>
        {props.students.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">Students:</span>
            {props.students.map((student) => (
              <span key={student.membershipId} className="rounded-full bg-canvas px-2.5 py-1 text-xs text-ink">
                {student.fullName}
              </span>
            ))}
            <button type="button" onClick={props.onClearStudents} className="inline-flex items-center gap-1 text-xs text-danger hover:underline">
              <X size={12} aria-hidden="true" /> Clear
            </button>
          </div>
        )}
      </fieldset>

      <fieldset className="flex flex-wrap gap-4 text-sm text-ink">
        <legend className="mb-2 text-sm font-medium text-ink">Send to</legend>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={toStudents} onChange={(event) => setToStudents(event.target.checked)} /> Students
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={toGuardians} onChange={(event) => setToGuardians(event.target.checked)} /> Their guardians
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={alsoEmail} onChange={(event) => setAlsoEmail(event.target.checked)} /> Also send by email
        </label>
      </fieldset>

      {send.isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(send.error)}
        </p>
      )}
      <div className="flex justify-end">
        <button type="submit" disabled={send.isPending || !hasAudience || (!toStudents && !toGuardians)} className={primaryIconButton}>
          <Send size={16} aria-hidden="true" /> {send.isPending ? 'Sending…' : 'Send notification'}
        </button>
      </div>
    </form>
  );
}

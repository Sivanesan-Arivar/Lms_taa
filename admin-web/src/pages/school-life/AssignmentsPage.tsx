// Assignments list page: add, edit and open homework.
import { ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Pill } from '../../components/Pill';
import { ResourceSection } from '../../components/ResourceSection';
import { smallButton } from '../../components/styles';
import { assignmentSchema } from '../../contracts';
import { formatWhen, fromLocalInput, toLocalInput } from '../../lib/dates';

export function AssignmentsPage() {
  return (
    <ResourceSection
      title="Assignments"
      description="Work that students hand in. Create one, choose its classes, then publish it."
      path="/assignments"
      schema={assignmentSchema}
      queryKey={['assignments']}
      addLabel="Add assignment"
      emptyMessage="No assignments yet."
      fields={[
        { name: 'title', label: 'Title' },
        { name: 'instructions', label: 'Instructions', optional: true },
        { name: 'dueAt', label: 'Due', type: 'datetime-local' },
        { name: 'maxPoints', label: 'Points', type: 'number' },
      ]}
      toForm={(assignment) => ({
        title: assignment.title,
        instructions: assignment.instructions,
        dueAt: toLocalInput(assignment.dueAt),
        maxPoints: String(assignment.maxPoints),
      })}
      toBody={(values) => ({
        title: values.title,
        instructions: values.instructions ?? '',
        dueAt: fromLocalInput(values.dueAt),
        maxPoints: Number(values.maxPoints),
      })}
      columns={[
        {
          header: 'Assignment',
          cell: (assignment) => (
            <Link to={`/assignments/${assignment.id}`} className="font-medium text-primary-strong hover:underline">
              {assignment.title}
            </Link>
          ),
        },
        { header: 'Due', cell: (assignment) => formatWhen(assignment.dueAt) },
        {
          header: 'Classes',
          cell: (assignment) => assignment.classes.map((group) => group.name).join(', ') || '—',
        },
        {
          header: 'Handed in',
          cell: (assignment) =>
            assignment.toGradeCount > 0
              ? `${assignment.submissionCount} (${assignment.toGradeCount} to mark)`
              : assignment.submissionCount,
        },
        {
          header: 'Status',
          cell: (assignment) =>
            assignment.status === 'PUBLISHED' ? <Pill tone="good">Published</Pill> : <Pill tone="quiet">Draft</Pill>,
        },
      ]}
      rowActions={(assignment) => (
        <Link to={`/assignments/${assignment.id}`} className={smallButton}>
          <ClipboardList size={14} aria-hidden="true" /> Open
        </Link>
      )}
    />
  );
}

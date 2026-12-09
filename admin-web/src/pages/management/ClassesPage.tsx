// Class list, with windows to manage each class's students and teachers.
import { Presentation, Users } from 'lucide-react';
import { useState } from 'react';
import { useClasses } from '../../api/queries';
import { ResourceSection } from '../../components/ResourceSection';
import { smallButton } from '../../components/styles';
import { classSchema } from '../../contracts';
import { ClassMembersPanel, type ClassMemberKind } from './ClassMembersPanel';
import { useCanWrite, useYearOptions } from './hooks';

export function ClassesPage() {
  const years = useYearOptions();
  const readOnly = !useCanWrite();
  const [open, setOpen] = useState<{ id: string; kind: ClassMemberKind } | null>(null);
  const { data } = useClasses();
  const selected = data?.rows.find((group) => group.id === open?.id);

  return (
    <div className="space-y-6">
      <ResourceSection
        title="Classes"
        readOnly={readOnly}
        description="Groups of students in an academic year. Use Students to add or take students out, and Teachers to assign who teaches the class."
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
          {
            header: 'Teachers',
            cell: (group) =>
              group.teachers.length > 0 ? (
                group.teachers.map((teacher) => teacher.fullName).join(', ')
              ) : (
                <span className="text-muted">Not assigned</span>
              ),
          },
        ]}
        rowActions={(group) => (
          <>
            <button type="button" onClick={() => setOpen({ id: group.id, kind: 'students' })} aria-label={`Manage students in ${group.name}`} className={smallButton}>
              <Users size={14} aria-hidden="true" /> Students
            </button>
            <button type="button" onClick={() => setOpen({ id: group.id, kind: 'teachers' })} aria-label={`Manage teachers of ${group.name}`} className={smallButton}>
              <Presentation size={14} aria-hidden="true" /> Teachers
            </button>
          </>
        )}
      />
      {selected && open && <ClassMembersPanel group={selected} kind={open.kind} readOnly={readOnly} onClose={() => setOpen(null)} />}
    </div>
  );
}

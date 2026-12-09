// Class list, with a window to manage each class's students.
import { Users } from 'lucide-react';
import { useState } from 'react';
import { useClasses } from '../../api/queries';
import { ResourceSection } from '../../components/ResourceSection';
import { smallButton } from '../../components/styles';
import { classSchema } from '../../contracts';
import { ClassStudentsPanel } from './ClassStudentsPanel';
import { useCanWrite, useYearOptions } from './hooks';

export function ClassesPage() {
  const years = useYearOptions();
  const readOnly = !useCanWrite();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data } = useClasses();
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

// Academic years, terms and subjects of the academy.
import { ResourceSection, type Field } from '../../components/ResourceSection';
import { academicYearSchema, subjectSchema, termSchema } from '../../contracts';
import { formatDate } from './format';
import { useCanWrite, useYearOptions } from './hooks';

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

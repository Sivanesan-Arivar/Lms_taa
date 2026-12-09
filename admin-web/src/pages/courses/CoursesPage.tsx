// Course list page: add, edit and open courses.
import { FileText } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useSubjects } from '../../api/queries';
import { ResourceSection } from '../../components/ResourceSection';
import { smallButton } from '../../components/styles';
import { courseSchema } from '../../contracts';
import { StatusBadge } from './StatusBadge';

export function CoursesPage() {
  const navigate = useNavigate();
  const { data: subjects } = useSubjects();
  const subjectOptions = [
    { value: '', label: 'No subject' },
    ...(subjects?.rows ?? []).map((subject) => ({ value: subject.id, label: subject.name })),
  ];

  return (
    <ResourceSection
      title="Courses"
      description="Build a course, add its lessons and files, assign it to classes, then publish it."
      path="/courses"
      schema={courseSchema}
      queryKey={['courses']}
      addLabel="Add course"
      createLabel="Create and add lessons"
      onCreated={(id) => navigate(`/courses/${id}`)}
      emptyMessage="No courses yet. Add one to start building lessons."
      fields={[
        { name: 'title', label: 'Title' },
        { name: 'subjectId', label: 'Subject', type: 'select', options: subjectOptions, optional: true },
        { name: 'description', label: 'Short description', optional: true },
      ]}
      toForm={(course) => ({
        title: course.title,
        subjectId: course.subject?.id ?? '',
        description: course.description,
      })}
      toBody={(values) => ({
        title: values.title,
        description: values.description ?? '',
        subjectId: values.subjectId ?? null,
      })}
      columns={[
        {
          header: 'Course',
          cell: (course) => (
            <Link to={`/courses/${course.id}`} className="font-medium text-primary-strong hover:underline">
              {course.title}
            </Link>
          ),
        },
        { header: 'Subject', cell: (course) => course.subject?.name ?? '—' },
        { header: 'Classes', cell: (course) => course.classes.map((group) => group.name).join(', ') || '—' },
        { header: 'Lessons', cell: (course) => course.lessonCount },
        { header: 'Status', cell: (course) => <StatusBadge status={course.status} /> },
      ]}
      rowActions={(course) => (
        <Link to={`/courses/${course.id}`} className={smallButton}>
          <FileText size={14} aria-hidden="true" /> Lessons
        </Link>
      )}
    />
  );
}

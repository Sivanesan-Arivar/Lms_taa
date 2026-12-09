// Assessment list page: create assessments and open one to edit it.
import { ClipboardCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Pill } from '../../components/Pill';
import { ResourceSection } from '../../components/ResourceSection';
import { smallButton } from '../../components/styles';
import { assessmentSchema } from '../../contracts';
import { formatWhen, fromLocalInput, toLocalInput } from '../../lib/dates';

export function AssessmentsPage() {
  const navigate = useNavigate();
  return (
    <ResourceSection
      title="Assessments"
      description="Timed quizzes and examinations. Create one, add questions and classes, then publish it."
      path="/assessments"
      schema={assessmentSchema}
      queryKey={['assessments']}
      addLabel="Add assessment"
      createLabel="Create and add questions"
      onCreated={(id) => navigate(`/assessments/${id}`)}
      emptyMessage="No assessments yet."
      fields={[
        { name: 'title', label: 'Title' },
        { name: 'durationMinutes', label: 'Time allowed (minutes)', type: 'number' },
        { name: 'opensAt', label: 'Opens', type: 'datetime-local', optional: true, hint: 'Leave empty to open at once.' },
        { name: 'closesAt', label: 'Closes', type: 'datetime-local', optional: true, hint: 'Leave empty for no closing time.' },
      ]}
      toForm={(assessment) => ({
        title: assessment.title,
        durationMinutes: String(assessment.durationMinutes),
        opensAt: toLocalInput(assessment.opensAt),
        closesAt: toLocalInput(assessment.closesAt),
      })}
      toBody={(values) => ({
        title: values.title,
        durationMinutes: Number(values.durationMinutes),
        opensAt: fromLocalInput(values.opensAt),
        closesAt: fromLocalInput(values.closesAt),
      })}
      columns={[
        {
          header: 'Assessment',
          cell: (assessment) => (
            <Link to={`/assessments/${assessment.id}`} className="font-medium text-primary-strong hover:underline">
              {assessment.title}
            </Link>
          ),
        },
        { header: 'Questions', cell: (assessment) => `${assessment.questionCount} (${assessment.totalPoints} pts)` },
        { header: 'Time', cell: (assessment) => `${assessment.durationMinutes} min` },
        { header: 'Opens', cell: (assessment) => formatWhen(assessment.opensAt) },
        { header: 'Taken', cell: (assessment) => assessment.attemptCount },
        {
          header: 'Status',
          cell: (assessment) =>
            assessment.status === 'PUBLISHED' ? <Pill tone="good">Published</Pill> : <Pill tone="quiet">Draft</Pill>,
        },
      ]}
      rowActions={(assessment) => (
        <Link to={`/assessments/${assessment.id}`} className={smallButton}>
          <ClipboardCheck size={14} aria-hidden="true" /> Open
        </Link>
      )}
    />
  );
}

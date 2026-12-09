// The "Exams & quizzes" list page.
import { FileCheck2 } from 'lucide-react';
import { EmptyState, Failed, Loading } from '../../components/Status';
import { errorText } from '../../lib/errors';
import { AssessmentCard } from './AssessmentCard';
import { useMyAssessments, useStartAssessment } from './queries';

export function AssessmentsPage() {
  const { data, isPending, isError } = useMyAssessments();
  const start = useStartAssessment();

  if (isPending) return <Loading />;
  if (isError) return <Failed>Your assessments could not be loaded. Try again shortly.</Failed>;
  const items = data.data;
  if (items.length === 0) {
    return (
      <EmptyState icon={FileCheck2} title="Nothing to sit yet">
        Quizzes and examinations appear here when your teachers publish them for your class.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      {start.isError && <Failed>{errorText(start.error)}</Failed>}
      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <AssessmentCard key={item.id} item={item} starting={start.isPending} onStart={start.mutate} />
        ))}
      </ul>
    </div>
  );
}

// The student's assignments page.
import { ClipboardList } from 'lucide-react';
import { EmptyState, Failed, Loading } from '../../components/Status';
import { AssignmentCard } from './AssignmentCard';
import { useMyAssignments } from './queries';

export function AssignmentsPage() {
  const { data, isPending, isError } = useMyAssignments();
  if (isPending) return <Loading />;
  if (isError) return <Failed>Your assignments could not be loaded. Try again shortly.</Failed>;
  if (data.data.length === 0) {
    return (
      <EmptyState icon={ClipboardList} title="No assignments yet">
        Work appears here when your teachers publish it for your class.
      </EmptyState>
    );
  }
  return (
    <ul className="grid items-start gap-5 xl:grid-cols-2">
      {data.data.map((item) => (
        <AssignmentCard key={item.id} item={item} />
      ))}
    </ul>
  );
}

// The student's attendance page.
import { Failed, Loading } from '../../components/Status';
import { AttendanceView } from './AttendanceView';
import { useMyAttendance } from './queries';

export function AttendancePage() {
  const { data, isPending, isError } = useMyAttendance();
  if (isPending) return <Loading />;
  if (isError) return <Failed>Your attendance could not be loaded. Try again shortly.</Failed>;
  return <AttendanceView overview={data.data} />;
}

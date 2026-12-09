// One student's attendance record, shared by the student, guardian and report endpoints.
import type { AttendanceOverview } from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { fromDate } from '../shared/format.js';

export async function attendanceOverviewFor(db: TenantClient, studentMembershipId: string): Promise<AttendanceOverview> {
  const rows = await db.attendanceRecord.findMany({
    where: { studentMembershipId },
    orderBy: { session: { date: 'desc' } },
    take: 400,
    include: { session: { include: { classGroup: true } } },
  });
  const count = (status: string) => rows.filter((row) => row.status === status).length;
  return {
    summary: {
      present: count('PRESENT'),
      absent: count('ABSENT'),
      late: count('LATE'),
      excused: count('EXCUSED'),
      total: rows.length,
    },
    records: rows.map((row) => ({
      date: fromDate(row.session.date),
      className: row.session.classGroup.name,
      status: row.status,
      note: row.note,
    })),
  };
}

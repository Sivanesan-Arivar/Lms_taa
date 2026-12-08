import { ExportButton } from '../components/ExportButton';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  CalendarCheck,
  FileCheck2,
  GraduationCap,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiGet } from '../api/client';
import { listAll } from '../api/resources';
import { academyStatsResponseSchema, classReportResponseSchema, classSchema } from '../contracts';

const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

const percent = (value: number | null) => (value === null ? '—' : `${value}%`);

function Tile({ icon: Icon, label, value, to }: { icon: LucideIcon; label: string; value: string | number; to?: string }) {
  const body = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
        <Icon size={20} aria-hidden="true" />
      </span>
      <span>
        <span className="block text-xl font-semibold text-ink">{value}</span>
        <span className="block text-xs text-muted">{label}</span>
      </span>
    </>
  );
  const className = 'flex items-center gap-3 rounded-2xl border border-line bg-white p-4';
  return to ? (
    <Link to={to} className={`${className} hover:border-primary`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** The academy at a glance. Shared by the dashboard and the reports page. */
export function AcademyStatsTiles() {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['reports', 'summary'],
    queryFn: ({ signal }) => apiGet('/reports/summary', academyStatsResponseSchema, { signal }),
    retry: false,
  });
  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {errorText(error)}
      </p>
    );
  }
  const stats = data.data;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Academy at a glance">
      <Tile icon={Users} label="Active students" value={stats.students} />
      <Tile icon={UserRound} label="Teachers" value={stats.teachers} />
      <Tile icon={UsersRound} label="Guardians" value={stats.guardians} />
      <Tile icon={GraduationCap} label="Classes" value={stats.classes} to="/classes" />
      <Tile icon={BookOpen} label="Published courses" value={stats.publishedCourses} to="/courses" />
      <Tile icon={FileCheck2} label="Published assessments" value={stats.publishedAssessments} to="/assessments" />
      <Tile icon={Award} label="Pieces of work to mark" value={stats.toMark} to="/grading" />
      <Tile icon={CalendarCheck} label="Attendance, last 30 days" value={percent(stats.attendanceRate)} to="/attendance" />
    </div>
  );
}

function ClassReportTable({ classId }: { classId: string }) {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['reports', 'class', classId],
    queryFn: ({ signal }) => apiGet(`/reports/classes/${classId}`, classReportResponseSchema, { signal }),
    retry: false,
  });
  if (isPending) return <p className="px-5 py-10 text-center text-sm text-muted">Loading…</p>;
  if (isError) {
    return (
      <p role="alert" className="px-5 py-10 text-center text-sm text-danger">
        {errorText(error)}
      </p>
    );
  }
  const { rows } = data.data;
  if (rows.length === 0) {
    return <p className="px-5 py-10 text-center text-sm text-muted">This class has no students yet.</p>;
  }
  const th = 'px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted';
  const td = 'px-5 py-3 text-sm text-ink';
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[42rem] border-collapse">
        <thead>
          <tr className="border-y border-line bg-canvas">
            <th scope="col" className={th}>Student</th>
            <th scope="col" className={th}>Attendance</th>
            <th scope="col" className={th}>Absent / late</th>
            <th scope="col" className={th}>Assessments</th>
            <th scope="col" className={th}>Assignments</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.student.membershipId}>
              <th scope="row" className={`${td} text-left font-medium`}>
                {row.student.fullName}
                <span className="block text-xs font-normal text-muted">{row.student.email}</span>
              </th>
              <td className={td}>
                {percent(row.attendance.rate)}
                <span className="block text-xs text-muted">{row.attendance.total} days marked</span>
              </td>
              <td className={td}>
                {row.attendance.absent} / {row.attendance.late}
              </td>
              <td className={td}>
                {percent(row.assessments.averagePercent)}
                <span className="block text-xs text-muted">
                  {row.assessments.taken} taken, {row.assessments.marked} marked
                </span>
              </td>
              <td className={td}>
                {percent(row.assignments.averagePercent)}
                <span className="block text-xs text-muted">
                  {row.assignments.submitted} handed in, {row.assignments.marked} marked
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReportsPage() {
  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: ({ signal }) => listAll('/classes', classSchema, signal),
    retry: false,
  });
  const [chosen, setChosen] = useState('');
  const classId = chosen || classes.data?.rows[0]?.id || '';

  return (
    <div className="space-y-5">
      <AcademyStatsTiles />

      <section className="rounded-2xl border border-line bg-white" aria-labelledby="class-report">
        <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-5">
          <div>
            <h2 id="class-report" className="text-base font-semibold text-ink">
              Class report
            </h2>
            <p className="mt-1 text-sm text-muted">
              Attendance and average marks for each student of a class. Averages count marked work only.
            </p>
          </div>
          <label className="text-xs font-medium text-muted">
            Class
            <select
              value={classId}
              onChange={(event) => setChosen(event.target.value)}
              className="mt-1 block rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
            >
              {(classes.data?.rows ?? []).map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} · {group.academicYearName}
                </option>
              ))}
            </select>
          </label>
        </div>
        {classes.data && classes.data.rows.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-muted">Create a class first, under Classes.</p>
        )}
        {classId !== '' && (
          <div className="flex justify-end px-5 pt-3">
            <ExportButton
              fileName="class-report"
              load={async () => {
                const report = (await apiGet(`/reports/classes/${classId}`, classReportResponseSchema)).data;
                return [
                  ['Student', 'Email', 'Attendance %', 'Present', 'Absent', 'Late', 'Excused', 'Tests taken', 'Test average %', 'Homework handed in', 'Homework average %'],
                  ...report.rows.map((row) => [
                    row.student.fullName,
                    row.student.email,
                    row.attendance.rate,
                    row.attendance.present,
                    row.attendance.absent,
                    row.attendance.late,
                    row.attendance.excused,
                    row.assessments.taken,
                    row.assessments.averagePercent,
                    row.assignments.submitted,
                    row.assignments.averagePercent,
                  ]),
                ];
              }}
            />
          </div>
        )}
        {classId !== '' && <ClassReportTable classId={classId} />}
      </section>
    </div>
  );
}

// Attendance page: choose a class and a day, then take its register.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { apiGet } from '../../api/client';
import { useClasses } from '../../api/queries';
import { card, inlineInputClass as inputClass } from '../../components/styles';
import { attendanceRegisterResponseSchema } from '../../contracts';
import { localToday } from '../../lib/dates';
import { errorText } from '../../lib/errors';
import { Register } from './Register';

export function AttendancePage() {
  const classes = useClasses();
  const [chosenClass, setChosenClass] = useState('');
  const [date, setDate] = useState(localToday);
  const classId = chosenClass || classes.data?.rows[0]?.id || '';

  const register = useQuery({
    queryKey: ['attendance', classId, date],
    queryFn: ({ signal }) =>
      apiGet(`/classes/${classId}/attendance?date=${date}`, attendanceRegisterResponseSchema, { signal }),
    enabled: classId !== '' && date !== '',
    retry: false,
    // Never start the form from a remembered copy of the register.
    gcTime: 0,
  });

  return (
    <section className={card} aria-labelledby="attendance-title">
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-5">
        <div>
          <h2 id="attendance-title" className="text-base font-semibold text-ink">
            Attendance
          </h2>
          <p className="mt-1 text-sm text-muted">Take the register of one class for one day.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="text-xs font-medium text-muted">
            Class
            <select
              value={classId}
              onChange={(event) => setChosenClass(event.target.value)}
              className={`${inputClass} mt-1 block`}
            >
              {(classes.data?.rows ?? []).map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} · {group.academicYearName}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-muted">
            Day
            <input
              type="date"
              value={date}
              max={localToday()}
              onChange={(event) => setDate(event.target.value)}
              className={`${inputClass} mt-1 block`}
            />
          </label>
        </div>
      </div>

      <div className="mt-4 border-t border-line">
        {classes.isPending && <p className="px-5 py-10 text-center text-sm text-muted">Loading…</p>}
        {classes.isError && (
          <p role="alert" className="px-5 py-10 text-center text-sm text-danger">
            {errorText(classes.error)}
          </p>
        )}
        {classes.data && classes.data.rows.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-muted">Create a class first, under Classes.</p>
        )}
        {classId !== '' && register.isPending && <p className="px-5 py-10 text-center text-sm text-muted">Loading…</p>}
        {register.isError && (
          <p role="alert" className="px-5 py-10 text-center text-sm text-danger">
            {errorText(register.error)}
          </p>
        )}
        {register.data && (
          <Register key={`${classId}:${date}`} classId={classId} register={register.data.data} />
        )}
      </div>
    </section>
  );
}

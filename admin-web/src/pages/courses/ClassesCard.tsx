// Course editor card for choosing which classes take the course.
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiSend } from '../../api/client';
import { useClasses } from '../../api/queries';
import { card, primaryButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { type CourseDetail } from '../../contracts';
import { errorText } from '../../lib/errors';
import { useCourseActions } from './hooks';

export function ClassesCard({ course }: { course: CourseDetail }) {
  const refresh = useCourseActions(course.id);
  const { data } = useClasses();
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(course.classes.map((group) => group.id)));
  const save = useMutation({
    mutationFn: () => apiSend('PATCH', `/courses/${course.id}`, { classIds: [...chosen] }),
    onSuccess: () => {
      showToast('Classes saved');
      return refresh();
    },
  });
  const saved = new Set(course.classes.map((group) => group.id));
  const changed = saved.size !== chosen.size || [...chosen].some((id) => !saved.has(id));

  return (
    <section className={`${card} p-5`} aria-labelledby="course-classes">
      <h2 id="course-classes" className="text-base font-semibold text-ink">
        Classes taking this course
      </h2>
      <p className="mt-1 text-sm text-muted">Students of the ticked classes see the course once it is published.</p>
      {data?.rows.length === 0 && (
        <p className="mt-3 text-sm text-muted">
          No classes exist yet. Create one under <Link to="/classes" className="text-primary-strong underline">Classes</Link>.
        </p>
      )}
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {data?.rows.map((group) => (
          <li key={group.id}>
            <label className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={chosen.has(group.id)}
                onChange={(event) => {
                  const next = new Set(chosen);
                  if (event.target.checked) next.add(group.id);
                  else next.delete(group.id);
                  setChosen(next);
                }}
              />
              <span>
                {group.name} <span className="text-muted">· {group.academicYearName}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {save.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      <button
        type="button"
        disabled={!changed || save.isPending}
        onClick={() => save.mutate()}
        className={`mt-4 ${primaryButton}`}
      >
        {save.isPending ? 'Saving…' : 'Save classes'}
      </button>
    </section>
  );
}

// Assessment editor panel: tick the classes that sit the assessment.
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { apiSend } from '../../api/client';
import { useClasses } from '../../api/queries';
import { primaryButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { type AssessmentDetail } from '../../contracts';
import { errorText } from '../../lib/errors';
import { useAssessmentRefresh } from './hooks';

export function ClassPicker({ assessment }: { assessment: AssessmentDetail }) {
  const refresh = useAssessmentRefresh(assessment.id);
  const { data } = useClasses();
  const saved = assessment.classes.map((group) => group.id);
  const [chosen, setChosen] = useState<string[]>(saved);
  const save = useMutation({
    mutationFn: () => apiSend('PATCH', `/assessments/${assessment.id}`, { classIds: chosen }),
    onSuccess: () => {
      showToast('Classes saved');
      return refresh();
    },
  });
  const changed = chosen.length !== saved.length || chosen.some((id) => !saved.includes(id));

  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="assessment-classes">
      <h2 id="assessment-classes" className="text-base font-semibold text-ink">
        Classes sitting this assessment
      </h2>
      {data?.rows.length === 0 && <p className="mt-3 text-sm text-muted">No classes exist yet.</p>}
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {data?.rows.map((group) => (
          <li key={group.id}>
            <label className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={chosen.includes(group.id)}
                onChange={(event) =>
                  setChosen(event.target.checked ? [...chosen, group.id] : chosen.filter((id) => id !== group.id))
                }
              />
              {group.name} <span className="text-muted">· {group.academicYearName}</span>
            </label>
          </li>
        ))}
      </ul>
      {save.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      <button type="button" disabled={!changed || save.isPending} onClick={() => save.mutate()} className={`${primaryButton} mt-4`}>
        {save.isPending ? 'Saving…' : 'Save classes'}
      </button>
    </section>
  );
}

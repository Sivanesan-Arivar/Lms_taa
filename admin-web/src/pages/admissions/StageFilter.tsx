// Row of stage buttons with their counts, used to filter the applications list.
import { ADMISSION_STATUSES, admissionStatusLabels, type AdmissionStatus } from '../../contracts';

export function StageFilter(props: {
  counts: Record<AdmissionStatus, number> | undefined;
  total: number | null;
  status: AdmissionStatus | null;
  onChoose: (stage: AdmissionStatus | null) => void;
}) {
  const { counts, total, status, onChoose } = props;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7" role="group" aria-label="Stages">
      {[null, ...ADMISSION_STATUSES].map((stage) => {
        const value = stage ? counts?.[stage] : total;
        const active = status === stage;
        return (
          <button
            key={stage ?? 'all'}
            type="button"
            aria-pressed={active}
            onClick={() => onChoose(stage)}
            className={`rounded-2xl border p-4 text-left transition-colors ${
              active ? 'border-primary bg-primary text-white' : 'border-line bg-white hover:border-primary'
            }`}
          >
            <span className="block text-2xl font-semibold">{value ?? '–'}</span>
            <span className={`mt-0.5 block text-xs ${active ? 'text-white' : 'text-muted'}`}>
              {stage ? admissionStatusLabels[stage] : 'All applications'}
            </span>
          </button>
        );
      })}
    </div>
  );
}

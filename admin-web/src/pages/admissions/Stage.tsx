// Admission stage badge, plus the stages staff can choose by hand.
import { admissionStatusLabels, type AdmissionStatus } from '../../contracts';

/** Stages staff can move an application to by hand. Admitted is reached by admitting. */
export const MANUAL_STAGES: AdmissionStatus[] = ['NEW', 'CONTACTED', 'ASSESSMENT', 'NOT_ADMITTED', 'WITHDRAWN'];

const stageTone: Record<AdmissionStatus, string> = {
  NEW: 'bg-primary-soft text-primary-strong',
  CONTACTED: 'bg-[#fff3dc] text-[#b45309]',
  ASSESSMENT: 'bg-[#f1eaff] text-[#6d28d9]',
  ADMITTED: 'bg-success-soft text-success',
  NOT_ADMITTED: 'bg-danger-soft text-danger',
  WITHDRAWN: 'bg-canvas text-muted',
};

export function Stage({ status }: { status: AdmissionStatus }) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${stageTone[status]}`}>
      {admissionStatusLabels[status]}
    </span>
  );
}

// "Admit student" dialog: creates the student's account from an application.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GraduationCap } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiSend } from '../../api/client';
import { useClasses } from '../../api/queries';
import { Modal, ModalActions } from '../../components/Modal';
import { inputClass, primaryIconButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { PASSWORD_MIN_LENGTH, admissionDetailResponseSchema, type AdmissionDetail } from '../../contracts';
import { errorText } from '../../lib/errors';

/** Creating the student's account, linked to the parent, optionally in a class. */
export function AdmitForm({ application, onClose }: { application: AdmissionDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  const classes = useClasses();
  const [values, setValues] = useState({ studentName: application.studentName, email: '', password: '', classId: '', relationship: 'Parent' });
  const admit = useMutation({
    mutationFn: () =>
      apiSend(
        'POST',
        `/admissions/${application.id}/admit`,
        { ...values, classId: values.classId || undefined },
        admissionDetailResponseSchema,
      ),
    onSuccess: async (result) => {
      queryClient.setQueryData(['admission', application.id], result);
      showToast(`${values.studentName} admitted. They can now sign in with Student Login.`);
      onClose();
      await queryClient.invalidateQueries({ queryKey: ['admissions'] });
    },
  });
  const set = (key: keyof typeof values, value: string) => setValues((current) => ({ ...current, [key]: value }));

  return (
    <Modal
      title="Admit student"
      description={`Creates ${application.studentName}'s Student Login and links it to ${application.parentName}.`}
      onClose={onClose}
      busy={admit.isPending}
      size="lg"
    >
      <form
        aria-label="Admit student"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          admit.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-ink">
            Student's full name
            <input required maxLength={120} value={values.studentName} onChange={(e) => set('studentName', e.target.value)} className={inputClass} />
          </label>
          <label className="block text-sm font-medium text-ink">
            Student's email (their sign-in)
            <input required type="email" autoComplete="off" value={values.email} onChange={(e) => set('email', e.target.value)} className={inputClass} />
          </label>
          <label className="block text-sm font-medium text-ink">
            Initial password
            <input
              required
              type="password"
              autoComplete="new-password"
              minLength={PASSWORD_MIN_LENGTH}
              value={values.password}
              onChange={(e) => set('password', e.target.value)}
              className={inputClass}
            />
            <span className="mt-1 block text-xs font-normal text-muted">At least {PASSWORD_MIN_LENGTH} characters. Share it with the student.</span>
          </label>
          <label className="block text-sm font-medium text-ink">
            Class <span className="font-normal text-muted">(optional)</span>
            <select value={values.classId} onChange={(e) => set('classId', e.target.value)} className={inputClass}>
              <option value="">Not yet</option>
              {(classes.data?.rows ?? []).map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} · {group.academicYearName}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-ink">
            Parent's relationship to the student
            <input required maxLength={40} value={values.relationship} onChange={(e) => set('relationship', e.target.value)} className={inputClass} />
          </label>
        </div>
        {admit.isError && (
          <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {errorText(admit.error)}
          </p>
        )}
        <ModalActions>
          <button type="button" onClick={onClose} disabled={admit.isPending} className={smallButton}>
            Cancel
          </button>
          <button type="submit" disabled={admit.isPending} className={primaryIconButton}>
            <GraduationCap size={16} aria-hidden="true" /> {admit.isPending ? 'Admitting…' : 'Admit and create account'}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}

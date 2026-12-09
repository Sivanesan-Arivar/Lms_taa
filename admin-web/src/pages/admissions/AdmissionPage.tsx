// One application: contact the family, move it through the stages, follow up, take notes and admit.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Mail, Phone, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError, apiSend } from '../../api/client';
import { BackLink } from '../../components/BackLink';
import { card, inputClass, primaryIconButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import {
  admissionDetailResponseSchema,
  admissionStatusLabels,
  type AdmissionDetail,
  type AdmissionStatus,
} from '../../contracts';
import { errorText } from '../../lib/errors';
import { AdmitForm } from './AdmitForm';
import { ApplicationDetails } from './ApplicationDetails';
import { ApplicationHistory } from './ApplicationHistory';
import { formatDay, telHref } from './format';
import { useApplication } from './hooks';
import { MANUAL_STAGES, Stage } from './Stage';

export function AdmissionPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const application = useApplication(id);
  const [followUp, setFollowUp] = useState<string | null>(null);
  const [admitting, setAdmitting] = useState(false);

  const saved = async (result: { data: AdmissionDetail }) => {
    queryClient.setQueryData(['admission', id], result);
    await queryClient.invalidateQueries({ queryKey: ['admissions'] });
  };
  const update = useMutation({
    mutationFn: (body: { status?: AdmissionStatus; nextFollowUpOn?: string | null }) =>
      apiSend('PATCH', `/admissions/${id}`, body, admissionDetailResponseSchema),
    onSuccess: async (result, body) => {
      await saved(result);
      setFollowUp(null);
      showToast(body.status ? `Moved to ${admissionStatusLabels[body.status]}` : 'Follow-up date saved');
    },
  });

  if (application.isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (application.isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {application.error instanceof ApiError && application.error.status === 404
          ? 'This application was not found.'
          : errorText(application.error)}
      </p>
    );
  }
  const item = application.data.data;
  const admitted = item.status === 'ADMITTED';
  const followUpValue = followUp ?? item.nextFollowUpOn ?? '';

  return (
    <div className="space-y-5">
      <BackLink to="/admissions">All applications</BackLink>

      <section className={`${card} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-ink">{item.studentName}</h2>
              <Stage status={item.status} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {item.programme} · {item.grade} · applied {formatDay(item.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={telHref(item.phone)} className={smallButton}>
              <Phone size={14} aria-hidden="true" /> Call {item.parentName.split(' ')[0]}
            </a>
            <a href={`mailto:${item.email}`} className={smallButton}>
              <Mail size={14} aria-hidden="true" /> Email
            </a>
            {!admitted && (
              <button type="button" onClick={() => setAdmitting(true)} className={primaryIconButton}>
                <UserPlus size={16} aria-hidden="true" /> Admit student
              </button>
            )}
          </div>
        </div>

        {!admitted && (
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Move to stage</p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Move to stage">
              {MANUAL_STAGES.map((stage) => (
                <button
                  key={stage}
                  type="button"
                  aria-pressed={item.status === stage}
                  disabled={update.isPending || item.status === stage}
                  onClick={() => update.mutate({ status: stage })}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${
                    item.status === stage
                      ? 'border-primary bg-primary text-white'
                      : 'border-line bg-white text-ink hover:border-primary hover:bg-primary-soft'
                  }`}
                >
                  {admissionStatusLabels[stage]}
                </button>
              ))}
            </div>
          </div>
        )}
        {update.isError && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {errorText(update.error)}
          </p>
        )}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-5">
          <ApplicationDetails item={item} />
        </div>

        <div className="space-y-5">
          {!admitted && (
            <section className={`${card} p-5`} aria-labelledby="follow-up">
              <h3 id="follow-up" className="flex items-center gap-2 text-base font-semibold text-ink">
                <CalendarClock size={18} aria-hidden="true" className="text-primary" /> Follow up
              </h3>
              <form
                className="mt-3 flex flex-wrap items-end gap-2"
                onSubmit={(event: FormEvent) => {
                  event.preventDefault();
                  update.mutate({ nextFollowUpOn: followUpValue || null });
                }}
              >
                <label className="block flex-1 text-sm font-medium text-ink">
                  Next follow-up
                  <input type="date" value={followUpValue} onChange={(e) => setFollowUp(e.target.value)} className={inputClass} />
                </label>
                <button type="submit" disabled={update.isPending || followUpValue === (item.nextFollowUpOn ?? '')} className={primaryIconButton}>
                  Save
                </button>
              </form>
            </section>
          )}

          <ApplicationHistory id={id} item={item} onSaved={saved} />
        </div>
      </div>

      {admitting && <AdmitForm application={item} onClose={() => setAdmitting(false)} />}
    </div>
  );
}

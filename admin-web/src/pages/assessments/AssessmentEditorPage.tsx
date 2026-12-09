// One assessment: publish it, choose its questions and classes, and see results.
import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { ApiError, apiGet, apiSend } from '../../api/client';
import { BackLink } from '../../components/BackLink';
import { Pill } from '../../components/Pill';
import { SetupSteps } from '../../components/SetupSteps';
import { primaryButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { assessmentDetailResponseSchema } from '../../contracts';
import { formatWhen } from '../../lib/dates';
import { errorText } from '../../lib/errors';
import { AttemptList } from './AttemptList';
import { ClassPicker } from './ClassPicker';
import { useAssessmentRefresh } from './hooks';
import { QuestionPicker } from './QuestionPicker';
import { ResultsPanel } from './ResultsPanel';

export function AssessmentEditorPage() {
  const { id = '' } = useParams();
  const refresh = useAssessmentRefresh(id);
  const { data, isPending, error } = useQuery({
    queryKey: ['assessment', id],
    queryFn: ({ signal }) => apiGet(`/assessments/${id}`, assessmentDetailResponseSchema, { signal }),
    retry: false,
  });
  const publish = useMutation({
    mutationFn: (status: 'DRAFT' | 'PUBLISHED') => apiSend('PATCH', `/assessments/${id}`, { status }).then(() => status),
    onSuccess: (status) => {
      showToast(
        status === 'PUBLISHED'
          ? 'Published. Students of the ticked classes can take it now.'
          : 'Unpublished. Students no longer see it.',
      );
      return refresh();
    },
  });

  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (error || !data) {
    return (
      <div className="space-y-4">
        <BackLink to="/assessments">All assessments</BackLink>
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error instanceof ApiError && error.status === 404 ? 'This assessment does not exist.' : errorText(error)}
        </p>
      </div>
    );
  }
  const assessment = data.data;
  const published = assessment.status === 'PUBLISHED';

  return (
    <div className="space-y-6">
      <BackLink to="/assessments">All assessments</BackLink>
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-white p-5">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold text-ink">{assessment.title}</h2>
            {published ? <Pill tone="good">Published</Pill> : <Pill tone="quiet">Draft</Pill>}
          </div>
          <p className="mt-1 text-sm text-muted">
            {assessment.durationMinutes} minutes · opens {formatWhen(assessment.opensAt)} · closes{' '}
            {formatWhen(assessment.closesAt)}
          </p>
          {publish.isError && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {errorText(publish.error)}
            </p>
          )}
        </div>
        {!(published && assessment.attemptCount > 0) && (
          <button
            type="button"
            disabled={publish.isPending}
            onClick={() => publish.mutate(published ? 'DRAFT' : 'PUBLISHED')}
            className={published ? smallButton : primaryButton}
          >
            {published ? 'Unpublish' : 'Publish to students'}
          </button>
        )}
      </section>

      <SetupSteps
        title="To give this assessment to students"
        steps={[
          { label: 'Add questions', done: assessment.questions.length > 0 },
          { label: 'Tick the classes', done: assessment.classes.length > 0 },
          { label: 'Publish', done: published },
        ]}
      />

      <QuestionPicker assessment={assessment} />
      <ClassPicker key={assessment.classes.map((group) => group.id).join()} assessment={assessment} />
      <ResultsPanel assessmentId={assessment.id} />
      <AttemptList assessmentId={assessment.id} />
    </div>
  );
}

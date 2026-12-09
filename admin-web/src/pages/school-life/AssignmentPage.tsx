// One assignment's page: its classes, publish state, pictures and the work handed in.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router-dom';
import { apiGet, apiSend } from '../../api/client';
import { useClasses } from '../../api/queries';
import { BackLink } from '../../components/BackLink';
import { Pill } from '../../components/Pill';
import { card, primaryButton } from '../../components/styles';
import { assignmentResponseSchema, submissionListResponseSchema } from '../../contracts';
import { formatWhen } from '../../lib/dates';
import { errorText } from '../../lib/errors';
import { AssignmentImages } from './AssignmentImages';
import { SubmissionCard } from './SubmissionCard';

/** One assignment: who it is for, whether it is published, and the work handed in. */
export function AssignmentPage() {
  const { id = '' } = useParams();
  const [search] = useSearchParams();
  const markId = search.get('mark');
  const queryClient = useQueryClient();
  const classes = useClasses();
  const assignment = useQuery({
    queryKey: ['assignment', id],
    queryFn: ({ signal }) => apiGet(`/assignments/${id}`, assignmentResponseSchema, { signal }),
    retry: false,
  });
  const submissions = useQuery({
    queryKey: ['assignment', id, 'submissions'],
    queryFn: ({ signal }) => apiGet(`/assignments/${id}/submissions`, submissionListResponseSchema, { signal }),
    retry: false,
  });
  const update = useMutation({
    mutationFn: (body: object) => apiSend('PATCH', `/assignments/${id}`, body),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['assignment', id] }),
        queryClient.invalidateQueries({ queryKey: ['assignments'] }),
      ]),
  });

  const back = <BackLink to="/assignments">All assignments</BackLink>;
  if (assignment.isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (assignment.isError) {
    return (
      <div className="space-y-4">
        {back}
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(assignment.error)}
        </p>
      </div>
    );
  }

  const item = assignment.data.data;
  const chosen = new Set(item.classes.map((group) => group.id));
  const published = item.status === 'PUBLISHED';
  const toggleClass = (classId: string) => {
    const next = new Set(chosen);
    if (next.has(classId)) next.delete(classId);
    else next.add(classId);
    update.mutate({ classIds: [...next] });
  };
  const handedIn = submissions.data?.data ?? [];

  return (
    <div className="space-y-5">
      {back}
      <section className={`${card} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">{item.title}</h2>
            <p className="mt-1 text-sm text-muted">
              Due {formatWhen(item.dueAt)} · {item.maxPoints} points
            </p>
          </div>
          <div className="flex items-center gap-3">
            {published ? <Pill tone="good">Published</Pill> : <Pill tone="quiet">Draft</Pill>}
            <button
              type="button"
              disabled={update.isPending || (!published && chosen.size === 0)}
              onClick={() => update.mutate({ status: published ? 'DRAFT' : 'PUBLISHED' })}
              className={primaryButton}
            >
              {published ? 'Unpublish' : 'Publish'}
            </button>
          </div>
        </div>
        {item.instructions && <p className="mt-4 whitespace-pre-wrap text-sm text-ink">{item.instructions}</p>}
        <AssignmentImages assignmentId={item.id} images={item.images} />
        {!published && chosen.size === 0 && (
          <p className="mt-3 text-sm text-muted">Choose at least one class before publishing.</p>
        )}
        {update.isError && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {errorText(update.error)}
          </p>
        )}

        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-ink">Classes</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(classes.data?.rows ?? []).map((group) => (
              <label
                key={group.id}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                  chosen.has(group.id) ? 'border-primary bg-primary-soft text-primary-strong' : 'border-line text-ink'
                }`}
              >
                <input
                  type="checkbox"
                  checked={chosen.has(group.id)}
                  disabled={update.isPending}
                  onChange={() => toggleClass(group.id)}
                />
                {group.name}
              </label>
            ))}
            {classes.data?.rows.length === 0 && <p className="text-sm text-muted">No classes yet.</p>}
          </div>
        </fieldset>
      </section>

      <section className={card} aria-labelledby="handed-in">
        <h2 id="handed-in" className="px-5 pt-5 text-base font-semibold text-ink">
          Handed in ({handedIn.length})
        </h2>
        {submissions.isError && (
          <p role="alert" className="px-5 py-4 text-sm text-danger">
            {errorText(submissions.error)}
          </p>
        )}
        {submissions.data && handedIn.length === 0 && (
          <p className="px-5 py-8 text-center text-sm text-muted">No student has handed in work yet.</p>
        )}
        <ul className="mt-3 divide-y divide-line">
          {handedIn.map((submission) => (
            <SubmissionCard
              key={submission.id}
              submission={submission}
              maxPoints={item.maxPoints}
              assignmentId={id}
              autoOpen={submission.id === markId}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}

// Active/suspended badge and the button that switches a record between the two.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { updateResource } from '../../api/resources';
import { smallButton } from '../../components/styles';

export function StatusBadge({ status }: { status: 'ACTIVE' | 'SUSPENDED' }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        status === 'ACTIVE' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'
      }`}
    >
      {status === 'ACTIVE' ? 'Active' : 'Suspended'}
    </span>
  );
}

/** Suspend or reactivate one record through PATCH { status }. */
export function StatusToggle(props: {
  path: string;
  id: string;
  status: 'ACTIVE' | 'SUSPENDED';
  queryKey: readonly unknown[];
  label: string;
}) {
  const queryClient = useQueryClient();
  const next = props.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
  const toggle = useMutation({
    mutationFn: () => updateResource(props.path, props.id, { status: next }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: props.queryKey }),
  });
  return (
    <button
      type="button"
      disabled={toggle.isPending}
      onClick={() => toggle.mutate()}
      aria-label={`${next === 'SUSPENDED' ? 'Suspend' : 'Reactivate'} ${props.label}`}
      title={toggle.isError && toggle.error instanceof ApiError ? toggle.error.message : undefined}
      className={smallButton}
    >
      {next === 'SUSPENDED' ? 'Suspend' : 'Reactivate'}
    </button>
  );
}

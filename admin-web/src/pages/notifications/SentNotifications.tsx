// Notifications already sent, newest first, with how many recipients have read each.
import { useQuery } from '@tanstack/react-query';
import { listAll } from '../../api/resources';
import { card } from '../../components/styles';
import { sentNotificationSchema } from '../../contracts';
import { formatWhen } from '../../lib/dates';
import { errorText } from '../../lib/errors';

export function SentNotifications() {
  const list = useQuery({
    queryKey: ['sent-notifications'],
    queryFn: ({ signal }) => listAll('/notifications', sentNotificationSchema, signal),
    retry: false,
  });
  if (list.isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (list.isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {errorText(list.error)}
      </p>
    );
  }
  if (list.data.rows.length === 0) {
    return <p className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center text-sm text-muted">Nothing sent yet.</p>;
  }
  return (
    <ul className="space-y-3">
      {list.data.rows.map((item) => {
        const share = item.recipients === 0 ? 0 : Math.round((item.read / item.recipients) * 100);
        return (
          <li key={item.id} className={`${card} p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-ink">{item.title}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{item.body}</p>
                <p className="mt-2 text-xs text-muted">
                  {item.sentBy} · {formatWhen(item.createdAt)}
                </p>
              </div>
              <div className="w-40 shrink-0 text-right">
                <p className="text-xs text-muted">
                  Read by {item.read} of {item.recipients}
                </p>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-canvas" aria-hidden="true">
                  <div className="h-full bg-success" style={{ width: `${share}%` }} />
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

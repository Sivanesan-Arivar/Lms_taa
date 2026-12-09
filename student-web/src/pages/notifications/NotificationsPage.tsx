// The inbox of notifications teachers and staff have sent to this person.
import { Bell, CheckCheck, UserRound } from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '../../api/client';
import type { MyNotification } from '../../contracts';
import { sentAtText } from '../../lib/notifications';
import { useMarkRead, useMyNotifications } from './queries';

type Filter = 'all' | 'unread';

const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

function NotificationCard({ item, onRead }: { item: MyNotification; onRead: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const unread = item.readAt === null;

  const toggle = () => {
    setOpen((value) => !value);
    if (unread) onRead(item.id);
  };

  return (
    <li
      className={`rounded-2xl border bg-white p-4 sm:p-5 ${
        unread ? 'border-line border-l-4 border-l-primary' : 'border-line'
      }`}
    >
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-start gap-3 text-left">
        <span
          aria-hidden="true"
          className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${unread ? 'bg-primary' : 'bg-transparent'}`}
        />
        <span className="min-w-0 flex-1">
          <span className={`block text-ink ${unread ? 'font-semibold' : 'font-medium'}`}>
            {item.title}
            {unread && <span className="sr-only"> (unread)</span>}
          </span>
          <span className="mt-0.5 block text-xs text-muted">
            From {item.sentBy} · {sentAtText(item.createdAt)}
          </span>
        </span>
      </button>

      <div className="mt-2 pl-[1.375rem]">
        {item.about && (
          <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-strong">
            <UserRound size={12} aria-hidden="true" />
            About {item.about.fullName}
          </span>
        )}
        <p className={`whitespace-pre-wrap break-words text-sm text-ink ${open ? '' : 'line-clamp-2'}`}>{item.body}</p>
        {unread && (
          <button
            type="button"
            onClick={() => onRead(item.id)}
            className="mt-3 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft"
          >
            Mark as read
          </button>
        )}
      </div>
    </li>
  );
}

export function NotificationsPage() {
  const [filter, setFilter] = useState<Filter>('all');
  const notifications = useMyNotifications();
  const markRead = useMarkRead();

  const unread = notifications.data?.unread ?? 0;
  const items = (notifications.data?.items ?? []).filter((item) => filter === 'all' || item.readAt === null);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary p-5 text-white sm:p-6" aria-labelledby="notifications-title">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-white/75">Inbox</p>
            <h2 id="notifications-title" className="mt-1 text-2xl font-semibold">
              Connect
            </h2>
            <p className="mt-1 text-sm text-white/80">
              {unread > 0 ? `${unread} unread` : 'You are all caught up.'}
            </p>
          </div>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => markRead.mutate(undefined)}
              disabled={markRead.isPending}
              className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-primary-strong hover:bg-primary-soft disabled:opacity-60"
            >
              <CheckCheck size={16} aria-hidden="true" />
              Mark all as read
            </button>
          )}
        </div>
      </section>

      <div role="tablist" aria-label="Show" className="inline-flex rounded-lg border border-line bg-white p-1">
        {(['all', 'unread'] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            onClick={() => setFilter(value)}
            className={`rounded-md px-4 py-1.5 text-sm font-medium ${
              filter === value ? 'bg-primary text-white' : 'text-ink hover:bg-primary-soft'
            }`}
          >
            {value === 'all' ? 'All' : `Unread${unread > 0 ? ` (${unread})` : ''}`}
          </button>
        ))}
      </div>

      {markRead.isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(markRead.error)}
        </p>
      )}

      {notifications.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : notifications.isError ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(notifications.error)}
        </p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
            <Bell size={22} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-ink">
            {filter === 'unread' ? 'No unread messages' : 'No messages yet'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Messages from teachers and the academy will appear here.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <NotificationCard key={item.id} item={item} onRead={(id) => markRead.mutate(id)} />
          ))}
        </ul>
      )}
    </div>
  );
}

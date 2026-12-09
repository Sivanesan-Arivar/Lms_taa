// The bell in the top bar: opens the inbox and shows how many notifications are unread.
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { badgeText, bellLabel } from '../../lib/notifications';
import { useMyNotifications } from '../../pages/notifications/queries';

export function NotificationBell() {
  const { data } = useMyNotifications();
  const unread = data?.unread ?? 0;
  const badge = badgeText(unread);

  return (
    <Link
      to="/connect"
      aria-label={bellLabel(unread)}
      className="relative rounded-full p-2 text-ink hover:bg-primary-soft"
    >
      <Bell size={20} aria-hidden="true" />
      {badge && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white"
        >
          {badge}
        </span>
      )}
    </Link>
  );
}

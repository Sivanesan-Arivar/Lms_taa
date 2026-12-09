// Small helpers for the notification bell and inbox.

/** The text on the bell's badge: nothing at 0, the count up to 9, then "9+". */
export function badgeText(unread: number): string | null {
  if (unread <= 0) return null;
  return unread > 9 ? '9+' : String(unread);
}

/** What a screen reader hears for the bell. */
export function bellLabel(unread: number): string {
  return unread > 0 ? `Connect, ${unread} unread` : 'Connect';
}

/** When a notification was sent, as a short date and time. */
export const sentAtText = (iso: string): string =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

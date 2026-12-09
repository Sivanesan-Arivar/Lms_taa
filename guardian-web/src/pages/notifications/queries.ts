// The signed-in person's notification inbox, shared by the top-bar bell and the page.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiSend } from '../../api/client';
import { myNotificationsResponseSchema } from '../../contracts';

export const MY_NOTIFICATIONS_KEY = ['my-notifications'] as const;

/** Polled once a minute and whenever the window regains focus, so the badge stays current. */
export function useMyNotifications() {
  return useQuery({
    queryKey: MY_NOTIFICATIONS_KEY,
    queryFn: ({ signal }) => apiGet('/my/notifications', myNotificationsResponseSchema, { signal }),
    select: (response) => response.data,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

/** Marks one notification read (`id`), or all of them (no id). */
export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id?: string) =>
      apiSend('POST', id ? `/my/notifications/${encodeURIComponent(id)}/read` : '/my/notifications/read-all', undefined),
    onSettled: () => queryClient.invalidateQueries({ queryKey: MY_NOTIFICATIONS_KEY }),
  });
}

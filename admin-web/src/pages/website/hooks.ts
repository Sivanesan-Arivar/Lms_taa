// TanStack Query hooks for loading and publishing the public website content.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiSend } from '../../api/client';
import { showToast } from '../../components/Toaster';
import { siteContentResponseSchema, type SiteContent } from '../../contracts';

export function useSiteContent(enabled: boolean) {
  return useQuery({
    queryKey: ['site-content'],
    queryFn: async () => (await apiGet('/site/content', siteContentResponseSchema)).data,
    enabled,
  });
}

export function useSaveSiteContent(onSaved: (content: SiteContent) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (content: SiteContent) =>
      (await apiSend('PUT', '/site/content', content, siteContentResponseSchema)).data,
    onSuccess: (content) => {
      queryClient.setQueryData(['site-content'], content);
      onSaved(content);
      showToast('Website updated');
    },
  });
}

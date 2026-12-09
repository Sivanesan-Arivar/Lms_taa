// TanStack Query hooks for loading and publishing the public website content, and for the
// pictures uploaded for it.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiSend, apiUpload } from '../../api/client';
import { showToast } from '../../components/Toaster';
import {
  siteContentResponseSchema,
  siteImageListResponseSchema,
  siteImageResponseSchema,
  type SiteContent,
  type SiteImage,
} from '../../contracts';

/** The newest pictures, enough for the picker and the Pictures tab. */
const IMAGE_PAGE_SIZE = 100;

export function useSiteImages(enabled = true) {
  return useQuery({
    queryKey: ['site-images'],
    queryFn: async () => (await apiGet(`/site/images?pageSize=${IMAGE_PAGE_SIZE}`, siteImageListResponseSchema)).data,
    enabled,
  });
}

/** Uploads one picture and returns it with its public address. */
export function useUploadSiteImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File): Promise<SiteImage> => (await apiUpload('/site/images', file, siteImageResponseSchema)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['site-images'] }),
  });
}

export function useDeleteSiteImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiSend('DELETE', `/site/images/${id}`, undefined),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['site-images'] }),
  });
}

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

// TanStack Query hook for loading one admission application.
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../api/client';
import { admissionDetailResponseSchema } from '../../contracts';

export function useApplication(id: string) {
  return useQuery({
    queryKey: ['admission', id],
    queryFn: ({ signal }) => apiGet(`/admissions/${id}`, admissionDetailResponseSchema, { signal }),
    retry: false,
  });
}

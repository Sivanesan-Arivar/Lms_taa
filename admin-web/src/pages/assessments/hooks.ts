// TanStack Query hooks shared by the assessment pages.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listAll } from '../../api/resources';
import { questionSchema } from '../../contracts';

export function useQuestions() {
  return useQuery({
    queryKey: ['questions'],
    queryFn: ({ signal }) => listAll('/questions', questionSchema, signal),
    retry: false,
  });
}

export function useAssessmentRefresh(id: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['assessment', id] }),
      queryClient.invalidateQueries({ queryKey: ['assessments'] }),
      queryClient.invalidateQueries({ queryKey: ['questions'] }),
    ]);
}

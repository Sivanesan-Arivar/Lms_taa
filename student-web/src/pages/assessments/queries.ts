// TanStack Query hooks for the student's assessments and attempts.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiGet, apiSend } from '../../api/client';
import { showToast } from '../../components/Toaster';
import { attemptResponseSchema, myAssessmentListResponseSchema } from '../../contracts';

export function useMyAssessments() {
  return useQuery({
    queryKey: ['my-assessments'],
    queryFn: ({ signal }) => apiGet('/student/assessments', myAssessmentListResponseSchema, { signal }),
    retry: false,
  });
}

/** Starts an attempt and opens it. */
export function useStartAssessment() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (assessmentId: string) =>
      apiSend('POST', `/student/assessments/${assessmentId}/start`, {}, attemptResponseSchema),
    onSuccess: async (attempt) => {
      await queryClient.invalidateQueries({ queryKey: ['my-assessments'] });
      void navigate(`/assessments/attempt/${attempt.data.id}`);
    },
  });
}

export function useAttempt(id: string) {
  return useQuery({
    queryKey: ['my-attempt', id],
    queryFn: ({ signal }) => apiGet(`/student/attempts/${id}`, attemptResponseSchema, { signal }),
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useSubmitAttempt(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiSend('POST', `/student/attempts/${id}/submit`, {}, attemptResponseSchema),
    onSuccess: async (updated) => {
      showToast('Handed in');
      queryClient.setQueryData(['my-attempt', id], updated);
      await queryClient.invalidateQueries({ queryKey: ['my-assessments'] });
    },
  });
}

/** Saves one answer of an attempt. */
export function useSaveAnswer(attemptId: string, questionId: string) {
  return useMutation({
    mutationFn: (body: { selected?: string[]; text?: string }) =>
      apiSend('POST', `/student/attempts/${attemptId}/answers`, { questionId, ...body }),
  });
}

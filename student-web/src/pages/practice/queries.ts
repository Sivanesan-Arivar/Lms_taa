// TanStack Query hooks for practice mode and the student's weak-topic revision list.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiSend } from '../../api/client';
import {
  practiceAnswerResponseSchema,
  practiceCatalogResponseSchema,
  practiceSessionResponseSchema,
  weakTopicListResponseSchema,
  type PracticeAnswerRequest,
  type PracticeSessionRequest,
} from '../../contracts';

export function usePracticeCatalog() {
  return useQuery({
    queryKey: ['practice-catalog'],
    queryFn: ({ signal }) => apiGet('/student/practice', practiceCatalogResponseSchema, { signal }),
    retry: false,
  });
}

export function useWeakTopics() {
  return useQuery({
    queryKey: ['my-weak-topics'],
    queryFn: ({ signal }) => apiGet('/student/weak-topics', weakTopicListResponseSchema, { signal }),
    retry: false,
  });
}

/** Asks for a fresh random set of questions (without their answers). */
export function useStartPractice() {
  return useMutation({
    mutationFn: (request: PracticeSessionRequest) =>
      apiSend('POST', '/student/practice/session', request, practiceSessionResponseSchema),
  });
}

/** Checks one answer; the API keeps it for the weak-topic list, so that list is refreshed. */
export function useCheckAnswer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: PracticeAnswerRequest) =>
      apiSend('POST', '/student/practice/answers', request, practiceAnswerResponseSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-weak-topics'] }),
  });
}

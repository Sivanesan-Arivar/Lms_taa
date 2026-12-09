// Cache refresh shared by everything that changes a course.
import { useQueryClient } from '@tanstack/react-query';

/** Returns a function that refetches the course and the course list after a change. */
export function useCourseActions(courseId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['course', courseId] }),
      queryClient.invalidateQueries({ queryKey: ['courses'] }),
    ]);
}

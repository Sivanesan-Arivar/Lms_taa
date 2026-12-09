// TanStack Query hooks for the student's courses.
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../api/client';
import { courseDetailResponseSchema, myCourseListResponseSchema } from '../../contracts';

export function useMyCourses() {
  return useQuery({
    queryKey: ['my-courses'],
    queryFn: ({ signal }) => apiGet('/student/courses', myCourseListResponseSchema, { signal }),
    retry: false,
  });
}

export function useMyCourse(id: string) {
  return useQuery({
    queryKey: ['my-course', id],
    queryFn: ({ signal }) => apiGet(`/student/courses/${id}`, courseDetailResponseSchema, { signal }),
    retry: false,
  });
}

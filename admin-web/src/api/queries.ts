// Cached lists that many pages read: every class and every subject in the academy.
import { useQuery } from '@tanstack/react-query';
import { classSchema, subjectSchema } from '../contracts';
import { listAll } from './resources';

export function useClasses() {
  return useQuery({
    queryKey: ['classes'],
    queryFn: ({ signal }) => listAll('/classes', classSchema, signal),
    retry: false,
  });
}

export function useSubjects() {
  return useQuery({
    queryKey: ['subjects'],
    queryFn: ({ signal }) => listAll('/subjects', subjectSchema, signal),
    retry: false,
  });
}

// TanStack Query hooks for attendance, assignments and the calendar.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiSend, apiUpload } from '../../api/client';
import { showToast } from '../../components/Toaster';
import {
  attendanceOverviewResponseSchema,
  calendarResponseSchema,
  myAssignmentListResponseSchema,
  myAssignmentResponseSchema,
} from '../../contracts';

export function useMyAttendance() {
  return useQuery({
    queryKey: ['my-attendance'],
    queryFn: ({ signal }) => apiGet('/student/attendance', attendanceOverviewResponseSchema, { signal }),
    retry: false,
  });
}

export function useMyAssignments() {
  return useQuery({
    queryKey: ['my-assignments'],
    queryFn: ({ signal }) => apiGet('/student/assignments', myAssignmentListResponseSchema, { signal }),
    retry: false,
  });
}

export function useMyCalendar() {
  return useQuery({
    queryKey: ['my-calendar'],
    queryFn: ({ signal }) => apiGet('/calendar', calendarResponseSchema, { signal }),
    retry: false,
  });
}

/** Handing in, attaching a file, and adding or removing photos for one assignment. */
export function useAssignmentActions(assignmentId: string, onHandedIn: () => void) {
  const queryClient = useQueryClient();
  const done = () => queryClient.invalidateQueries({ queryKey: ['my-assignments'] });
  const handIn = useMutation({
    mutationFn: (text: string) =>
      apiSend('POST', `/student/assignments/${assignmentId}/submission`, { text }, myAssignmentResponseSchema),
    onSuccess: () => {
      showToast('Handed in. You can change it until it is marked.');
      onHandedIn();
      return done();
    },
  });
  const attach = useMutation({
    mutationFn: (file: File) =>
      apiUpload(`/student/assignments/${assignmentId}/submission/file`, file, myAssignmentResponseSchema),
    onSuccess: (_data, file) => {
      showToast(`"${file.name}" attached`);
      return done();
    },
  });
  const addPhotos = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        await apiUpload(`/student/assignments/${assignmentId}/submission/images`, file, myAssignmentResponseSchema);
      }
      return files.length;
    },
    onSuccess: (count) => {
      showToast(`${count} ${count === 1 ? 'photo' : 'photos'} added`);
      return done();
    },
    onSettled: () => done(),
  });
  const removePhoto = useMutation({
    mutationFn: (imageId: string) =>
      apiSend('DELETE', `/student/assignments/${assignmentId}/submission/images/${imageId}`, undefined, myAssignmentResponseSchema),
    onSuccess: () => {
      showToast('Photo removed');
      return done();
    },
  });
  return { handIn, attach, addPhotos, removePhoto };
}

export type AssignmentActions = ReturnType<typeof useAssignmentActions>;

import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { showToast } from '../components/Toaster';
import { markingQueueResponseSchema, type MarkingItem } from '../contracts';
import { apiGet } from './client';

const fetchQueue = (signal?: AbortSignal) =>
  apiGet('/marking/queue', markingQueueResponseSchema, { signal }).then((response) => response.data);

/** Where a piece of work is marked: the attempt page, or the assignment with its marking window open. */
export const markingPath = (item: MarkingItem) =>
  item.kind === 'ATTEMPT' ? `/attempts/${item.id}` : `/assignments/${item.parentId}?mark=${item.id}`;

/** Everything waiting to be marked, oldest first. */
export function useMarkingQueue() {
  return useQuery({ queryKey: ['marking-queue'], queryFn: ({ signal }) => fetchQueue(signal), retry: false });
}

/**
 * Goes to the next piece of work waiting to be marked, skipping the one just done. With
 * nothing left it returns to the Marking page and says so.
 */
export function useMarkNext() {
  const navigate = useNavigate();
  return useCallback(
    async (doneId?: string) => {
      const queue = await fetchQueue();
      const next = queue.find((item) => item.id !== doneId);
      if (next) {
        navigate(markingPath(next));
      } else {
        showToast('Everything is marked');
        navigate('/grading');
      }
    },
    [navigate],
  );
}

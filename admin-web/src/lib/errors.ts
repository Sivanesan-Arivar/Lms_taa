// User-facing text for a failed API call.
import { ApiError } from '../api/client';

export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

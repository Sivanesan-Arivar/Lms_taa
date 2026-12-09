// Turns a failed request into a sentence the student can read.
import { ApiError } from '../api/client';

export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

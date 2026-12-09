// Formatting helpers and hint text shared by the management pages.
import { PASSWORD_MIN_LENGTH } from '../../contracts';

export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' });

export const passwordHint = `At least ${PASSWORD_MIN_LENGTH} characters.`;

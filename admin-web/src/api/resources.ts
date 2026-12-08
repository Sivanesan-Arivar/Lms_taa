import { z } from 'zod';
import { listEnvelope } from '../contracts';
import { apiGet, apiSend } from './client';

/** Everything in a collection (up to 100 rows, the API's page limit) plus the true total. */
export async function listAll<T extends z.ZodType>(
  path: string,
  item: T,
  signal?: AbortSignal,
): Promise<{ rows: z.infer<T>[]; total: number }> {
  const separator = path.includes('?') ? '&' : '?';
  const response = await apiGet(`${path}${separator}pageSize=100`, listEnvelope(item), { signal });
  return { rows: response.data, total: response.meta.total };
}

/** Reads the id out of a "created" answer when there is one; some answers carry no record. */
const createdSchema = z
  .object({ data: z.object({ id: z.string() }) })
  .transform((response) => response.data.id)
  .nullable()
  .catch(null);

/** Creates a record and returns its id, or null when the API answers without one. */
export const createResource = (path: string, body: unknown): Promise<string | null> =>
  apiSend('POST', path, body, createdSchema);
export const updateResource = (path: string, id: string, body: unknown) =>
  apiSend('PATCH', `${path}/${id}`, body);
export const deleteResource = (path: string, id: string) => apiSend('DELETE', `${path}/${id}`, undefined);

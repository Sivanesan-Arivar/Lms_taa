import {
  auditLogListResponseSchema,
  type AuditLogEntry,
  type PaginationMeta,
} from '../contracts';
import { apiGet } from './client';

export interface Page<T> {
  data: T[];
  meta: PaginationMeta;
}

export function fetchAuditLog(page: number, signal?: AbortSignal): Promise<Page<AuditLogEntry>> {
  return apiGet(`/audit-logs?page=${page}&pageSize=20`, auditLogListResponseSchema, { signal });
}

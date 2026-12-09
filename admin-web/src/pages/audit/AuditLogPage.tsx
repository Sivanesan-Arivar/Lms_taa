import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchAuditLog } from '../../api/members';
import { DataTable, type Column } from '../../components/DataTable';
import { activeMembership } from '../../config/portals';
import type { AuditLogEntry } from '../../contracts';
import { useSession } from '../../session/SessionProvider';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const auditColumns: Column<AuditLogEntry>[] = [
  { header: 'When', cell: (entry) => formatDate(entry.createdAt) },
  { header: 'Action', cell: (entry) => <span className="font-medium">{entry.action}</span> },
  { header: 'Record type', cell: (entry) => entry.entityType },
  { header: 'Record', cell: (entry) => entry.entityId ?? '—' },
  { header: 'By user', cell: (entry) => entry.actorUserId ?? '—' },
];

/** The academy's own audit trail, newest first. */
export function AuditLogPage() {
  const academy = activeMembership(useSession())?.academyName ?? 'your academy';
  const [page, setPage] = useState(1);
  const { data, isPending, error } = useQuery({
    queryKey: ['audit-log', page],
    queryFn: ({ signal }) => fetchAuditLog(page, signal),
    placeholderData: keepPreviousData,
    retry: false,
  });

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">Changes recorded for {academy}. Entries cannot be edited or removed.</p>
      <DataTable
        caption={`Audit log for ${academy}`}
        columns={auditColumns}
        rows={data?.data}
        rowKey={(entry) => entry.id}
        isPending={isPending}
        error={error}
        emptyMessage="Nothing has been recorded yet."
        page={page}
        total={data?.meta.total ?? 0}
        pageSize={data?.meta.pageSize ?? 20}
        onPageChange={setPage}
      />
    </div>
  );
}

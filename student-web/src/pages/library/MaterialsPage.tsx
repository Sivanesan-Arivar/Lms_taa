// The student's study material library: notes and previous-year papers for the academy and
// for their own classes, grouped by subject, with a filter by kind.
import { useQuery } from '@tanstack/react-query';
import { Download, FileText } from 'lucide-react';
import { useState } from 'react';
import { apiGet, apiUrl } from '../../api/client';
import { MATERIAL_KINDS, MATERIAL_KIND_LABELS, myMaterialsResponseSchema, type MaterialKind, type StudyMaterial } from '../../contracts';
import { formatSize } from '../../lib/files';

/** Items grouped by subject, in the order the API sent them (subject, then newest year). */
export function bySubject(items: StudyMaterial[]): { subject: string; items: StudyMaterial[] }[] {
  const groups = new Map<string, StudyMaterial[]>();
  for (const item of items) groups.set(item.subject.name, [...(groups.get(item.subject.name) ?? []), item]);
  return [...groups].map(([subject, list]) => ({ subject, items: list }));
}

export function MaterialsPage() {
  const [kind, setKind] = useState<MaterialKind | ''>('');
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-materials'],
    queryFn: ({ signal }) => apiGet('/student/materials', myMaterialsResponseSchema, { signal }),
    retry: false,
  });
  const items = (data?.data ?? []).filter((item) => !kind || item.kind === kind);
  const tabs: { value: MaterialKind | ''; label: string }[] = [{ value: '', label: 'Everything' }, ...MATERIAL_KINDS.map((value) => ({ value, label: MATERIAL_KIND_LABELS[value] }))];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary p-6 text-white">
        <h2 className="text-xl font-semibold">Study material</h2>
        <p className="mt-1 text-sm">Notes and previous-year papers from your academy, by subject.</p>
      </section>

      <div role="tablist" aria-label="Kind of material" className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.value || 'all'}
            type="button"
            role="tab"
            aria-selected={kind === tab.value}
            onClick={() => setKind(tab.value)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium ${kind === tab.value ? 'bg-primary text-white' : 'border border-line bg-white text-ink hover:bg-primary-soft'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isPending && <p className="text-sm text-muted">Loading…</p>}
      {isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Your study material could not be loaded. Try again shortly.
        </p>
      )}
      {data && items.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center text-sm text-muted">
          {kind ? 'Nothing of this kind yet.' : 'Your academy has not shared any study material yet.'}
        </p>
      )}

      {bySubject(items).map((group) => (
        <section key={group.subject} aria-label={group.subject} className="rounded-2xl border border-line bg-white p-5">
          <h3 className="text-base font-semibold text-ink">{group.subject}</h3>
          <ul className="mt-3 divide-y divide-line">
            {group.items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <FileText size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-primary-strong" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{item.title}</p>
                    <p className="text-xs text-muted">
                      {MATERIAL_KIND_LABELS[item.kind]}
                      {item.year ? ` · ${item.year}` : ''} · {formatSize(item.file.sizeBytes)}
                      {item.class ? ` · ${item.class.name}` : ''}
                    </p>
                  </div>
                </div>
                <a
                  href={apiUrl(`/materials/${item.id}/file`)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft"
                >
                  <Download size={14} aria-hidden="true" /> Open
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

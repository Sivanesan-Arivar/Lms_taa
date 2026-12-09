// Study material library: notes and previous-year papers filed by subject, for every student
// or for one class. Staff upload here; students read and download in their portal.
import { Download } from 'lucide-react';
import { useState } from 'react';
import { apiUrl } from '../../api/client';
import { useClasses, useSubjects } from '../../api/queries';
import { Pill } from '../../components/Pill';
import { ResourceSection } from '../../components/ResourceSection';
import { inlineInputClass, smallButton } from '../../components/styles';
import { MATERIAL_KINDS, MATERIAL_KIND_LABELS, studyMaterialSchema, type MaterialKind } from '../../contracts';
import { formatSize } from '../../lib/files';
import { UploadMaterialButton } from './UploadMaterialDialog';

const kindTone: Record<MaterialKind, 'info' | 'good' | 'quiet'> = { NOTES: 'info', PREVIOUS_YEAR_PAPER: 'good', OTHER: 'quiet' };

/** The list request for the chosen filters. */
export function materialsListPath(subjectId: string, kind: string): string {
  const query = new URLSearchParams();
  if (subjectId) query.set('subjectId', subjectId);
  if (kind) query.set('kind', kind);
  const text = query.toString();
  return text ? `/materials?${text}` : '/materials';
}

export function MaterialsPage() {
  const subjects = (useSubjects().data?.rows ?? []).map((subject) => ({ value: subject.id, label: subject.name }));
  const classes = (useClasses().data?.rows ?? []).map((group) => ({ value: group.id, label: `${group.name} · ${group.academicYearName}` }));
  const kinds = MATERIAL_KINDS.map((kind) => ({ value: kind, label: MATERIAL_KIND_LABELS[kind] }));
  const [subjectId, setSubjectId] = useState('');
  const [kind, setKind] = useState('');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm font-medium text-ink">
        <label className="flex items-center gap-2">
          Subject
          <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)} className={inlineInputClass}>
            <option value="">All subjects</option>
            {subjects.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          Kind
          <select value={kind} onChange={(event) => setKind(event.target.value)} className={inlineInputClass}>
            <option value="">Everything</option>
            {kinds.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ResourceSection
        title="Study material"
        description="PDF notes and previous-year papers, filed by subject. Students see items for everyone and for their own classes."
        path="/materials"
        listPath={materialsListPath(subjectId, kind)}
        schema={studyMaterialSchema}
        queryKey={['materials', subjectId, kind]}
        alsoRefresh={[['materials']]}
        canCreate={false}
        headerActions={<UploadMaterialButton />}
        addLabel="Add material"
        emptyMessage="No study material yet. Upload notes or a previous-year paper."
        fields={[
          { name: 'title', label: 'Title' },
          { name: 'subjectId', label: 'Subject', type: 'select', options: subjects },
          { name: 'kind', label: 'Kind', type: 'select', options: kinds },
          { name: 'classId', label: 'For', type: 'select', options: [{ value: '', label: 'Every student' }, ...classes], optional: true },
          { name: 'year', label: 'Exam year', type: 'number', optional: true },
        ]}
        toForm={(item) => ({
          title: item.title,
          subjectId: item.subject.id,
          kind: item.kind,
          classId: item.class?.id ?? '',
          year: item.year ? String(item.year) : '',
        })}
        toBody={(values) => ({
          title: values.title,
          subjectId: values.subjectId,
          kind: values.kind,
          classId: values.classId || null,
          year: values.year ? Number(values.year) : null,
        })}
        rowActions={(item) => (
          <a href={apiUrl(`/materials/${item.id}/file`)} target="_blank" rel="noreferrer" className={smallButton}>
            <Download size={14} aria-hidden="true" /> Open
          </a>
        )}
        columns={[
          {
            header: 'Title',
            cell: (item) => (
              <div>
                <p className="font-medium">{item.title}</p>
                <p className="text-xs text-muted">
                  {item.file.name} · {formatSize(item.file.sizeBytes)}
                </p>
              </div>
            ),
          },
          { header: 'Kind', cell: (item) => <Pill tone={kindTone[item.kind]}>{MATERIAL_KIND_LABELS[item.kind]}</Pill> },
          { header: 'Subject', cell: (item) => item.subject.name },
          { header: 'Year', cell: (item) => item.year ?? '—' },
          { header: 'For', cell: (item) => item.class?.name ?? 'Every student' },
        ]}
      />
    </div>
  );
}

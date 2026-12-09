// The "Upload material" button and its pop-up form: details, then the file itself.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiUpload } from '../../api/client';
import { useClasses, useSubjects } from '../../api/queries';
import { Modal, ModalActions } from '../../components/Modal';
import { inputClass, primaryButton, primaryIconButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { MATERIAL_KINDS, MATERIAL_KIND_LABELS, MATERIAL_TYPES, studyMaterialResponseSchema, type MaterialKind } from '../../contracts';
import { errorText } from '../../lib/errors';

const ACCEPT = Object.keys(MATERIAL_TYPES).join(',');

export interface MaterialDetails {
  subjectId: string;
  classId: string;
  kind: MaterialKind;
  title: string;
  year: string;
}

/** The upload request path: the body is the file, so its details travel in the query string. */
export function uploadPath(details: MaterialDetails): string {
  const query = new URLSearchParams({ subjectId: details.subjectId, kind: details.kind, title: details.title.trim() });
  if (details.classId) query.set('classId', details.classId);
  if (details.year.trim()) query.set('year', details.year.trim());
  return `/materials?${query.toString()}`;
}

export function UploadMaterialButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={primaryIconButton}>
        <Upload size={16} aria-hidden="true" /> Upload material
      </button>
      {open && <UploadMaterialDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function UploadMaterialDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const subjects = useSubjects().data?.rows ?? [];
  const classes = useClasses().data?.rows ?? [];
  const [details, setDetails] = useState<MaterialDetails>({ subjectId: '', classId: '', kind: 'NOTES', title: '', year: '' });
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const set = (change: Partial<MaterialDetails>) => setDetails((current) => ({ ...current, ...change }));
  const subjectId = details.subjectId || subjects[0]?.id || '';

  const save = useMutation({
    mutationFn: (chosen: File) => apiUpload(uploadPath({ ...details, subjectId }), chosen, studyMaterialResponseSchema, setProgress),
    onSuccess: async () => {
      showToast('Material uploaded');
      await queryClient.invalidateQueries({ queryKey: ['materials'] });
      onClose();
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (file) save.mutate(file);
  }

  return (
    <Modal title="Upload material" description="Notes or a previous-year paper, as a PDF or a picture." onClose={onClose} busy={save.isPending}>
      <form onSubmit={onSubmit} className="space-y-4">
        {subjects.length === 0 && (
          <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">Add a subject in Academic Setup first.</p>
        )}
        <label className="block text-sm font-medium text-ink">
          Title
          <input required maxLength={160} value={details.title} onChange={(event) => set({ title: event.target.value })} className={inputClass} placeholder="e.g. NEET 2024 Physics paper" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-ink">
            Subject
            <select required value={subjectId} onChange={(event) => set({ subjectId: event.target.value })} className={inputClass}>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-ink">
            Kind
            <select value={details.kind} onChange={(event) => set({ kind: event.target.value as MaterialKind })} className={inputClass}>
              {MATERIAL_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {MATERIAL_KIND_LABELS[kind]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-ink">
            For
            <select value={details.classId} onChange={(event) => set({ classId: event.target.value })} className={inputClass}>
              <option value="">Every student</option>
              {classes.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} · {group.academicYearName}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-ink">
            Exam year <span className="font-normal text-muted">(optional)</span>
            <input type="number" min={1950} max={2100} value={details.year} onChange={(event) => set({ year: event.target.value })} className={inputClass} placeholder="e.g. 2024" />
          </label>
        </div>
        <label className="block text-sm font-medium text-ink">
          File
          <input required type="file" accept={ACCEPT} onChange={(event) => setFile(event.target.files?.[0] ?? null)} className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1 file:text-sm`} />
          <span className="mt-1 block text-xs font-normal text-muted">PDF, PNG, JPEG or WebP.</span>
        </label>

        {save.isPending && (
          <div className="h-2 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-label="Upload progress" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-primary transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
        {save.isError && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {errorText(save.error)}
          </p>
        )}
        <ModalActions>
          <button type="button" onClick={onClose} disabled={save.isPending} className={smallButton}>
            Cancel
          </button>
          <button type="submit" disabled={save.isPending || !file || !subjectId} className={primaryButton}>
            {save.isPending ? 'Uploading…' : 'Upload'}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}

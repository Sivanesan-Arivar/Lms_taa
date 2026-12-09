// Homework pictures: the read-only strip on a submission and the editable set on an assignment.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiSend, apiUpload, apiUrl } from '../../api/client';
import { smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { MAX_HOMEWORK_IMAGES, assignmentResponseSchema, type HomeworkImage } from '../../contracts';
import { errorText } from '../../lib/errors';

/** Small pictures that open full size in a new tab. */
export function ImageStrip({ images, label }: { images: HomeworkImage[]; label: string }) {
  return (
    <div className="mt-3">
      <p className="text-xs font-medium text-muted">{label}</p>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {images.map((image) => (
          <li key={image.id}>
            <a href={apiUrl(`/homework-images/${image.id}`)} target="_blank" rel="noreferrer" title={`${image.name} (opens full size)`}>
              <img src={apiUrl(`/homework-images/${image.id}`)} alt={image.name} className="h-24 w-24 rounded-lg border border-line object-cover hover:opacity-90" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Pictures on the homework itself: diagrams or a photo of the question. */
export function AssignmentImages({ assignmentId, images }: { assignmentId: string; images: HomeworkImage[] }) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['assignment', assignmentId] });
  const add = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) await apiUpload(`/assignments/${assignmentId}/images`, file, assignmentResponseSchema);
      return files.length;
    },
    onSuccess: (count) => showToast(`${count} ${count === 1 ? 'picture' : 'pictures'} added`),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (imageId: string) => apiSend('DELETE', `/assignments/${assignmentId}/images/${imageId}`, undefined),
    onSuccess: () => showToast('Picture removed'),
    onSettled: refresh,
  });
  const error = add.error ?? remove.error;
  return (
    <div className="mt-4 rounded-xl border border-dashed border-line p-3">
      <p className="text-sm font-medium text-ink">Pictures</p>
      <p className="text-xs text-muted">Diagrams or a photo of the questions. Students see them with the homework. Up to {MAX_HOMEWORK_IMAGES}.</p>
      {images.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {images.map((image) => (
            <li key={image.id} className="relative">
              <a href={apiUrl(`/homework-images/${image.id}`)} target="_blank" rel="noreferrer">
                <img src={apiUrl(`/homework-images/${image.id}`)} alt={image.name} className="h-24 w-24 rounded-lg border border-line object-cover" />
              </a>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(image.id)}
                aria-label={`Remove ${image.name}`}
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-danger text-xs font-bold text-white"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className={`${smallButton} mt-2 cursor-pointer`}>
        {add.isPending ? 'Uploading…' : 'Add pictures'}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          className="sr-only"
          disabled={add.isPending || images.length >= MAX_HOMEWORK_IMAGES}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])].slice(0, MAX_HOMEWORK_IMAGES - images.length);
            if (files.length > 0) add.mutate(files);
            event.target.value = '';
          }}
        />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errorText(error)}
        </p>
      )}
    </div>
  );
}

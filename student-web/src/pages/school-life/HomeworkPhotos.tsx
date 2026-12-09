// Photos of written pages in the hand-in dialog: the ones added so far, and a picker for more.
import { Camera } from 'lucide-react';
import { useRef } from 'react';
import { apiUrl } from '../../api/client';
import { MAX_HOMEWORK_IMAGES, type HomeworkImage } from '../../contracts';
import type { AssignmentActions } from './queries';
import { quietButton } from './styles';

interface HomeworkPhotosProps {
  images: HomeworkImage[];
  addPhotos: AssignmentActions['addPhotos'];
  removePhoto: AssignmentActions['removePhoto'];
}

export function HomeworkPhotos({ images, addPhotos, removePhoto }: HomeworkPhotosProps) {
  const photoInput = useRef<HTMLInputElement>(null);
  return (
    <div className="mt-4 rounded-xl border border-dashed border-line p-3">
      <p className="text-sm font-medium text-ink">Photos of your written pages</p>
      <p className="text-xs text-muted">Take a clear photo of each page. Up to {MAX_HOMEWORK_IMAGES}.</p>
      {images.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {images.map((image) => (
            <li key={image.id} className="relative">
              <img src={apiUrl(`/homework-images/${image.id}`)} alt={image.name} className="h-20 w-20 rounded-lg border border-line object-cover" />
              <button
                type="button"
                disabled={removePhoto.isPending}
                onClick={() => removePhoto.mutate(image.id)}
                aria-label={`Remove ${image.name}`}
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-danger text-xs font-bold text-white"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className={`${quietButton} mt-2`}>
        <Camera size={15} aria-hidden="true" />
        {addPhotos.isPending ? 'Uploading…' : 'Add photos of your pages'}
        <input
          ref={photoInput}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          className="sr-only"
          disabled={addPhotos.isPending || images.length >= MAX_HOMEWORK_IMAGES}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])].slice(0, MAX_HOMEWORK_IMAGES - images.length);
            if (files.length > 0) addPhotos.mutate(files);
            if (photoInput.current) photoInput.current.value = '';
          }}
        />
      </label>
    </div>
  );
}

// Pictures tab: every picture uploaded for the website, to upload more, copy an address or delete one.
// Changes here take effect at once; they are not part of the draft that "Save and publish" sends.
import { Copy, Trash2, Upload } from 'lucide-react';
import { useId, useState } from 'react';
import { showToast } from '../../../components/Toaster';
import type { SiteImage } from '../../../contracts';
import { errorText } from '../../../lib/errors';
import { Panel } from '../fields';
import { SITE_IMAGE_ACCEPT, siteImageProblem } from '../ImageField';
import { useDeleteSiteImage, useSiteImages, useUploadSiteImage } from '../hooks';
import { smallButton } from '../styles';

const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export function PicturesEditor() {
  const images = useSiteImages();
  const upload = useUploadSiteImage();
  const remove = useDeleteSiteImage();
  const fileId = useId();
  const [progress, setProgress] = useState('');
  const [problems, setProblems] = useState<string[]>([]);

  async function addMany(files: File[]) {
    const found: string[] = [];
    for (const [index, file] of files.entries()) {
      const wrong = siteImageProblem(file);
      if (wrong) {
        found.push(wrong);
        continue;
      }
      setProgress(`Uploading ${index + 1} of ${files.length}…`);
      try {
        await upload.mutateAsync(file);
      } catch (error) {
        found.push(`${file.name}: ${errorText(error)}`);
      }
    }
    setProgress('');
    setProblems(found);
  }

  async function copy(image: SiteImage) {
    try {
      await navigator.clipboard.writeText(image.url);
      showToast('Address copied');
    } catch {
      showToast(image.url);
    }
  }

  function onDelete(image: SiteImage) {
    if (!window.confirm(`Delete ${image.name}? Any part of the website that still uses it will show no picture.`)) return;
    remove.mutate(image.id, { onSuccess: () => showToast('Picture deleted') });
  }

  const list = images.data ?? [];
  return (
    <Panel
      title="Pictures"
      description="Pictures uploaded for the website: the logo, the About page, faculty photos and the gallery. Uploads and deletions here take effect at once."
    >
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-line p-4">
        <label htmlFor={fileId} className={`${smallButton} cursor-pointer ${progress ? 'pointer-events-none opacity-40' : ''}`}>
          <Upload size={14} aria-hidden="true" /> Upload pictures
        </label>
        <input
          id={fileId}
          type="file"
          multiple
          accept={SITE_IMAGE_ACCEPT}
          className="sr-only"
          aria-label="Choose pictures to upload"
          onChange={(event) => {
            void addMany([...(event.target.files ?? [])]);
            event.target.value = '';
          }}
        />
        <span className="text-xs text-muted" role="status">
          {progress || 'PNG, JPEG, WebP or GIF. Smaller pictures load faster on phones.'}
        </span>
      </div>
      {(problems.length > 0 || images.isError || remove.isError) && (
        <ul role="alert" className="list-disc rounded-lg bg-danger-soft py-2 pl-8 pr-3 text-xs text-danger">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
          {images.isError && <li>{errorText(images.error)}</li>}
          {remove.isError && <li>{errorText(remove.error)}</li>}
        </ul>
      )}
      {images.isPending && <p className="text-sm text-muted">Loading…</p>}
      {!images.isPending && list.length === 0 && <p className="rounded-lg bg-canvas px-3 py-2.5 text-sm text-muted">No pictures uploaded yet.</p>}
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {list.map((image) => (
          <li key={image.id} className="overflow-hidden rounded-xl border border-line bg-white">
            <img src={image.url} alt={image.name} loading="lazy" className="aspect-[4/3] w-full bg-canvas object-cover" />
            <div className="space-y-2 p-2.5">
              <p className="truncate text-xs font-medium text-ink" title={image.name}>
                {image.name}
              </p>
              <p className="text-xs text-muted">{sizeText(image.sizeBytes)}</p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className={smallButton} onClick={() => void copy(image)} aria-label={`Copy the address of ${image.name}`}>
                  <Copy size={13} aria-hidden="true" /> Copy address
                </button>
                <button
                  type="button"
                  className={smallButton}
                  disabled={remove.isPending}
                  onClick={() => onDelete(image)}
                  aria-label={`Delete ${image.name}`}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

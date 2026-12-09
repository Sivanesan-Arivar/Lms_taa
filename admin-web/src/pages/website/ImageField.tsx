// A picture on the website: upload one, choose an uploaded one, or paste an address; with a preview.
import { Check, Images, Upload, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Modal } from '../../components/Modal';
import { SITE_IMAGE_MAX_MB, SITE_IMAGE_TYPES } from '../../contracts';
import { errorText } from '../../lib/errors';
import { useSiteImages, useUploadSiteImage } from './hooks';
import { smallButton } from './styles';

export const SITE_IMAGE_ACCEPT = Object.keys(SITE_IMAGE_TYPES).join(',');

/** Why a file cannot be used as a website picture, or null when it can. */
export function siteImageProblem(file: File): string | null {
  if (!SITE_IMAGE_TYPES[file.type]) return `${file.name}: choose a picture (PNG, JPEG, WebP or GIF).`;
  if (file.size > SITE_IMAGE_MAX_MB * 1024 * 1024) return `${file.name} is larger than ${SITE_IMAGE_MAX_MB} MB.`;
  return null;
}

/** Turns a site path such as "/taa-logo.png" into something the admin portal can preview. */
const previewOf = (value: string) => (value.startsWith('/') ? `${(import.meta.env.VITE_WELCOME_URL ?? 'http://localhost:5170').replace(/\/+$/, '')}${value}` : value);

export function ImageField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  /** When false, the picture may be removed (an empty value). */
  required?: boolean;
}) {
  const inputId = useId();
  const fileId = useId();
  const upload = useUploadSiteImage();
  const [choosing, setChoosing] = useState(false);
  const [problem, setProblem] = useState('');

  async function pick(file: File | undefined) {
    setProblem('');
    if (!file) return;
    const wrong = siteImageProblem(file);
    if (wrong) {
      setProblem(wrong);
      return;
    }
    try {
      props.onChange((await upload.mutateAsync(file)).url);
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium text-ink">
        {props.label}
      </label>
      <div className="mt-1.5 flex flex-wrap items-start gap-3">
        {props.value ? (
          <img
            src={previewOf(props.value)}
            alt=""
            className="h-16 w-24 shrink-0 rounded-lg border border-line bg-canvas object-contain"
          />
        ) : (
          <span className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-line text-xs text-muted">
            No picture
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <input
            id={inputId}
            type="text"
            value={props.value}
            placeholder="https://… or /taa-logo.png"
            onChange={(event) => props.onChange(event.target.value)}
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
          />
          <div className="flex flex-wrap gap-2">
            <label htmlFor={fileId} className={`${smallButton} cursor-pointer ${upload.isPending ? 'pointer-events-none opacity-40' : ''}`}>
              <Upload size={14} aria-hidden="true" /> {upload.isPending ? 'Uploading…' : 'Upload picture'}
            </label>
            <input
              id={fileId}
              type="file"
              accept={SITE_IMAGE_ACCEPT}
              className="sr-only"
              aria-label={`Upload a picture for ${props.label}`}
              onChange={(event) => {
                void pick(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <button type="button" className={smallButton} onClick={() => setChoosing(true)}>
              <Images size={14} aria-hidden="true" /> Choose uploaded
            </button>
            {!props.required && props.value && (
              <button type="button" className={smallButton} onClick={() => props.onChange('')}>
                <X size={14} aria-hidden="true" /> Remove
              </button>
            )}
          </div>
        </div>
      </div>
      {props.hint && <p className="mt-1 text-xs text-muted">{props.hint}</p>}
      {problem && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {problem}
        </p>
      )}
      {choosing && (
        <ImagePicker
          current={props.value}
          onPick={(url) => {
            props.onChange(url);
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  );
}

/** A window listing the uploaded pictures; clicking one uses it. */
function ImagePicker(props: { current: string; onPick: (url: string) => void; onClose: () => void }) {
  const images = useSiteImages();
  const list = images.data ?? [];
  return (
    <Modal title="Choose a picture" description="Pictures uploaded for the website, newest first." onClose={props.onClose} size="lg">
      {images.isPending && <p className="text-sm text-muted">Loading…</p>}
      {images.isError && (
        <p role="alert" className="text-sm text-danger">
          {errorText(images.error)}
        </p>
      )}
      {!images.isPending && list.length === 0 && (
        <p className="rounded-lg bg-canvas px-3 py-2.5 text-sm text-muted">No pictures uploaded yet. Use "Upload picture" instead.</p>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {list.map((image) => (
          <li key={image.id}>
            <button
              type="button"
              onClick={() => props.onPick(image.url)}
              aria-label={`Use ${image.name}`}
              className={`group relative block w-full overflow-hidden rounded-xl border-2 bg-canvas ${
                props.current === image.url ? 'border-primary' : 'border-transparent hover:border-primary/50'
              }`}
            >
              <img src={image.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
              {props.current === image.url && (
                <span className="absolute right-1.5 top-1.5 rounded-full bg-primary p-1 text-white">
                  <Check size={12} aria-hidden="true" />
                </span>
              )}
              <span className="block truncate px-2 py-1 text-left text-xs text-muted">{image.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

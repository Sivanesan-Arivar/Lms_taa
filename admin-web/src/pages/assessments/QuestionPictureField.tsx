// The picture of a question (a diagram, a graph, a photo of a page): choose, preview, replace or remove.
// Nothing is uploaded here; the question form sends the picture after saving the question.
import { ImagePlus, Trash2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { apiUrl } from '../../api/client';
import { smallButton } from '../../components/styles';
import { QUESTION_IMAGE_TYPES } from '../../contracts';

export type PictureChange = { kind: 'keep' } | { kind: 'new'; file: File } | { kind: 'remove' };

/** Largest picture accepted here, in megabytes; the API applies its own limit as well. */
const MAX_MB = 5;
const ACCEPT = Object.keys(QUESTION_IMAGE_TYPES).join(',');

export function QuestionPictureField(props: {
  /** API path of the saved picture, or null. */
  current: string | null;
  change: PictureChange;
  onChange: (change: PictureChange) => void;
}) {
  const inputId = useId();
  const [problem, setProblem] = useState('');
  const chosen = props.change.kind === 'new' ? props.change.file : null;
  const [preview, setPreview] = useState<string | null>(null);

  // A chosen file is shown from memory until it is saved.
  useEffect(() => {
    if (!chosen) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(chosen);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [chosen]);

  const shown = preview ?? (props.change.kind === 'keep' && props.current ? apiUrl(props.current) : null);

  function pick(file: File | undefined) {
    setProblem('');
    if (!file) return;
    if (!QUESTION_IMAGE_TYPES[file.type]) {
      setProblem('Choose a picture: PNG, JPEG, WebP or GIF.');
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setProblem(`The picture is larger than ${MAX_MB} MB. Make it smaller and try again.`);
      return;
    }
    props.onChange({ kind: 'new', file });
  }

  return (
    <div className="mt-4">
      <p className="text-sm font-medium text-ink">
        Picture <span className="font-normal text-muted">(optional: a diagram, graph or figure)</span>
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-3">
        {shown ? (
          <img src={shown} alt="Picture for this question" className="max-h-40 max-w-xs rounded-lg border border-line bg-white object-contain" />
        ) : (
          <span className="rounded-lg border border-dashed border-line px-4 py-3 text-xs text-muted">No picture</span>
        )}
        <span className="flex flex-wrap gap-2">
          <label htmlFor={inputId} className={`${smallButton} cursor-pointer`}>
            <ImagePlus size={14} aria-hidden="true" /> {shown ? 'Replace picture' : 'Add picture'}
          </label>
          <input
            id={inputId}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            aria-label="Choose a picture for this question"
            onChange={(event) => {
              pick(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          {shown && (
            <button
              type="button"
              className={smallButton}
              onClick={() => props.onChange(props.current ? { kind: 'remove' } : { kind: 'keep' })}
            >
              <Trash2 size={14} aria-hidden="true" /> Remove picture
            </button>
          )}
        </span>
      </div>
      {problem && (
        <p role="alert" className="mt-1.5 text-xs text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}

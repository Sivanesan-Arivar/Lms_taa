// Inline player or image for a lesson file.
import { fileUrl } from '../../api/client';
import type { MediaFileInfo } from '../../contracts';

/** What the teacher uploaded, shown the way students will get it. */
export function FilePreview({ file }: { file: MediaFileInfo }) {
  const url = fileUrl(file.id);
  if (file.mimeType.startsWith('video/')) {
    return (
      <video controls preload="metadata" src={url} className="mt-2 aspect-video w-full max-w-xl rounded-xl bg-ink">
        Your browser cannot play this video.
      </video>
    );
  }
  if (file.mimeType.startsWith('audio/')) return <audio controls preload="metadata" src={url} className="mt-2 w-full max-w-xl" />;
  if (file.mimeType.startsWith('image/')) {
    return <img src={url} alt={file.name} className="mt-2 max-h-64 rounded-xl border border-line" />;
  }
  return null;
}

// A row of homework pictures that open full size in a new tab.
import { apiUrl } from '../../api/client';
import type { HomeworkImage } from '../../contracts';

/** Small pictures that open full size in a new tab. */
export function ImageStrip({ images, label }: { images: HomeworkImage[]; label: string }) {
  return (
    <div className="mt-3">
      <p className="text-xs font-medium text-muted">{label}</p>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {images.map((image) => (
          <li key={image.id}>
            <a href={apiUrl(`/homework-images/${image.id}`)} target="_blank" rel="noreferrer" title={image.name}>
              <img src={apiUrl(`/homework-images/${image.id}`)} alt={image.name} className="h-20 w-20 rounded-lg border border-line object-cover hover:opacity-90" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The picture a question may carry (a diagram, a graph), shown below the question text.
import { apiUrl } from '../api/client';

/** `image` is the API path the question gives, such as /questions/<id>/image?v=…; null shows nothing. */
export function QuestionImage({ image }: { image: string | null | undefined }) {
  if (!image) return null;
  return (
    <img
      src={apiUrl(image)}
      alt="Picture for this question"
      loading="lazy"
      className="mt-3 max-h-80 w-auto max-w-full rounded-lg border border-line object-contain"
    />
  );
}

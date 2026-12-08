import { Compass } from 'lucide-react';

interface PlaceholderPageProps {
  title: string;
  message: string;
}

/** A plain message page, used for addresses that do not exist in this portal. */
export function PlaceholderPage({ title, message }: PlaceholderPageProps) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
        <Compass size={22} aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-muted">{message}</p>
    </div>
  );
}

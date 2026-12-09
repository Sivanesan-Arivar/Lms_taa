// The "back to the list" link at the top of a detail page.
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong hover:underline">
      <ArrowLeft size={16} aria-hidden="true" /> {children}
    </Link>
  );
}

// The message shown inside a card whose list has nothing in it.
import type { ReactNode } from 'react';

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-10 text-center text-sm text-muted">{children}</p>;
}

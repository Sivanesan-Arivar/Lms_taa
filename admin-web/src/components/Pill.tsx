// Small rounded status label in one of four tones.
import type { ReactNode } from 'react';

const tones = {
  good: 'bg-success-soft text-success',
  quiet: 'bg-canvas text-muted',
  warn: 'bg-danger-soft text-danger',
  info: 'bg-primary-soft text-primary-strong',
};

export function Pill({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

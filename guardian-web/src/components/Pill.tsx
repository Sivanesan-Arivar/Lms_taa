// A small coloured status label.
import type { ReactNode } from 'react';

export type Tone = 'good' | 'quiet' | 'warn' | 'info';

const tones: Record<Tone, string> = {
  good: 'bg-success-soft text-success',
  quiet: 'bg-canvas text-muted',
  warn: 'bg-danger-soft text-danger',
  info: 'bg-primary-soft text-primary-strong',
};

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

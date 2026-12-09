// Tailwind class strings shared by several pages, so buttons, inputs and cards stay consistent.

export const primaryButton =
  'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-50';
/** Primary button laid out for an icon beside its label. */
export const primaryIconButton =
  'inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-50';
export const smallButton =
  'inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft disabled:opacity-50';

/** Full-width input that sits under its label. */
export const inputClass = 'mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink';
/** Input sized by its content, for inline filters and toolbars. */
export const inlineInputClass = 'rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink';

export const card = 'rounded-2xl border border-line bg-white';

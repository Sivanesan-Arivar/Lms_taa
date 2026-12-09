import type { SiteContent } from '../contracts';

type Theme = SiteContent['theme'];

/** Mixes a #rrggbb colour with white (amount > 0) or black (amount < 0). */
function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0;
  const weight = Math.abs(amount);
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16);
    return Math.round(value + (target - value) * weight)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

const fonts: Record<Theme['font'], string> = {
  Poppins: '"Poppins", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  System: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  Serif: 'Georgia, "Times New Roman", ui-serif, serif',
};

const corners: Record<Theme['corners'], { card: string; control: string }> = {
  round: { card: '1rem', control: '0.5rem' },
  soft: { card: '0.5rem', control: '0.375rem' },
  square: { card: '0', control: '0' },
};

/**
 * Puts the saved design on the page. Every value was validated as a colour or a known choice.
 * The page title is set with the other search details (lib/seo.ts).
 */
export function applyTheme(theme: Theme): void {
  const style = document.documentElement.style;
  style.setProperty('--color-primary', theme.primary);
  style.setProperty('--color-primary-strong', shade(theme.primary, -0.25));
  style.setProperty('--color-primary-soft', shade(theme.primary, 0.92));
  style.setProperty('--color-accent', theme.accent);
  style.setProperty('--color-accent-soft', shade(theme.accent, 0.92));
  style.setProperty('--color-star', theme.highlight);
  style.setProperty('--hero-from', theme.heroFrom);
  style.setProperty('--hero-to', theme.heroTo);
  style.setProperty('--login-from', theme.loginFrom);
  style.setProperty('--login-to', theme.loginTo);
  style.setProperty('--font-sans', fonts[theme.font]);
  style.setProperty('--radius-2xl', corners[theme.corners].card);
  style.setProperty('--radius-xl', corners[theme.corners].card);
  style.setProperty('--radius-lg', corners[theme.corners].control);
}

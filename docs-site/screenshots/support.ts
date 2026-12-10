// Shared helpers for the screenshot specs: portal addresses, demo sign-in, annotation overlay, saving.
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';

// Playwright loads these specs as CommonJS, so __dirname is available.
const here = __dirname;
export const SCREENS_DIR = resolve(here, '../static/img/screens');
export const RESULTS_DIR = resolve(here, '.results');

export const URLS = {
  welcome: process.env.DOCS_WELCOME_URL ?? 'http://localhost:5170',
  admin: process.env.DOCS_ADMIN_URL ?? 'http://localhost:5173',
  student: process.env.DOCS_STUDENT_URL ?? 'http://localhost:5174',
  guardian: process.env.DOCS_GUARDIAN_URL ?? 'http://localhost:5175',
};

/** Reads one value from the repository's .env. Values are kept in memory only, never printed. */
function envValue(key: string): string {
  if (process.env[key]) return process.env[key] as string;
  const text = readFileSync(resolve(here, '../../.env'), 'utf8');
  const line = text.split(/\r?\n/).find((l) => l.startsWith(`${key}=`));
  const value = line?.slice(key.length + 1).trim().replace(/^["']|["']$/g, '');
  if (!value) throw new Error(`${key} is not set in .env; the demo accounts cannot sign in.`);
  return value;
}

export type Role = 'platform' | 'academyAdmin' | 'teacher' | 'student' | 'guardian';

export const ACCOUNTS: Record<Role, { email: string; password: () => string }> = {
  platform: { email: 'admin@platform.example', password: () => envValue('SEED_ADMIN_PASSWORD') },
  academyAdmin: { email: 'academy-admin@north.example', password: () => envValue('SEED_DEMO_PASSWORD') },
  teacher: { email: 'teacher@north.example', password: () => envValue('SEED_DEMO_PASSWORD') },
  student: { email: 'student@north.example', password: () => envValue('SEED_DEMO_PASSWORD') },
  guardian: { email: 'guardian@north.example', password: () => envValue('SEED_DEMO_PASSWORD') },
};

/** A fresh browser context signed in as one demo role (staff on the admin portal, others on the website). */
export async function signedIn(browser: Browser, role: Role, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const { email, password } = ACCOUNTS[role];
  if (role === 'student' || role === 'guardian') {
    await page.goto(`${URLS.welcome}/login`);
    await page.getByRole('radiogroup', { name: 'Who is signing in' })
      .getByRole('radio', { name: role === 'student' ? /Student/ : /Parent/ }).click();
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password());
    await page.getByRole('button', { name: /^Sign in/ }).click();
    await page.waitForURL(role === 'student' ? `${URLS.student}/**` : `${URLS.guardian}/**`);
  } else {
    await page.goto(`${URLS.admin}/login`);
    await page.locator('input[type="email"]').fill(email);
    await page.locator('input[type="password"]').fill(password());
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((url) => !url.pathname.endsWith('/login'));
  }
  await settle(page);
  return { context, page };
}

/** Waits for network and the app's loading text to finish. */
export async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.waitForFunction(() => !document.body.innerText.match(/\bLoading…|\bLoading\.\.\./), null, {
    timeout: 15_000,
  }).catch(() => undefined);
  // Let fonts and images finish so shots are stable.
  await page.evaluate(() => document.fonts?.ready).catch(() => undefined);
  await page.waitForTimeout(300);
}

export interface Mark {
  /** Element to point at. Must be visible, or the capture fails. */
  target: Locator;
  /** Where the number sits relative to the element. Default: top-left corner. */
  at?: 'left' | 'right' | 'top-left' | 'top-right';
}

/** Draws numbered markers and outlines over real elements. Throws if any target is missing. */
export async function annotate(page: Page, marks: Mark[]) {
  const boxes: { x: number; y: number; w: number; h: number; at: string }[] = [];
  for (const [i, mark] of marks.entries()) {
    const el = mark.target.first();
    await el.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {
      throw new Error(`Annotation ${i + 1} not found on ${page.url()}: ${mark.target.toString()}`);
    });
    await el.scrollIntoViewIfNeeded();
    const box = await el.boundingBox();
    if (!box) throw new Error(`Annotation ${i + 1} has no box on ${page.url()}`);
    const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
    boxes.push({ x: box.x + scroll.x, y: box.y + scroll.y, w: box.width, h: box.height, at: mark.at ?? 'top-left' });
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate((items) => {
    document.querySelectorAll('[data-doc-mark]').forEach((n) => n.remove());
    items.forEach((b, i) => {
      const ring = document.createElement('div');
      ring.dataset.docMark = '';
      Object.assign(ring.style, {
        position: 'absolute', left: `${b.x - 4}px`, top: `${b.y - 4}px`, width: `${b.w + 8}px`,
        height: `${b.h + 8}px`, border: '3px solid #a3158f', borderRadius: '8px',
        zIndex: '2147483646', pointerEvents: 'none', boxSizing: 'border-box',
      });
      const dot = document.createElement('div');
      dot.dataset.docMark = '';
      dot.textContent = String(i + 1);
      const size = 28;
      let left = b.x - size / 2 - 4;
      let top = b.y - size / 2 - 4;
      if (b.at === 'right' || b.at === 'top-right') left = b.x + b.w - size / 2 + 4;
      if (b.at === 'left' || b.at === 'right') top = b.y + b.h / 2 - size / 2;
      if (b.at === 'left') left = b.x - size - 8;
      Object.assign(dot.style, {
        position: 'absolute', left: `${Math.max(2, left)}px`, top: `${Math.max(2, top)}px`,
        width: `${size}px`, height: `${size}px`, borderRadius: '50%', background: '#a3158f',
        color: '#fff', font: '700 15px/28px system-ui, sans-serif', textAlign: 'center',
        boxShadow: '0 0 0 3px #fff, 0 2px 8px rgba(0,0,0,.35)', zIndex: '2147483647', pointerEvents: 'none',
      });
      document.body.append(ring, dot);
    });
  }, boxes);
}

/** Saves a screenshot to static/img/screens/<name>.png (full page unless told otherwise). */
export async function shoot(page: Page, name: string, fullPage = true) {
  const file = resolve(SCREENS_DIR, `${name}.png`);
  mkdirSync(dirname(file), { recursive: true });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: file, fullPage, animations: 'disabled' });
  await page.evaluate(() => document.querySelectorAll('[data-doc-mark]').forEach((n) => n.remove()));
}

export async function close(context: BrowserContext) {
  await context.close();
}

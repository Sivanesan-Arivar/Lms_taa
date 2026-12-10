// Survey pass: visits every route of every portal as its role and records what is on each page.
// Output (git-ignored) is used to write the docs from what the app really shows:
//   screenshots/.results/survey.json  [{ role, path, url, headings[], buttons[], links[], labels[] }]
import { test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RESULTS_DIR, URLS, settle, signedIn, type Role } from './support';

const ROUTES: Record<Role, { base: string; paths: string[] }> = {
  platform: { base: URLS.admin, paths: ['/', '/academies', '/website', '/users', '/audit-log', '/notifications', '/profile'] },
  academyAdmin: {
    base: URLS.admin,
    paths: ['/', '/users', '/academics', '/courses', '/assessments', '/question-bank', '/assignments', '/grading',
      '/attendance', '/timetable', '/calendar', '/materials', '/doubts', '/connect', '/admissions', '/admissions/form',
      '/reports', '/audit-log', '/website', '/settings', '/notifications', '/profile'],
  },
  teacher: {
    base: URLS.admin,
    paths: ['/', '/courses', '/assessments', '/question-bank', '/assignments', '/grading', '/attendance', '/timetable',
      '/calendar', '/materials', '/doubts', '/connect', '/reports', '/notifications', '/profile'],
  },
  student: {
    base: URLS.student,
    paths: ['/', '/courses', '/assessments', '/practice', '/assignments', '/results', '/attendance', '/timetable',
      '/calendar', '/materials', '/connect', '/notifications', '/profile'],
  },
  guardian: {
    base: URLS.guardian,
    paths: ['/', '/coursework', '/results', '/attendance', '/calendar', '/connect', '/admission', '/notifications', '/profile'],
  },
};

const found: unknown[] = [];

for (const role of Object.keys(ROUTES) as Role[]) {
  test(`survey ${role}`, async ({ browser }) => {
    const { context, page } = await signedIn(browser, role);
    for (const path of ROUTES[role].paths) {
      await page.goto(ROUTES[role].base + path);
      await settle(page);
      const info = await page.evaluate(() => {
        const text = (els: Element[]) =>
          [...new Set(els.map((e) => (e.getAttribute('aria-label') || (e as HTMLElement).innerText || '').trim().replace(/\s+/g, ' ')).filter(Boolean))];
        return {
          url: location.href,
          headings: text([...document.querySelectorAll('h1,h2,h3')]),
          buttons: text([...document.querySelectorAll('button,[role="tab"]')]).slice(0, 60),
          links: text([...document.querySelectorAll('nav a, aside a, header a')]).slice(0, 60),
          labels: text([...document.querySelectorAll('label,th')]).slice(0, 60),
        };
      });
      found.push({ role, path, ...info });
    }
    await context.close();
  });
}

test.afterAll(() => {
  mkdirSync(RESULTS_DIR, { recursive: true });
  writeFileSync(resolve(RESULTS_DIR, 'survey.json'), JSON.stringify(found, null, 2));
});

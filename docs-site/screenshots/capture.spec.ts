// Captures every documented screen from the running app, with numbered markers on real elements.
// Read-only: it opens pages, tabs and dialogs but never submits, saves or starts an exam.
// Writes static/img/screens/<group>/<name>.png and screenshots/.results/capture-report.json
//   [{ name, url, ok, marks, error? }]  (a screen whose markers could not be placed is still
//   saved without markers and reported, so the coverage report can list it).
import { test, type Browser, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RESULTS_DIR, URLS, annotate, settle, shoot, signedIn, type Mark, type Role } from './support';

interface Screen {
  name: string;
  path: string;
  /** Runs after the page loads: open a tab, a dialog, a detail page. */
  before?: (p: Page) => Promise<void>;
  marks?: (p: Page) => Mark[];
  fullPage?: boolean;
}

const report: { name: string; url: string; ok: boolean; marks: number; error?: string }[] = [];

// ---- Locator shorthands -------------------------------------------------------------------
const nav = (p: Page) => p.getByRole('navigation', { name: 'Main' }).or(p.locator('aside nav')).first();
const navLink = (p: Page, name: string | RegExp) => nav(p).getByRole('link', { name }).first();
const h1 = (p: Page) => p.locator('main h1, h1').first();
// Buttons, tabs and radio choices all count: several screens use role="tab" or role="radio".
const btn = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name }).or(p.getByRole('tab', { name })).or(p.getByRole('radio', { name })).first();
const dialog = (p: Page) => p.getByRole('dialog').first();
const signOut = (p: Page) => btn(p, 'Sign out');
const openFirst = (prefix: string, exclude?: string) => async (p: Page) => {
  const links = p.locator(`a[href^="${prefix}"]${exclude ? `:not([href^="${exclude}"])` : ''}`);
  await links.first().click();
  await settle(p);
};
const click = (name: string | RegExp) => async (p: Page) => {
  await btn(p, name).click();
  await settle(p);
};
const tab = (name: string | RegExp) => async (p: Page) => {
  await btn(p, name).click();
  await settle(p);
};

async function capture(page: Page, base: string, group: string, screens: Screen[]) {
  for (const s of screens) {
    const name = `${group}/${s.name}`;
    let error: string | undefined;
    let marks = 0;
    try {
      await page.goto(base + s.path);
      await settle(page);
      if (s.before) await s.before(page);
      if (s.marks) {
        const list = s.marks(page);
        marks = list.length;
        await annotate(page, list).catch((e: Error) => {
          error = e.message.split('\n')[0];
          marks = 0;
        });
      }
      await shoot(page, name, s.fullPage ?? true);
      report.push({ name, url: page.url(), ok: !error, marks, error });
    } catch (e) {
      report.push({ name, url: page.url(), ok: false, marks: 0, error: (e as Error).message.split('\n')[0] });
    }
  }
}

async function asRole(browser: Browser, role: Role, base: string, group: string, screens: Screen[], viewport?: { width: number; height: number }) {
  const { context, page } = await signedIn(browser, role, viewport);
  await capture(page, base, group, screens);
  await context.close();
}

async function signedOut(browser: Browser, base: string, group: string, screens: Screen[], viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport });
  await capture(await context.newPage(), base, group, screens);
  await context.close();
}

const PHONE = { width: 390, height: 844 };

// ---- Public website -----------------------------------------------------------------------
test('public website', async ({ browser }) => {
  await signedOut(browser, URLS.welcome, 'public', [
    {
      name: 'landing',
      path: '/',
      marks: (p) => [
        { target: p.locator('header').getByRole('link', { name: /Login/i }).first() },
        { target: p.locator('header').getByRole('link', { name: /Apply/i }).or(p.getByRole('link', { name: /Apply for admission/i })).first() },
      ],
    },
    { name: 'about', path: '/about' },
    { name: 'faculty', path: '/faculty' },
    { name: 'gallery', path: '/gallery' },
    {
      name: 'admission-form',
      path: '/admission',
      marks: (p) => [
        { target: p.getByText("Student's full name").first() },
        { target: p.getByText('Course', { exact: true }).first() },
        { target: p.getByText('Your full name').first() },
        { target: p.getByText('Email address').first() },
        { target: p.getByText('Choose a password').first() },
        { target: p.locator('form button[type="submit"]').first() },
      ],
    },
    {
      name: 'login',
      path: '/login',
      fullPage: false,
      marks: (p) => [
        { target: p.getByRole('radiogroup', { name: 'Who is signing in' }) },
        { target: p.locator('#login-email') },
        { target: p.locator('#login-password') },
        { target: p.getByRole('button', { name: /^Sign in/ }) },
        { target: p.getByRole('link', { name: /Forgot/i }).first() },
        { target: p.getByRole('link', { name: /Apply for admission/i }).first() },
      ],
    },
    {
      name: 'login-parent',
      path: '/login',
      fullPage: false,
      before: async (p) => {
        await p.getByRole('radio', { name: /Parent/ }).click();
      },
      marks: (p) => [{ target: p.getByRole('radio', { name: /Parent/ }) }],
    },
  ]);
  await signedOut(browser, URLS.welcome, 'public', [
    { name: 'login-phone', path: '/login', fullPage: false },
    { name: 'landing-phone', path: '/', fullPage: false },
  ], PHONE);
});

// ---- Signed-out portal pages --------------------------------------------------------------
test('staff sign-in and password pages', async ({ browser }) => {
  await signedOut(browser, URLS.admin, 'staff', [
    {
      name: 'login',
      path: '/login',
      fullPage: false,
      marks: (p) => [
        { target: p.locator('input[type="email"]') },
        { target: p.locator('input[type="password"]') },
        { target: p.locator('button[type="submit"]') },
        { target: p.getByRole('link', { name: /Forgot/i }).first() },
      ],
    },
    { name: 'forgot-password', path: '/forgot-password', fullPage: false },
  ]);
  await signedOut(browser, URLS.student, 'student', [{ name: 'forgot-password', path: '/forgot-password', fullPage: false }]);
});

// ---- Platform administrator ---------------------------------------------------------------
test('platform administrator', async ({ browser }) => {
  await asRole(browser, 'platform', URLS.admin, 'platform', [
    { name: 'dashboard', path: '/', marks: (p) => [{ target: nav(p), at: 'top-right' }, { target: h1(p) }, { target: signOut(p) }] },
    {
      name: 'academies',
      path: '/academies',
      marks: (p) => [{ target: btn(p, 'Add academy') }, { target: btn(p, /^Suspend/) }],
    },
    { name: 'academy-add', path: '/academies', before: click('Add academy'), marks: (p) => [{ target: dialog(p) }] },
    {
      name: 'website-design',
      path: '/website',
      marks: (p) => [
        { target: btn(p, 'Design') },
        { target: btn(p, 'Header') },
        { target: btn(p, 'Load original content') },
        { target: btn(p, 'Discard changes') },
        { target: btn(p, 'Save and publish') },
      ],
    },
    { name: 'website-header', path: '/website', before: tab('Header') },
    { name: 'website-top-banner', path: '/website', before: tab('Top banner') },
    { name: 'website-page-order', path: '/website', before: tab('Page order') },
    { name: 'website-login-page', path: '/website', before: tab('Login page') },
    { name: 'website-about', path: '/website', before: tab('About page') },
    { name: 'website-faculty', path: '/website', before: tab('Faculty page') },
    { name: 'website-gallery', path: '/website', before: tab('Gallery page') },
    { name: 'website-seo', path: '/website', before: tab('Search engines') },
    { name: 'website-pictures', path: '/website', before: tab('Pictures') },
    { name: 'connect', path: '/connect' },
    { name: 'my-account', path: '/settings' },
  ]);
});

// ---- Academy administrator ----------------------------------------------------------------
test('academy administrator', async ({ browser }) => {
  await asRole(browser, 'academyAdmin', URLS.admin, 'admin', [
    {
      name: 'dashboard',
      path: '/',
      marks: (p) => [
        { target: nav(p), at: 'top-right' },
        { target: h1(p) },
        { target: p.getByRole('heading', { name: 'What would you like to do?' }) },
        { target: signOut(p) },
      ],
    },
    {
      name: 'users',
      path: '/users',
      marks: (p) => [
        { target: btn(p, 'Add user') },
        { target: btn(p, 'Import students') },
        { target: btn(p, 'Export to Excel') },
        { target: btn(p, /^Suspend/) },
        { target: p.getByRole('heading', { name: 'Guardian links' }) },
        { target: btn(p, 'Link guardian to student') },
      ],
    },
    { name: 'user-add', path: '/users', before: click('Add user'), marks: (p) => [{ target: dialog(p) }] },
    { name: 'guardian-link', path: '/users', before: click('Link guardian to student'), marks: (p) => [{ target: dialog(p) }] },
    { name: 'members-import', path: '/members/import' },
    {
      name: 'academics',
      path: '/academics',
      marks: (p) => [{ target: btn(p, 'Add academic year') }, { target: btn(p, 'Add term') }, { target: btn(p, 'Add subject') }],
    },
    { name: 'classes', path: '/classes', marks: (p) => [{ target: h1(p) }] },
    {
      name: 'admissions',
      path: '/admissions',
      marks: (p) => [
        { target: btn(p, /All applications/) },
        { target: btn(p, /New$/) },
        { target: p.getByRole('searchbox').or(p.getByPlaceholder(/Search/i)).first() },
        { target: btn(p, 'Export to Excel') },
      ],
    },
    { name: 'admission-detail', path: '/admissions', before: openFirst('/admissions/', '/admissions/form') },
    {
      name: 'admission-form-editor',
      path: '/admissions/form',
      marks: (p) => [
        { target: p.getByRole('heading', { name: 'Courses offered' }) },
        { target: btn(p, 'Add course') },
        { target: p.getByRole('heading', { name: 'Standard questions' }) },
        { target: p.getByRole('heading', { name: 'Your own questions' }) },
        { target: btn(p, 'Add question') },
      ],
    },
    { name: 'reports', path: '/reports', marks: (p) => [{ target: btn(p, 'Export to Excel') }] },
    { name: 'audit-log', path: '/audit-log' },
    { name: 'my-account', path: '/settings', marks: (p) => [{ target: btn(p, 'Change password') }] },
    { name: 'website-refused', path: '/website' },
  ]);
  await asRole(browser, 'academyAdmin', URLS.admin, 'admin', [
    { name: 'dashboard-phone', path: '/', fullPage: false },
    { name: 'menu-phone', path: '/', fullPage: false, before: click('Open menu') },
  ], PHONE);
});

// ---- Teacher ------------------------------------------------------------------------------
test('teacher', async ({ browser }) => {
  await asRole(browser, 'teacher', URLS.admin, 'teacher', [
    { name: 'dashboard', path: '/', marks: (p) => [{ target: nav(p), at: 'top-right' }, { target: h1(p) }] },
    { name: 'classes', path: '/classes' },
    { name: 'academics', path: '/academics' },
    { name: 'courses', path: '/courses', marks: (p) => [{ target: btn(p, 'Add course') }] },
    { name: 'course-add', path: '/courses', before: click('Add course'), marks: (p) => [{ target: dialog(p) }] },
    { name: 'course-detail', path: '/courses', before: openFirst('/courses/') },
    {
      name: 'materials',
      path: '/materials',
      marks: (p) => [{ target: btn(p, 'Upload material') }],
    },
    { name: 'material-upload', path: '/materials', before: click('Upload material'), marks: (p) => [{ target: dialog(p) }] },
    {
      name: 'doubts',
      path: '/doubts',
      marks: (p) => [{ target: btn(p, 'Waiting') }, { target: btn(p, 'Answered') }, { target: btn(p, /^All$/) }, { target: btn(p, 'Send & next') }],
    },
    {
      name: 'connect',
      path: '/connect',
      marks: (p) => [
        { target: btn(p, /^Send$/) },
        { target: btn(p, 'Sent') },
        { target: btn(p, 'Test reminder') },
        { target: btn(p, 'Send notification') },
      ],
    },
    { name: 'connect-sent', path: '/connect', before: tab('Sent') },
    {
      name: 'question-bank',
      path: '/question-bank',
      marks: (p) => [{ target: btn(p, 'Import from Excel') }, { target: btn(p, 'Add question') }, { target: btn(p, /^Open for practice/) }],
    },
    { name: 'question-add', path: '/question-bank', before: click('Add question'), marks: (p) => [{ target: dialog(p) }] },
    { name: 'questions-import', path: '/questions/import' },
    { name: 'assessments', path: '/assessments', marks: (p) => [{ target: btn(p, 'Add assessment') }] },
    { name: 'assessment-add', path: '/assessments', before: click('Add assessment'), marks: (p) => [{ target: dialog(p) }] },
    { name: 'assessment-detail', path: '/assessments', before: openFirst('/assessments/') },
    {
      name: 'grading',
      path: '/grading',
      marks: (p) => [
        { target: p.getByRole('heading', { name: 'Exams and quizzes' }) },
        { target: p.getByRole('heading', { name: 'Homework (assignments)' }) },
      ],
    },
    {
      name: 'attempt-marking',
      // The Marking page lists only exams that have been taken, so its first one has attempts.
      path: '/grading',
      before: async (p) => {
        await openFirst('/assessments/')(p);
        await openFirst('/attempts/')(p);
      },
    },
    { name: 'assignments', path: '/assignments', marks: (p) => [{ target: btn(p, 'Add assignment') }] },
    { name: 'assignment-add', path: '/assignments', before: click('Add assignment'), marks: (p) => [{ target: dialog(p) }] },
    { name: 'assignment-detail', path: '/assignments', before: openFirst('/assignments/') },
    {
      name: 'attendance',
      path: '/attendance',
      marks: (p) => [
        { target: btn(p, 'Present') },
        { target: btn(p, 'Absent') },
        { target: btn(p, 'Late') },
        { target: btn(p, 'Excused') },
        { target: btn(p, 'Mark the rest present') },
        { target: btn(p, 'Save register') },
      ],
    },
    { name: 'timetable', path: '/timetable', marks: (p) => [{ target: btn(p, 'Add class time') }] },
    { name: 'timetable-add', path: '/timetable', before: click('Add class time'), marks: (p) => [{ target: dialog(p) }] },
    {
      name: 'calendar',
      path: '/calendar',
      marks: (p) => [{ target: btn(p, 'Month') }, { target: btn(p, 'List') }, { target: btn(p, 'Today') }, { target: btn(p, 'Next month') }],
    },
    { name: 'calendar-list', path: '/calendar', before: tab('List') },
    { name: 'reports', path: '/reports' },
    { name: 'my-account', path: '/settings' },
  ]);
});

// ---- Student ------------------------------------------------------------------------------
test('student', async ({ browser }) => {
  await asRole(browser, 'student', URLS.student, 'student', [
    {
      name: 'dashboard',
      path: '/',
      marks: (p) => [
        { target: nav(p), at: 'top-right' },
        { target: p.getByRole('heading', { name: 'Today' }) },
        { target: p.getByRole('heading', { name: 'Coming up' }) },
        { target: p.getByRole('heading', { name: 'Topics to revise' }) },
        { target: p.getByRole('heading', { name: 'My classes' }) },
      ],
    },
    { name: 'courses', path: '/courses' },
    { name: 'course-detail', path: '/courses', before: openFirst('/courses/') },
    { name: 'materials', path: '/materials', marks: (p) => [{ target: btn(p, 'Everything') }, { target: btn(p, 'Notes') }, { target: btn(p, 'Previous-year paper') }] },
    { name: 'assignments', path: '/assignments' },
    { name: 'assessments', path: '/assessments' },
    { name: 'results', path: '/results' },
    { name: 'practice', path: '/practice', marks: (p) => [{ target: btn(p, 'Practise') }, { target: btn(p, 'My weak topics') }] },
    { name: 'practice-weak-topics', path: '/practice', before: tab('My weak topics') },
    { name: 'attendance', path: '/attendance' },
    { name: 'timetable', path: '/timetable', marks: (p) => [{ target: btn(p, 'Day') }, { target: btn(p, 'Week') }] },
    { name: 'timetable-week', path: '/timetable', before: tab('Week') },
    { name: 'calendar', path: '/calendar' },
    { name: 'connect', path: '/connect', marks: (p) => [{ target: btn(p, 'Mark all as read') }, { target: btn(p, /^Unread/) }] },
    { name: 'profile', path: '/profile', marks: (p) => [{ target: btn(p, 'Change password') }] },
  ]);
  await asRole(browser, 'student', URLS.student, 'student', [
    { name: 'dashboard-phone', path: '/', fullPage: false },
    { name: 'menu-phone', path: '/', fullPage: false, before: click('Open menu') },
  ], PHONE);
});

// ---- Parent (guardian) --------------------------------------------------------------------
test('guardian', async ({ browser }) => {
  await asRole(browser, 'guardian', URLS.guardian, 'guardian', [
    { name: 'overview', path: '/', marks: (p) => [{ target: nav(p), at: 'top-right' }, { target: h1(p) }, { target: p.getByRole('heading', { name: 'Coming up' }) }] },
    { name: 'coursework', path: '/coursework' },
    { name: 'results', path: '/results', marks: (p) => [{ target: p.getByRole('heading', { name: 'Exams and quizzes' }) }, { target: p.getByRole('heading', { name: 'Topics to revise' }) }] },
    { name: 'attendance', path: '/attendance' },
    { name: 'calendar', path: '/calendar' },
    { name: 'connect', path: '/connect' },
    { name: 'admission', path: '/admission' },
    { name: 'profile', path: '/profile' },
  ]);
  await asRole(browser, 'guardian', URLS.guardian, 'guardian', [{ name: 'overview-phone', path: '/', fullPage: false }], PHONE);
});

test.afterAll(() => {
  mkdirSync(RESULTS_DIR, { recursive: true });
  writeFileSync(resolve(RESULTS_DIR, 'capture-report.json'), JSON.stringify(report, null, 2));
});

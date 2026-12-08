# Phase 3 report: academy and user management

Status: complete and running in the local Docker stack.

## What changed, by part

| Part | Change |
| --- | --- |
| Database schema | New tables `academic_years`, `terms`, `subjects`, `class_groups`, `class_students`, `guardian_links` (migration `20261204081117_academics`). Every table carries `academy_id`; links between them use composite `(academy_id, id)` foreign keys, so the database itself refuses a link across academies. Check constraints: a period must end after it starts; a guardian cannot be linked to themselves. |
| Backend module | `api/src/modules/academics` (years, terms, subjects, classes, class students, guardian links, "my children", "my classes"). `members` gained create, suspend and reactivate. `academies` gained rename and suspend. `middleware/auth.ts` now keeps one session cookie per portal. |
| Administration portal | Real pages for Users (add, suspend, guardian links), Academic Setup (years, terms, subjects), Classes (classes and their students) and Academies (system administrator). The menu shows only what the signed-in role can use. Teachers get a read-only view of academic records. |
| Student portal | Dashboard card "My classes". |
| Guardian portal | Dashboard card "My children" with each child's classes. |
| Docker services | `api`, `admin-web`, `student-web`, `guardian-web` rebuilt; `migrate` run once. `postgres` and `mailpit` unchanged. |

## Who can do what

| Action | System admin | Academy admin | Teacher | Student | Guardian |
| --- | --- | --- | --- | --- | --- |
| Create, rename, suspend academies | Yes | No | No | No | No |
| Add, suspend, reactivate users of own academy | No | Yes | No | No | No |
| Change years, terms, subjects, classes, enrolments, guardian links | No | Yes | No | No | No |
| Read years, terms, subjects, classes | No | Yes | Yes | No | No |
| See own classes | No | No | No | Yes | No |
| See own linked children | No | No | No | No | Yes |

The API enforces every row of this table. The menu filtering in the portal is a convenience only.

## One session per portal

Before this phase the three portals shared one cookie, so signing in as a student replaced an
administrator's session in the same browser and the administration portal answered "This is
not your portal". The API now sets `lms_session_admin`, `lms_session_student` or
`lms_session_guardian`, chosen by comparing the request's `Origin` with the configured portal
addresses. A request from a portal reads only that portal's cookie. Choosing a cookie grants
nothing: the token inside is verified exactly as before, and CSRF and origin checks are
unchanged. Existing sessions from before the change must sign in once more.

## Interface scale

The whole interface is scaled from one value (`html { font-size: 15px }` in each portal's
`src/index.css`). The sidebar, top bar and page padding were tightened, the page background is
now the grey canvas with white cards, and panel scrollbars are thin.

## Verification

| Check | Result |
| --- | --- |
| API unit tests | 17 pass |
| API integration tests (real PostgreSQL) | 63 pass, including cross-academy rejection at the API and at the database, and independent portal sessions |
| Administration portal tests | 17 pass (menu per role, add a subject with CSRF token, teacher read-only) |
| Student and guardian portal tests | 12 pass each |
| Type checks | pass in all four projects |
| Live check in a browser | Signed in as academy admin: created year 2026/27, class Grade 7A, enrolled the demo student. Signed in to the student portal in the same browser without losing the admin session; "My classes" shows Grade 7A. |

## Known limits

- Lists show the first 100 records; paging controls for long lists come with the reports work.
- A user is added with an initial password typed by the administrator; an emailed invitation is not built.
- Removing a user is done by suspending them; records are never deleted.
- The dashboards still show the delivery plan and system status; they become real summaries as later phases add data.

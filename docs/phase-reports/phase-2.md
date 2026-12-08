# Phase 2 Report — Authentication, Roles and Tenant Isolation

Date: 4 December 2026. Status: **built and verified locally.**

## What was built

| Area | Result |
|---|---|
| Sign-in | Email and password. Passwords are stored as Argon2id hashes. |
| Session | Random 256-bit token in an `HttpOnly`, `SameSite=Lax` cookie (`lms_session`). Only its SHA-256 hash is stored. 30 minutes idle, 12 hours absolute. Nothing is kept in browser storage. |
| CSRF | Every POST, PATCH and DELETE needs the session's CSRF token in `X-CSRF-Token`, and a browser `Origin` must be one of the three portals. |
| Rate limiting | Failed sign-ins are limited per account and per address (HTTP 429). |
| Password reset | Single-use link, stored hashed, 30-minute expiry. The answer is the same whether or not the email exists. Changing or resetting a password signs out other browsers. |
| Roles | `SYSTEM_ADMIN` (flag on the user), and per-academy memberships: `ACADEMY_ADMIN`, `TEACHER`, `STUDENT`, `GUARDIAN`. One person can hold different roles in different academies. |
| Tenant isolation | Tenant tables are reached only through a client that adds the session's academy to every query (`api/src/lib/tenant.ts`). Another academy's record returns 404. |
| Audit log | Sign-ins, failed sign-ins, password changes, academy creation, membership creation and status changes. |
| Portals | Sign-in, sign-out, forgot-password and reset-password screens in all three. A signed-in account whose role belongs elsewhere sees a "not your portal" screen and none of the portal's pages. |
| Administration portal | Users page (members of the administrator's academy) and Audit Log page, both read from the API. |
| Layout | The portal frame now fills the whole browser window. |

New API endpoints under `/api/v1`: `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`, `POST /auth/active-membership`, `POST /auth/password/change`, `POST /auth/password/forgot`, `POST /auth/password/reset`, `GET|POST /academies` (system administrator), `GET|POST /members`, `GET|PATCH /members/:id` (academy administrator), `GET /audit-logs` (academy administrator).

## What changed, by component

| Component | Change |
|---|---|
| `api/` | Auth middleware and module, members, academies and audit modules, tenant-scoped client, mailer, seed script. Prisma upgraded from 6 to 7. |
| Database | New tables `users`, `academy_memberships`, `sessions`, `password_reset_tokens`, `audit_logs` (migration `20261204055453_auth`). |
| `admin-web/`, `student-web/`, `guardian-web/` | Session provider and guard, sign-in and password pages, signed-in user and sign-out in the top bar. |
| Docker | New development-only `mailpit` service (caught email at http://localhost:8025). New `api` settings for cookies, mail and seeding. |

## Verification

All of the following were run on this machine.

| Check | Result |
|---|---|
| API unit tests | 17 pass |
| API integration tests against a real PostgreSQL test database | 48 pass (21 authentication, 27 isolation) |
| Isolation suite with tenant scoping deliberately disabled | 9 tests fail, as they should; scoping was then restored |
| Portal tests | 12 pass in each portal (36 total) |
| Type check, all four projects | pass |
| `npm audit` in `api/` | 0 findings (Phase 1 had 4 high) |
| Migration applied by the `migrate` job | "All migrations have been successfully applied" |
| All six containers | healthy |

Live check against the running containers, signing in from each portal's origin:

| Request | Result |
|---|---|
| Student signs in from the student portal | 200; cookie is `HttpOnly; SameSite=Lax` |
| Student or guardian reads members or the audit log | 403 |
| North administrator lists members | 4 members, all from North |
| North administrator reads or suspends a South member | 404 |
| North administrator changes data without the CSRF token, or from another origin | 403 |
| Academy administrator opens platform administration | 403 |
| No session | 401 |
| After sign-out, the same cookie | 401 |

A browser check confirmed that an unauthenticated visit to `/courses` goes to the sign-in page, returns to `/courses` after signing in, and that the layout fills a 1680×950 window.

## Not verified

- **Production stack not started** (needs a domain, TLS certificates and an SMTP server). In production the cookie is `Secure` and shared across the portals through `COOKIE_DOMAIN`; that path is covered by a unit test only.
- **Password-reset email through the mail catcher** was not exercised by hand; the reset flow is covered by integration tests with a captured message.
- **No browser test suite.** Portal behaviour is covered by component tests.

## Known limits

- **Rate-limit counters are in memory**, so they reset when the API restarts and are per container. Fine for one API container; a shared store is needed before running several.
- **The administration menu is the same for every role.** Teachers see entries they cannot use; the API refuses them. Role-based menus come with user management in Phase 3.
- **Switching academy affects every open tab**, because the three portals share one session.
- **The development cookie is not `Secure`**, because local development is plain HTTP. Production sets it.
- **An administrator who adds an existing email** attaches that person to their academy without changing the person's name or password.
- **Tenant scoping covers direct queries on tenant tables.** Code must not reach tenant rows through a relation of a non-tenant table; the isolation suite is the check for this.

## First accounts

`docker compose run --rm api node dist/scripts/seed.js --demo` creates the system administrator and two demo academies (North, South) with one user of each role. Emails follow `<role>@<academy>.example`, for example `student@north.example`. Passwords come from `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD` in `.env`.

## Running the tests

```bash
cd api
npm test                                   # no database needed
TEST_DATABASE_URL=postgresql://lms:<password>@localhost:5432/lms_test npm run test:integration
```

The integration suite creates and migrates the `lms_test` database itself and refuses any database whose name does not end in `_test`.

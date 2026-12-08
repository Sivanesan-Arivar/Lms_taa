# Phase 1 Report — Independent Application Shells

Date: 4 December 2026. Status: **built and verified locally; awaiting approval before Phase 2.**

## What was built

| Item | Result |
|---|---|
| Three independent React applications | `admin-web/`, `student-web/`, `guardian-web/` (React 19, TypeScript, Vite, Tailwind) |
| One independent Node.js API | `api/` (Express 5, TypeScript, Prisma 6, Zod, pino, helmet, Swagger UI) |
| PostgreSQL service | `postgres:17-alpine` with a named volume and `pg_isready` health check |
| Dockerfiles | one per project; each builds from its own folder only |
| Docker Compose | `docker-compose.yml` (development) and `docker-compose.prod.yml` (production with reverse proxy) |
| Health checks | `/healthz` on each portal, `/api/v1/health` and `/api/v1/ready` on the API |
| Environment configuration | root `.env.example` plus one per project; no secrets committed |
| User interface | shared look taken from the supplied reference image: sidebar, top bar, cards; the student portal includes a sample course page in that layout |

Each portal shows a dashboard with a live status card (portal, API, database) fetched through its own typed API client, and a placeholder page for every section a later phase delivers.

## Changes from the Phase 0 proposal

1. **Fully separate projects instead of an npm workspace.** Requested during Phase 1. There is no root `package.json` and no `packages/shared`. Each project carries its own copy of the API contracts in `src/contracts/`; `infrastructure/scripts/sync-contracts.mjs` copies the API's canonical version to the portals and has a `--check` mode to detect drift.
2. **The development Compose file runs built images**, not hot-reload dev servers. Hot reload is available by running a project directly with `npm run dev`.
3. **One table was added now** (`academies`, the tenant root) so the migration job has a real migration to apply.
4. **The accent colour is `#4361EE`**, slightly darker than the reference, so white text on it meets WCAG AA contrast.

## Verification

All of the following were run on this machine.

| Check | Result |
|---|---|
| Type check, all four projects | pass |
| Unit tests | 27 pass: API 9, each portal 6 |
| Production build, each portal separately | pass |
| `docker compose up -d --build` | 5 services healthy; `migrate` exited 0 with "All migrations have been successfully applied" |
| `GET /api/v1/health` | 200 |
| `GET /api/v1/ready` | 200, `database: up` |
| `GET /healthz` on ports 5173, 5174, 5175 | 200 each |
| Each portal serves its own page | titles "Administration Portal", "Student Portal", "Guardian Portal" |
| API documentation at `/api/v1/docs/` | 200 |
| CORS | portal origin allowed with credentials; an unlisted origin receives no allow header |
| Rebuild `student-web` only | `admin-web` and `guardian-web` kept the same image and start time |
| Recreate `postgres` and `api` containers | a seeded database row and a file in `/app/uploads` were both still present |
| Frontend to database | from the `student-web` container the host `postgres` does not resolve; from `api` it connects |
| Contract copies | `sync-contracts.mjs --check` reports all three portals in sync |
| Both Compose files | `docker compose config` valid |

The seeded test data (an academy named "Persistence Check" and `storage/uploads/persistence-check.txt`) is still in place and can be deleted.

## Not verified

- **The production stack was not started.** `docker-compose.prod.yml` and the proxy configuration pass validation, but running them needs a domain and TLS certificates.
- **No browser test suite yet.** The student course page was checked by screenshot against the reference image; Playwright tests begin with the first real user flow in Phase 2.

## Known issues

- **`npm audit` reports 4 high-severity findings in `api/`**, all in dependencies of the Prisma 6 command-line tool (`effect`, `deepmerge-ts`). Clearing them needs a Prisma major-version upgrade, which changes how the client is configured. The three portals report 0 findings.
- **Building all four images at once failed once** on this machine: three builds hit `ETXTBSY` while installing esbuild and one hit a network reset. Building the services one at a time (`docker compose build api`, then each portal) succeeded immediately. Two earlier parallel builds had worked, so this looks intermittent.
- **Upload folder ownership on Linux.** The API runs as the non-root `node` user (uid 1000). On a Linux host the uploads directory must be writable by that uid: `chown -R 1000:1000 /srv/lms/uploads`.
- **Database passwords with URL-special characters** (`@ : / ?`) must be percent-encoded, because the password is placed into `DATABASE_URL`.

## Decisions needed

1. Approval to start Phase 2 (authentication, roles, memberships, tenant isolation).
2. Product name and logo. The portals show the placeholder "Academy LMS".
3. Whether to upgrade Prisma now to clear the audit findings, or schedule it for the hardening phase.

## Phase 2 will change

| Area | Change |
|---|---|
| `api/` | auth module, session cookies, CSRF, role and membership checks, tenant-scoped data access, audit log |
| Database | users, sessions, memberships, password-reset tokens, audit log |
| All three portals | login, logout, password reset, redirect to the correct portal, signed-in user in the top bar |
| Tests | cross-tenant isolation suite with two seeded academies |

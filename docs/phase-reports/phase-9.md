# Phase 9 report: production hardening and release

Status: complete. API version 1.0.0 is running in the local Docker stack. The production
stack (`docker-compose.prod.yml`) has been validated as a configuration but has not been
deployed to a server: that needs a domain, TLS certificates and a mail server.

## What changed, by part

| Part | Change |
| --- | --- |
| Backend API | A request limit for every caller, counted per signed-in session (per address when signed out), set by `API_RATE_LIMIT_PER_MINUTE` (default 600). Expired sessions and password-reset links are deleted hourly. The OpenAPI description at `/api/v1/docs` now covers all 94 operations, with request and response shapes generated from the shared contracts and the access rule of each. |
| All three portals | A Content-Security-Policy and a Permissions-Policy on every response. "Profile & Settings" (administration: "My Account") shows the account and changes the password. Menu entries without a page behind them are gone; no "delivered in Phase N" pages remain. |
| Database schema | None. |
| Docker services | The portal images take the API address for the policy from the same build argument as the bundle. `LOGIN_RATE_LIMIT_MAX` and `API_RATE_LIMIT_PER_MINUTE` are passed to `api` in both Compose files. All four images rebuilt. |
| Operations | `infrastructure/scripts/backup.sh` and `restore.sh`. `docs/deployment.md`: first deployment, upgrades, rollback, backups, restore check, restore, daily tasks, and the limits to know. |

## Verification

| Check | Result |
| --- | --- |
| API unit tests | 19 pass. New: the OpenAPI list is compared with the routes declared in the code, so a route cannot be added without being described. |
| API integration tests | 96 pass. New: a session over its request limit gets 429 while another session and the health check are unaffected. |
| Portal tests | Administration 19, student 15, guardian 13 pass. Type checks pass in all four projects. |
| Dependency audit | `npm audit` reports 0 known vulnerabilities in each of the four projects. |
| Contract copies | `sync-contracts.mjs --check`: the three portal copies match the API's. |
| Security headers | Each portal answers with the Content-Security-Policy, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, Referrer-Policy and Permissions-Policy. In a browser, signing in and using the student portal under the policy produced no policy violation. |
| Backup and restore drill (local stack) | `backup.sh` wrote the database dump, the uploads archive and checksums; the checksums verified; `restore.sh --verify` restored the dump into a scratch database (3 academies, 9 users, 6 migrations) and removed it. |
| Production Compose file | `docker compose -f docker-compose.prod.yml config` accepts it with the required variables set. |

Not exercised: `restore.sh --replace` (it overwrites the live database, so it was not run
against the working data), the production proxy with real certificates, and outgoing mail
through a real mail server.

## Definition of done

| Requirement | Where it is shown |
| --- | --- |
| Each frontend builds independently | Three projects with their own `package.json`, lock file and Dockerfile; each image was built on its own (Phase 1 and every phase since). |
| Each frontend has a separate Docker service | `admin-web`, `student-web`, `guardian-web` in both Compose files. |
| The API is separate from the frontends | `api/` project and `api` service; the portals hold only copies of the contract schemas. |
| PostgreSQL is a separate service | `postgres` service with its own volume. |
| Uploaded media persists across container recreation | Phase 4: a PDF was still served after the `api` container was recreated. The files are on the host, outside any container. |
| Frontends cannot access the database directly | The portals are static files with no database driver or credentials; in production `postgres` is on a network the portals are not attached to and publishes no port. |
| All protected API endpoints enforce authorization | Every route except the health checks, sign-in and password reset checks the session and role before touching data; refusals are covered in each module's integration tests (96 tests). |
| Tenant isolation is tested | `isolation.int.test.ts` (19 tests) plus cross-academy cases in every later module's tests. |
| A student can take and submit an assessment through `student-web` | Phase 6. |
| An authorized teacher can grade it through `admin-web` | Phase 6. |
| A guardian can view the linked child's published results through `guardian-web` | Phase 8. |
| Database migrations, backups and restores are documented | `docs/deployment.md`. |
| Independent frontend updates do not delete database or media data | The portal images were rebuilt and replaced several times during Phases 7 to 9; the earlier quiz result, course and uploaded PDF were all still there afterwards. |

## Not built, compared with the brief and the Phase 0 plan

These are stated here so nothing is assumed to exist:

- **Notifications and announcements** in the student and guardian portals.
- **Guardian data policy per academy** ("only data permitted by academy policy"): a linked
  guardian sees attendance, results, coursework and calendar; an academy cannot yet narrow that.
- **Object storage for uploads** (the brief's second storage option). Only the local
  persistent directory is implemented.
- **PostgreSQL row-level security**, planned as an extra barrier. Isolation rests on the
  API's scoped queries and composite foreign keys, both tested.
- **A load test.**
- **Shared rate-limit counters.** The limits live in the API process, which is correct for one
  API container only.
- **Retakes and extra time** for assessments, **partial credit**, **per-lesson attendance**,
  **report export**, and **malware scanning** of uploads.
- **Product name and logo**: the portals still show the placeholder "Academy LMS".

## Before going live

1. Deploy with `docs/deployment.md` on a server with a domain and certificates.
2. Send a password-reset email through the real mail server.
3. Schedule `backup.sh`, copy the files off the server, and run `restore.sh --verify`.
4. Decide which items in the list above are needed before real students use it.

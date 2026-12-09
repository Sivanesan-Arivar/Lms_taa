# LMS Platform — Phase 0 Architecture Proposal

Status: **Phase 0 approved; Phase 1 built** (see `docs/phase-reports/phase-1.md`). Section 2 was revised during Phase 1: the applications are fully separate projects, not an npm workspace.

Source requirements: [`docs/reference/requirements.txt`](reference/requirements.txt). UI reference: [`docs/reference/ui-reference.webp`](reference/ui-reference.webp).

---

## 1. Applications and services

Seven Docker services. Four are built from this repository, each with its own Dockerfile and image.

| Service | Kind | Built from | Talks to | Published in production |
|---|---|---|---|---|
| `admin-web` | React + TS + Vite, served by nginx | `admin-web` | `api` over HTTPS | via proxy, `admin.<domain>` |
| `student-web` | React + TS + Vite, served by nginx | `student-web` | `api` over HTTPS | via proxy, `student.<domain>` |
| `guardian-web` | React + TS + Vite, served by nginx | `guardian-web` | `api` over HTTPS | via proxy, `guardian.<domain>` |
| `api` | Node + Express + TS + Prisma | `api` | `postgres`, upload storage | via proxy, `api.<domain>` |
| `postgres` | PostgreSQL 17 | official image | — | never |
| `proxy` | nginx reverse proxy, TLS | `infrastructure/nginx` | all four apps | ports 80 / 443 |
| `migrate` | one-shot job, `prisma migrate deploy` | the `api` image | `postgres` | never |

`minio` is defined in a Compose profile that is off by default (storage option 2, see section 7).

### Application diagram

```mermaid
flowchart LR
  subgraph Browsers
    A[Admin / Teacher]
    S[Student]
    G[Guardian]
  end

  subgraph Public["Public network (80/443)"]
    P[proxy - nginx, TLS, security headers]
  end

  subgraph Internal["Internal Docker network"]
    AW[admin-web]
    SW[student-web]
    GW[guardian-web]
    API[api - /api/v1]
    DB[(postgres)]
    UP[/uploads volume/]
    MIG[migrate job]
  end

  A --> P
  S --> P
  G --> P
  P -->|admin.domain| AW
  P -->|student.domain| SW
  P -->|guardian.domain| GW
  P -->|api.domain| API
  API --> DB
  API --> UP
  MIG --> DB
```

The three frontends are static bundles. They hold no database credentials and no storage credentials, and have no network route to `postgres`: it sits on a `data` network that only `api` and `migrate` join.

### Docker networks and volumes

```mermaid
flowchart TB
  subgraph edge[network: edge]
    proxy
    admin-web
    student-web
    guardian-web
    api
  end
  subgraph data[network: data - internal only]
    api2[api]
    postgres
    migrate
  end
  postgres --- V1[(volume: pgdata)]
  api2 --- V2[(bind mount: /srv/lms/uploads to /app/uploads)]
```

- `pgdata` and the uploads directory are the only stateful locations. Rebuilding or recreating any application container leaves both untouched.
- Development: `docker-compose.yml` publishes the frontends on `5173` (admin), `5174` (student), `5175` (guardian), the API on `4000`, and Postgres on `127.0.0.1:5432` only.
- Production: `docker-compose.prod.yml` publishes only the proxy. Postgres has no published port.
- Every service has a health check: `GET /healthz` on each nginx frontend, `GET /api/v1/health` (liveness) and `/api/v1/ready` (checks the database) on the API, `pg_isready` on Postgres.

Independent operations this layout supports:

```text
docker compose build student-web && docker compose up -d --no-deps student-web   # student only
docker compose up -d --no-deps guardian-web                                      # guardian only
docker compose restart api                                                       # data untouched
docker compose run --rm migrate                                                  # controlled migration step
```

---

## 2. Repository structure

One repository holding four fully separate projects. There is no root `package.json` and no workspace: each project has its own `package.json`, lock file, `node_modules` and Dockerfile, and builds from its own folder alone.

```text
LMS_TAA/
├── admin-web/      src/ public/ Dockerfile nginx.conf package.json package-lock.json vite.config.ts .env.example README.md
├── student-web/    (same shape, fully independent)
├── guardian-web/   (same shape, fully independent)
├── api/            src/ prisma/ tests/ Dockerfile package.json package-lock.json .env.example README.md
├── infrastructure/
│   ├── nginx/      production reverse-proxy configuration, TLS certificates (git-ignored)
│   └── scripts/    sync-contracts.mjs
├── storage/        README.md, uploads/ (git-ignored)
├── docs/           architecture.md, phase-reports/
├── docker-compose.yml          (development)
├── docker-compose.prod.yml     (production)
├── .env.example
└── README.md
```

Rules:

- Each frontend has its own routes, layouts, API client, components, tests and environment file. Frontends do not import from each other or from `api`.
- The API contracts (Zod response schemas, role types) live in `src/contracts/` in every project. `api/src/contracts` is the canonical copy; `infrastructure/scripts/sync-contracts.mjs` copies it to the portals, and its `--check` mode fails when a copy has drifted. No business logic and no React components are shared.
- Each Dockerfile's build context is its own folder, so a change in `guardian-web` cannot affect the `student-web` image.

Frontend stack per app: React 19, React Router, TanStack Query, Tailwind CSS, Vitest + Testing Library. API tests: Vitest + Supertest against a real Postgres test database. End-to-end: Playwright, added in the phase that delivers each flow.

---

## 3. Backend API ownership

The API is a modular monolith: one deployable, with one folder per module. Each module owns its routes, Zod schemas, service layer and tables. Only the service layer touches Prisma.

| Module | Base path under `/api/v1` | Owns | Consumers |
|---|---|---|---|
| auth | `/auth` | sessions, password reset | all three |
| academies | `/academies` | academies, settings, policy | admin |
| users | `/users`, `/memberships` | users, memberships, guardian links | admin |
| academics | `/academic-years`, `/classes`, `/subjects` | years, terms, classes, subjects | admin |
| courses | `/courses`, `/lessons`, `/enrollments` | courses, modules, lessons, progress | admin, student, guardian (read) |
| media | `/media` | file metadata, authorized streaming | admin, student |
| assessments | `/question-banks`, `/assessments`, `/attempts` | questions, assessments, attempts, answers | admin, student |
| grading | `/grades` | grades, publication | admin, student (read), guardian (read) |
| assignments | `/assignments`, `/submissions` | assignments, submissions | admin, student |
| attendance | `/attendance` | sessions, records | admin, student (read), guardian (read) |
| calendar | `/calendar` | events | all three |
| notifications | `/announcements`, `/notifications` | announcements, per-user notifications | all three |
| reports | `/reports` | read-only aggregates, exports | admin, guardian (permitted) |
| audit | `/audit-logs` | audit trail | admin |

Request pipeline, in order:

```text
request id + logging → helmet / CORS allow-list → cookie parse → authenticate (session)
→ CSRF check (unsafe methods) → resolve academy context → membership + role check
→ Zod validation → route handler → service (ownership checks, tenant-scoped queries)
→ centralized error handler
```

API contract:

- Success: `{ "data": ..., "meta": { "page", "pageSize", "total" } }` (`meta` on lists only).
- Error: `{ "error": { "code", "message", "details": [{ "path", "message" }] } }`.
- Status codes: 400 validation, 401 unauthenticated, 403 forbidden, 404 not found **or not in your tenant**, 409 conflict, 422 business rule, 429 rate limit.
- Lists: `?page=&pageSize=&sort=&q=` plus documented filters.
- OpenAPI is generated from the Zod schemas and served at `/api/v1/docs`.
- Breaking changes go to `/api/v2`; `/api/v1` stays until all three frontends have moved.

---

## 4. Authentication between applications

**Chosen approach: server-side sessions in an HttpOnly cookie.** No tokens in `localStorage`.

| Aspect | Decision |
|---|---|
| Credential | Opaque random 256-bit session ID. Only its SHA-256 hash is stored, in the `Session` table. |
| Cookie | One per portal: `lms_session_admin`, `lms_session_student`, `lms_session_guardian`, chosen from the request `Origin`; `HttpOnly; Secure; SameSite=Lax; Path=/; Domain=.<domain>`. One browser can hold a session in each portal. |
| Development | `localhost` on different ports is same-site, so the same mechanism works without `Secure`. |
| CSRF | Double-submit token (`lms_csrf` cookie + `X-CSRF-Token` header) on every unsafe method, plus an `Origin` allow-list check. |
| CORS | Exact allow-list of the three portal origins, `credentials: true`. No wildcards. |
| Expiry | 30 minutes idle (sliding), 12 hours absolute. Configurable per academy later. |
| Revocation | Logout deletes the session row. Password change or reset, and deactivating a user, delete all of that user's sessions. |
| Passwords | Argon2id. Login rate-limited per IP and per account. |
| Password reset | Single-use token, stored hashed, 30-minute expiry. The response is identical whether or not the email exists. Emails go to a local mail catcher in development. |
| Portal redirect | Login returns the user's memberships and roles. If the role does not belong in the current portal, the frontend redirects to the right one. |

A portal is only a user interface. Opening `admin-web` as a student gains nothing: every API call is authorized by the session's user, membership and role, never by which frontend sent it.

Requirement for this design: all four hostnames share one registrable domain. If the portals must later live on unrelated domains, the fallback is a short-lived access token held in memory plus a rotating refresh cookie scoped to the API host. This would be documented and built only if needed.

---

## 5. Roles, permissions and tenant isolation

### Roles

| Role | Scope | Portal |
|---|---|---|
| `SYSTEM_ADMIN` | whole platform, can create academies | admin-web |
| `ACADEMY_ADMIN` | one academy | admin-web |
| `TEACHER` | assigned courses and classes inside one academy | admin-web (reduced navigation) |
| `STUDENT` | own records inside one academy | student-web |
| `GUARDIAN` | linked children only, policy-permitted data | guardian-web |

A user is one global identity. Roles are attached through `AcademyMembership (userId, academyId, role)`, so one person can be a teacher in one academy and a guardian in another. `SYSTEM_ADMIN` is a platform flag on the user, not a membership.

### Isolation model

Shared database, shared schema, with an `academyId` column on every tenant-owned table. Four layers:

1. **Context resolution.** The academy comes from the session's active membership. An `academyId` sent by the browser is used only to *select* among the user's own memberships and is rejected if the user has none there.
2. **Scoped data access.** Services receive a tenant-scoped Prisma client (a client extension) that injects `academyId` into every read and write on tenant models. A query that omits tenant scope fails rather than returning everything.
3. **Ownership checks in the service layer.** Teacher: must be assigned to the course or class. Student: `studentId` equals their own profile. Guardian: an active `GuardianLink` to that student, and the academy policy must permit the data type. Results and grades are visible to students and guardians only once `publishedAt` is set.
4. **Database constraints.** Child tables reference parents with composite foreign keys `(academyId, parentId)`, so a row in academy A cannot point at a row in academy B even if application code has a bug.

PostgreSQL row-level security is planned as a further layer in the production-hardening phase.

Cross-tenant IDs return **404**, not 403, so the existence of other tenants' records is not revealed. The same rules apply to exports and media downloads, which are served only through authorized API endpoints.

### Audit log

`AuditLog (academyId, actorUserId, action, entityType, entityId, before, after, ip, createdAt)` is append-only. It records user and membership changes, role changes, enrollment changes, assessment publication, every grade creation and change, result publication, guardian links, and policy changes.

### Isolation tests (required to pass from Phase 2)

Two seeded academies, with users of every role in each. An automated suite asserts that each role is denied for: another academy's IDs in path, query and body; another student's records; an unlinked child; an unassigned course; unpublished results; and another tenant's media. The same checks are run from each frontend's session.

---

## 6. Database ER diagram

Every table has `id` (UUID), `createdAt`, `updatedAt`. Tables marked `T` carry `academyId`.

```mermaid
erDiagram
  Academy ||--o{ AcademyMembership : has
  User ||--o{ AcademyMembership : holds
  User ||--o{ Session : has
  User ||--o{ PasswordResetToken : has
  AcademyMembership ||--o| StudentProfile : "student role"
  AcademyMembership ||--o| TeacherProfile : "teacher role"
  AcademyMembership ||--o| GuardianProfile : "guardian role"
  GuardianProfile ||--o{ GuardianLink : has
  StudentProfile ||--o{ GuardianLink : "linked child"

  Academy ||--o{ AcademicYear : has
  AcademicYear ||--o{ Term : has
  AcademicYear ||--o{ ClassGroup : has
  Academy ||--o{ Subject : has
  ClassGroup ||--o{ ClassStudent : has
  StudentProfile ||--o{ ClassStudent : in

  Subject ||--o{ Course : covers
  ClassGroup ||--o{ Course : "taught to"
  Course ||--o{ CourseTeacher : has
  TeacherProfile ||--o{ CourseTeacher : assigned
  Course ||--o{ Enrollment : has
  StudentProfile ||--o{ Enrollment : enrolled
  Course ||--o{ CourseModule : has
  CourseModule ||--o{ Lesson : has
  Lesson ||--o{ LessonMedia : uses
  MediaAsset ||--o{ LessonMedia : in
  Lesson ||--o{ LessonProgress : tracked
  StudentProfile ||--o{ LessonProgress : has

  Course ||--o{ QuestionBank : has
  QuestionBank ||--o{ Question : has
  Question ||--o{ QuestionOption : has
  Course ||--o{ Assessment : has
  Assessment ||--o{ AssessmentQuestion : includes
  Question ||--o{ AssessmentQuestion : "used in"
  Assessment ||--o{ Attempt : has
  StudentProfile ||--o{ Attempt : takes
  Attempt ||--o{ AttemptAnswer : has
  AssessmentQuestion ||--o{ AttemptAnswer : answers
  Attempt ||--o| Grade : "graded as"

  Course ||--o{ Assignment : has
  Assignment ||--o{ Submission : has
  StudentProfile ||--o{ Submission : submits
  Submission ||--o| Grade : "graded as"

  ClassGroup ||--o{ AttendanceSession : has
  AttendanceSession ||--o{ AttendanceRecord : has
  StudentProfile ||--o{ AttendanceRecord : for

  Academy ||--o{ CalendarEvent : has
  Academy ||--o{ Announcement : has
  User ||--o{ Notification : receives
  Academy ||--o{ MediaAsset : owns
  Academy ||--o{ AuditLog : records
```

Key columns and constraints:

| Table | Notable columns | Constraints and indexes |
|---|---|---|
| `User` | email, passwordHash, isSystemAdmin, status | unique(lower(email)) |
| `Session` | userId, tokenHash, activeMembershipId, lastSeenAt, expiresAt | unique(tokenHash), index(userId) |
| `AcademyMembership` T | userId, role, status | unique(academyId, userId, role) |
| `GuardianLink` T | guardianId, studentId, relationship, status | unique(guardianId, studentId) |
| `Course` T | subjectId, classGroupId, title, status | index(academyId, status) |
| `Enrollment` T | courseId, studentId, status | unique(courseId, studentId) |
| `MediaAsset` T | storageKey, driver, mimeType, sizeBytes, checksum, uploadedById | unique(storageKey) |
| `Assessment` T | type (QUIZ/TEST/EXAM), opensAt, closesAt, durationMinutes, maxAttempts, status, resultsPublishedAt | index(academyId, courseId, opensAt) |
| `Attempt` T | assessmentId, studentId, startedAt, deadlineAt, submittedAt, status | unique(assessmentId, studentId, attemptNo) |
| `AttemptAnswer` T | attemptId, assessmentQuestionId, response (JSON), savedAt, autoScore, manualScore | unique(attemptId, assessmentQuestionId) — makes autosave an upsert |
| `Grade` T | attemptId or submissionId, score, maxScore, gradedById, publishedAt | check: exactly one of attemptId / submissionId |
| `AttendanceRecord` T | sessionId, studentId, status | unique(sessionId, studentId) |
| `AuditLog` T | see section 5 | index(academyId, createdAt), index(entityType, entityId) |

Timed assessments are enforced by the server: `deadlineAt` is fixed when the attempt starts, saves after the deadline are rejected, and an attempt past its deadline is closed automatically. The browser timer is display only.

All changes go through Prisma migrations committed to the repository and applied by the `migrate` job.

---

## 7. File storage plan

MVP uses **Option 1, local persistent storage**, behind an abstraction.

```ts
interface StorageDriver {
  put(key: string, body: Readable, meta: { mimeType: string; size: number }): Promise<void>;
  getStream(key: string, range?: { start: number; end: number }): Promise<Readable>;
  delete(key: string): Promise<void>;
  getSignedUrl?(key: string, ttlSeconds: number): Promise<string>;
}
```

- `LocalDiskDriver` now; `S3Driver` (MinIO or any S3-compatible service) later, selected by `STORAGE_DRIVER`. Course and assessment modules depend only on the interface.
- Host directory `/srv/lms/uploads` in production (`./storage/uploads` in development), mounted at `/app/uploads` in the `api` container only.
- Storage keys are `<academyId>/<yyyy>/<mm>/<uuid>.<ext>`. Original filenames are kept only as metadata.
- PostgreSQL stores metadata and ownership in `MediaAsset`. No binary content goes into the database.
- Uploads: streamed to disk, with a MIME allow-list, a per-type size limit and a checksum.
- Downloads: `GET /api/v1/media/:id/content`. The API checks academy, enrollment or teaching assignment, then streams with HTTP Range support so video and audio can seek. Files are never served from a public static path.
- Backups: the uploads directory is backed up separately from the database (section 9).

---

## 8. UI design direction

Taken from the supplied screenshot. Its layout and visual style are used; its brand name, logo and photographs are not, since they belong to someone else's design.

| Element | Specification |
|---|---|
| Page | light grey canvas `#EEF0F4`, application in a white rounded shell |
| Primary colour | blue `#4B6BFB`; active navigation is a solid blue pill with white text |
| Text | near-black `#14161F` headings, grey `#6B7280` secondary |
| Borders | 1px `#E7E9EE`, card radius 12–16px, minimal shadow |
| Typeface | Poppins (self-hosted), 600 for headings, 400/500 for body |
| Left sidebar | ~230px, collapsible: logo, search, grouped navigation with small uppercase section labels, promotional or status card at the bottom |
| Top bar | page title on the left; search, notification bell and user menu (avatar, name, role) on the right |
| Content | main column plus a ~380px right rail of cards |
| Components | media player with custom controls, numbered lesson timeline with progress bars, accordion-style content list with coloured type icons, metadata rows, progress bars, rating and level chips |

How each portal uses it:

- **student-web** follows the screenshot most closely: Dashboard, Courses, Assignments, Exams & Quizzes, Results, Attendance, Calendar, Notifications, Profile. The course page is the screenshot's layout: player, lesson contents, and a completion rail.
- **admin-web** uses the same shell with denser tables and forms. Navigation is filtered by role; teachers see only their courses, classes, grading and attendance.
- **guardian-web** uses the same shell with a child selector in the top bar and a shorter menu: Overview, Attendance, Results, Progress, Calendar, Announcements.

Design tokens (colours, radii, spacing, font) are defined as a Tailwind preset and copied into each app, so the portals look consistent without sharing component code. The screenshot's "AI Tools" and "Pro Plan" items are not in the requirements and are left out.

---

## 9. Operations

- **Configuration:** `.env.example` at the root and per app. Secrets are supplied through environment variables only; nothing secret is committed. Vite variables contain only public values such as `VITE_API_URL`.
- **Development vs production:** `docker-compose.yml` runs each built image and publishes every service on its own local port (hot reload is available by running a project directly with `npm run dev`); `docker-compose.prod.yml` adds the reverse proxy, publishes only ports 80 and 443, and gives Postgres no published port.
- **Migrations:** `docker compose run --rm migrate` before starting a new `api` version. The API does not migrate on start.
- **Backups:** `infrastructure/scripts/backup.sh` runs `pg_dump` in custom format and archives the uploads directory, each timestamped; `restore.sh` checks a dump in a scratch database or restores both. The procedure is in [deployment.md](deployment.md).
- **Logging:** structured JSON to stdout with a request ID, user ID and academy ID. Passwords, cookies and tokens are never logged.
- **Proxy in production:** TLS, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, a Content-Security-Policy per portal, and upload size limits.

---

## 10. Scope and phases

> This table is the plan as approved in Phase 0. What each phase actually delivered, and what was left out (notifications, guardian policy settings, row-level security, a load check), is recorded in [phase-reports/](phase-reports/), ending with [phase-9.md](phase-reports/phase-9.md).

The "existing LMS implementation phases" mentioned in the requirements were not in this folder, so the roadmap below is derived from the requirements' Phase 3 list.

| Phase | Deliverable | Apps | API modules | Schema | Docker |
|---|---|---|---|---|---|
| 0 | This document | — | — | — | — |
| 1 | Independent shells, Compose, health checks, UI shell from the screenshot | all three | health | none | all services |
| 2 | Login, logout, reset, sessions, roles, memberships, tenant isolation and its test suite | all three | auth, users (minimal), audit | User, Session, Academy, Membership, tokens, AuditLog | api, migrate |
| 3 | Academy and user management, academic configuration, guardian links | admin | academies, users, academics | profiles, years, terms, classes, subjects, links | api, admin-web |
| 4 | Courses, lessons, persistent media, enrollments, student course view | admin, student | courses, media | course, lesson, media, enrollment, progress | api, admin-web, student-web, uploads |
| 5 | Question banks and assessment authoring | admin | assessments | bank, question, assessment | api, admin-web |
| 6 | Timed attempts with autosave, grading, result publication | student, admin | assessments, grading | attempt, answer, grade | api, student-web, admin-web |
| 7 | Attendance, assignments and submissions, calendar, notifications | admin, student | attendance, assignments, calendar, notifications | matching tables | api, admin-web, student-web |
| 8 | Guardian portal features and reports | guardian, admin | reports, guardian read endpoints | policy settings | api, guardian-web |
| 9 | Hardening: row-level security, rate limits, CSP, backup and restore drill, load check, release documentation | all | all | RLS policies | proxy, prod Compose |

**MVP** is Phases 1–6 plus the guardian results view from Phase 8. That is the shortest path to the definition of done: a student submits an assessment in `student-web`, a teacher grades it in `admin-web`, and a guardian sees the published result in `guardian-web`.

Not in the MVP: MinIO, live classes, payments, email delivery beyond password reset, mobile apps, single sign-on.

---

## 11. Decisions needed with approval

1. **Product name and logo** for the portals. A neutral placeholder will be used until one is given.
2. ~~npm workspaces as the monorepo tool~~ — decided during Phase 1: fully separate projects (section 2).
3. **Cookie sessions on a shared parent domain** (section 4). This assumes the four hostnames will be subdomains of one domain.
4. **Session lifetimes:** 30 minutes idle, 12 hours absolute.
5. **Monorepo root** is this folder rather than a nested `lms-platform/` directory.
6. **The earlier LMS phase roadmap**, if one exists, so section 10 can be aligned with it.

# Documentation website: analysis and plan

Plan for a separate, searchable documentation website for the Thamarai Achievers Academy LMS,
built with Docusaurus, with screenshots taken automatically by Playwright from the running
application. Nothing is documented that is not in the source code or visible in the running app.

## 1. What the project is (from the source)

| Part | Folder | Facts checked |
|---|---|---|
| API | `api/` | Node + Express + Prisma, 17 feature modules (`academics`, `academies`, `admissions`, `assessments`, `audit`, `auth`, `courses`, `health`, `library`, `marking`, `members`, `notifications`, `reports`, `schoollife`, `shared`, `site`, `timetable`), 42 Prisma models, OpenAPI document in `api/src/docs/openapi.ts` served by Swagger UI at `/api/v1/docs`, 20 integration test files |
| Staff portal | `admin-web/` (port 5173) | About 30 routes: dashboard, academies, users, members/import, academics (years, terms, subjects, classes, guardian links), courses, assessments, question bank, assignments, grading, attendance, timetable, calendar, materials, doubts, Connect, admissions (+ form editor), reports, audit log, website editor (about, faculty, gallery, events), settings, notifications, profile, login, password reset |
| Student portal | `student-web/` (5174) | Dashboard, courses + lesson, assessments + attempt, practice, assignments, results, attendance, timetable, calendar, materials, Connect, notifications, profile |
| Guardian portal | `guardian-web/` (5175) | Overview, child's coursework, results, attendance, calendar, Connect, admission, notifications, profile |
| Public website | `welcome-web/` (5170) | Landing, about, faculty, gallery, admission form, login (Student / Parent) |
| Infrastructure | `infrastructure/`, `docker-compose*.yml` | Postgres 17, one-shot `migrate`, `api`, `mailpit` (dev), four nginx frontends, prod reverse proxy template, `backup.sh`, `restore.sh`, `sync-contracts.mjs` |

Roles (from `MembershipRole` plus the platform flag): platform administrator, academy
administrator, teacher, student, guardian. Demo accounts exist for each in two academies (North,
South) via `seed.js --demo`.

Existing written material to reuse (checked against code before reuse): `docs/GUIDE.md`
(672 lines, user flows), `docs/architecture.md` (Phase 0 proposal, partly outdated),
`docs/deployment.md`, `docs/CONVENTIONS.md`, `README.md`, `.env.example`.

## 2. Decisions

| Decision | Choice | Why |
|---|---|---|
| Framework | Docusaurus 3 (TypeScript config) | Requested; sidebar, MDX for annotated screenshots, Mermaid diagrams |
| Location | New top-level project `docs-site/` with its own `package.json` and Dockerfile | Matches "every app is its own project and image" |
| Search | `@easyops-cn/docusaurus-search-local` (offline full-text) | No external service (Algolia) and no data leaves the server |
| Diagrams | `@docusaurus/theme-mermaid` | Diagrams live as text next to the docs, reviewable in git |
| API reference | Export `openApiDocument` to `docs-site/static/openapi.json` with a small script, render with `docusaurus-plugin-openapi-docs` | Generated from the code, so it cannot drift |
| Screenshots | Playwright script `docs-site/screenshots/capture.ts` signs in as each demo role against the local Docker stack and saves PNGs (desktop 1440 px, plus 390 px phone for key screens) | Re-runnable after UI changes |
| Annotations | Numbered markers drawn by the capture script (overlay injected before the shot, positioned from real element locators), with a matching numbered list in the page | Numbers always point at real elements; a missing element fails the run |
| Data in screenshots | Demo seed data only (`@north.example` accounts) | No real student data in docs |

## 3. Site structure

```text
docs-site/docs/
  intro.md                          what the LMS is, who uses which portal
  getting-started/                  portals and addresses, signing in, passwords, phones
  user-guide/
    student/                        one page per student screen (annotated)
    guardian/                       one page per guardian screen
    teacher/                        courses, assessments, question bank, grading, attendance, materials, doubts, Connect
    public-website/                 landing, admission form, login
  admin-guide/
    academy-admin/                  users, members import, academics, class teachers, admissions, reports, audit log, website editor, settings
    platform-admin/                 academies, website
    roles-and-permissions.md        matrix built from API role checks
  workflows/                        Mermaid flowcharts + step lists: admission, exam lifecycle, homework, attendance, doubts, password reset, sign-in routing
  developer/
    architecture.md  folder-structure.md  backend.md  frontend.md  contracts.md
    database.md (ER diagram from schema.prisma)  tenant-isolation.md  testing.md  conventions.md
  api/                              generated from openapi.json
  deployment/
    local-setup.md  environment-variables.md (every var in .env.example)  docker.md
    networking-and-proxy.md  production.md  backups-and-restore.md  upgrades.md  troubleshooting.md
  faq.md
```

## 4. Phases (each ends with validation)

| Phase | Work | Validation |
|---|---|---|
| 1 | Scaffold `docs-site/`, theme in academy brand colours, search, Mermaid, Dockerfile | `npm run build` passes, search index built |
| 2 | Playwright capture script: sign-in per role, page list, annotation overlay, phone shots | Every listed screen captured; run fails on a missing element |
| 3 | User manuals: getting started, student, guardian, teacher, public website | Each step checked against the page component and the screenshot |
| 4 | Admin documentation: academy admin, platform admin, roles and permissions matrix | Matrix checked against the access checks in API routes |
| 5 | Workflow diagrams for every role and major feature | Each flow traced through routes and services |
| 6 | Developer docs, generated API reference, ER diagram | Paths and models counted against `openapi.ts` and `schema.prisma` |
| 7 | Deployment guides: local, env vars, Docker, proxy, production, backups, troubleshooting, FAQ | Every var in `.env.example` covered; commands checked against compose files and scripts |
| 8 | Final check: broken-link build, layout at 390 px, gap report | Build with `onBrokenLinks: 'throw'` passes; `docs-site/COVERAGE.md` lists anything incomplete |

## 5. Known limits up front

- Screens in a state the demo data does not reach (an empty list, an error, an email in Mailpit)
  are captured only if the script can produce that state; otherwise they are listed in the
  coverage report, never mocked up.
- `docs/architecture.md` is a Phase 0 proposal; the developer docs are written from the current
  code, and differences are noted.
- Production-only pieces (TLS certificates, real SMTP, the prod proxy) cannot be screenshotted
  locally; they are documented from `docker-compose.prod.yml` and `infrastructure/nginx`.

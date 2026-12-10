# Code conventions: Thamarai Achievers Academy LMS

How the code is organised and the rules every change follows. Keep this file short and true:
when a rule changes, change it here in the same commit.

## 1. Projects

| Folder | What it is | Talks to |
|---|---|---|
| `api/` | Node + Express + Prisma. The only service that reads or writes PostgreSQL and uploaded files. | Database, file storage, mail |
| `admin-web/` | Staff portal: platform administrator, academy administrators, teachers | API only |
| `student-web/` | Student portal | API only |
| `guardian-web/` | Parent (guardian) portal | API only |
| `welcome-web/` | Public website, Student/Parent login, admission form | API only |
| `docs-site/` | Documentation website (Docusaurus); screenshots captured from the running app by Playwright. See [docs-site/README.md](../docs-site/README.md) | Nothing at run time |
| `infrastructure/` | Reverse proxy, contract sync, backup and restore scripts | — |
| `docs/` | Guide, architecture, deployment, next steps, these rules; `docs/reference/` holds the original requirements and UI reference | — |

Each frontend is an independent project (own `package.json`, build, Docker image). There is no
shared package: code shared between portals is copied on purpose and kept small.

## 2. API (`api/src`)

```text
contracts/        request and response shapes (zod). The ONLY canonical copy.
config/           environment settings
lib/              cross-cutting helpers: tenant scope, storage, mail, audit, errors
middleware/       auth, CSRF
modules/<feature>/
  <feature>.routes.ts   mounts the feature's routers (one per feature, used by app.ts)
  <part>.routes.ts      HTTP handlers for one part of the feature
  <part>.service.ts     queries, checks and shaping; no Express objects
modules/shared/   helpers every module uses: access (roles, scope, audit), errors, uploads, format
docs/openapi.ts   one entry per route
```

Rules:

1. **Tenant scope.** Every query on academy data goes through `scope(auth)` from
   `modules/shared/access.ts`. A new academy-owned model is added to `TENANT_MODELS` in
   `lib/tenant.ts` in the same change. The academy id comes from the session, never the request.
2. **Validate at the edge.** Parse `req.body`, `req.query` and `req.params` with a contract schema
   before using them. Never trust a client-sent role, academy or owner id.
3. **Errors** use `notFound`, `invalid`, `conflict` from `modules/shared/errors.ts`; a record of
   another academy is always "not found".
4. **Audit** every change staff make (`audit(req, auth, 'thing.changed', 'Model', id)`).
5. **Migrations** are SQL files in `prisma/migrations/<timestamp>_<name>/`, generated with
   `prisma migrate diff` against the previous schema. Never edit an applied migration.
6. **Every route** has an entry in `docs/openapi.ts` and an integration test in
   `tests/integration/<feature>.int.test.ts` covering success, refusal and academy isolation.

## 3. Contracts

`api/src/contracts` is the source of truth. After changing it run
`node infrastructure/scripts/sync-contracts.mjs`, which copies it into every portal's
`src/contracts`. Never edit a portal's copy. `--check` fails if a copy has drifted.

## 4. Frontends (`<portal>/src`)

```text
api/            client (fetch with cookie + CSRF) and shared query hooks
components/     shared UI used by several pages (Modal, Pill, ResourceSection, shell/…)
config/         navigation (menu), portal URLs, brand
contracts/      synced copy of the API contracts (do not edit)
lib/            small pure helpers (dates, errors, files, initials…), unit-tested next to them
pages/<feature>/
  index.ts          exports the feature's pages; App.tsx imports from here
  <Name>Page.tsx    one routed page
  <Name>.tsx        components used only by this feature
  <name>.ts         pure helpers for this feature
session/        session provider and route guards
tests/          feature and page tests (<Feature>.test.tsx)
App.tsx         routes only
```

Rules:

1. **One folder per feature** under `pages/`, imported through its `index.ts`. No page files
   loose in `pages/` except the dashboard, profile and placeholder.
2. **Components** are `PascalCase.tsx`; helpers `camelCase.ts`; tests `<Feature>.test.ts(x)` in
   `src/tests/` (pure helper tests may sit next to the helper in `lib/`).
3. **Data** is read with TanStack Query through `api/client.ts` and parsed with the contract
   schema; never `fetch` directly from a component.
4. **Plain text only**: never `dangerouslySetInnerHTML`. User text is shown with
   `whitespace-pre-wrap`.
5. **Style** with the Tailwind tokens in `index.css` (`bg-primary`, `text-ink`, `text-muted`,
   `border-line`, `bg-primary-soft`, `bg-danger-soft`, …) and `lucide-react` icons. Every page
   works at 390 px wide without sideways scrolling.
6. **Accessibility**: buttons are `<button>`, icon-only buttons have `aria-label`, forms have
   labels, live errors use `role="alert"`.
7. **Each file starts with a one-line comment** saying what it is for.

## 5. Sign-in and roles

| Role | Signs in at | Portal |
|---|---|---|
| Platform administrator | staff portal `/login` | admin-web |
| Academy administrator | staff portal `/login` | admin-web |
| Teacher | staff portal `/login` (invited by the academy administrator) | admin-web |
| Student | website Login → Student Login | student-web |
| Parent (guardian) | website Login → Parent Login, or after applying for admission | guardian-web |

Staff never sign in on the public website; the API refuses it. Access is decided by the API on
every request; menus only hide what would be refused.

## 6. Before every commit

1. `npx tsc --noEmit -p .` and `npx vitest run` in every project you touched (PowerShell on
   Windows). API integration tests: `npm run test:integration` with `TEST_DATABASE_URL` set.
2. `node infrastructure/scripts/sync-contracts.mjs --check`.
3. Update `docs/GUIDE.md` when a screen or flow changes, and `docs/NEXT-STEPS.md` when a planned
   item is done. When a screen changes, also update its page in `docs-site/docs/` and re-run
   `npm run screenshots` in `docs-site/`; when a route changes, run `npm run openapi` there.
4. Commit messages follow Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`).
   Work happens on `dev`; `main` is updated through a pull request.
5. Never commit `.env`, uploads, backups or database dumps.

# LMS Platform

A multi-tenant learning management system for Thamarai Achievers Academy, built as five separate projects plus a database.

**Start with [docs/GUIDE.md](docs/GUIDE.md)**: how to run it, every user's flow, managing the website, security, settings, deployment and troubleshooting. **What to do next** (before going live, and features to build) is in [docs/NEXT-STEPS.md](docs/NEXT-STEPS.md). **Changing the code?** Follow [docs/CONVENTIONS.md](docs/CONVENTIONS.md): folder layout, API and frontend rules, and the checks to run before every commit.

| Folder | What it is | Docker service | Local URL |
|---|---|---|---|
| [`welcome-web/`](welcome-web/README.md) | Public website and the login page for students and parents; content edited in the administration portal | `welcome-web` | http://localhost:5170 |
| [`admin-web/`](admin-web/README.md) | Administration portal (platform admin, academy admin, teacher) and the Website editor | `admin-web` | http://localhost:5173 |
| [`student-web/`](student-web/README.md) | Student portal | `student-web` | http://localhost:5174 |
| [`guardian-web/`](guardian-web/README.md) | Parent / guardian portal | `guardian-web` | http://localhost:5175 |
| [`api/`](api/README.md) | Backend API, the only service that touches the database and uploads | `api`, `migrate` | http://localhost:4000/api/v1 |
| — | PostgreSQL 17 | `postgres` | 127.0.0.1:5432 (development only) |

Students and parents sign in on the website's login page and are sent to their portal; staff sign in on the administration portal. Each project has its own `package.json`, lock file, `node_modules`, Dockerfile, environment file and tests. Nothing is shared at build time.

**Status:** all nine phases are built; the API is version 1.0.0. What each phase delivered, how it was checked and what it leaves out is in [docs/phase-reports/](docs/phase-reports/), ending with the release report [phase-9.md](docs/phase-reports/phase-9.md). The design is in [docs/architecture.md](docs/architecture.md); deployment, backups and restores are in [docs/deployment.md](docs/deployment.md).

## What it does

| Portal | For | Sections |
|---|---|---|
| Website | everyone | courses, results, online classroom, FAQs, contact, login page (all editable) |
| Administration | platform administrators, academy administrators, teachers | website editor, academies, users, academic set-up, classes, courses and media, question bank, assessments, grading, assignments, attendance, calendar, reports, audit log |
| Student | students | dashboard, courses, assignments, timed exams and quizzes, results, attendance, calendar |
| Guardian | parents and guardians | overview, attendance, results, coursework and calendar of each linked child |

Every record belongs to one academy. The API takes the academy from the signed-in session, never from the request, and answers 404 for another academy's records.

## Requirements

- Docker with Docker Compose v2
- Node.js 22 or newer (only for running a project outside Docker)

## Run everything in Docker

```bash
cp .env.example .env          # then set POSTGRES_PASSWORD
docker compose up -d --build
docker compose ps             # every service should be "healthy"; migrate exits with 0
```

Then open the website at http://localhost:5170 (portals at the URLs above). API documentation is at http://localhost:4000/api/v1/docs.

## Work on one application

```bash
docker compose build student-web                 # rebuild only the student portal
docker compose up -d --no-deps student-web       # replace only its container
docker compose restart api                       # restart the API; data is untouched
docker compose run --rm migrate                  # apply database migrations
docker compose logs -f api                       # structured JSON logs
```

Outside Docker, each project runs on its own:

```bash
cd student-web
npm install
cp .env.example .env
npm run dev          # also: npm test, npm run typecheck, npm run build
```

The API needs Postgres running (`docker compose up -d postgres`) and its own `api/.env`.

## Where data lives

| Data | Location | Survives container recreation |
|---|---|---|
| Database | Docker volume `lms_pgdata` | yes |
| Uploaded files | [`storage/uploads/`](storage/README.md) on the host, mounted at `/app/uploads` in `api` | yes |

`docker compose down` keeps both. Only `docker compose down -v` deletes the database volume.

## API contracts

The response schemas and role types live in `src/contracts/` in every project. `api/src/contracts` is the canonical copy.

```bash
node infrastructure/scripts/sync-contracts.mjs           # copy api -> the portals and the website
node infrastructure/scripts/sync-contracts.mjs --check   # fail if a copy has drifted
```

## Tests

```bash
cd api && npm test                    # unit tests, no database needed
cd api && npm run test:integration    # needs TEST_DATABASE_URL pointing at an empty test database
cd admin-web && npm test              # likewise student-web, guardian-web, welcome-web
```

## Production

`docker-compose.prod.yml` adds an nginx reverse proxy with TLS, publishes only ports 80 and 443, keeps Postgres on an internal network, and runs migrations as an explicit step. [docs/deployment.md](docs/deployment.md) covers the first deployment, upgrades, rollback, backups (`infrastructure/scripts/backup.sh`) and restores (`infrastructure/scripts/restore.sh`).

## Repository layout

```text
welcome-web/  admin-web/  student-web/  guardian-web/  api/     the five projects
infrastructure/nginx/      production reverse-proxy configuration
infrastructure/scripts/    contract sync, backup and restore scripts
storage/uploads/           uploaded media (git-ignored)
docs/                      complete guide, architecture, deployment guide and phase reports
docker-compose.yml         development stack
docker-compose.prod.yml    production stack
```

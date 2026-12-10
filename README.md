# LMS Platform

A multi-tenant learning management system for Thamarai Achievers Academy, built as five separate projects plus a database.

**Guides:**

- **Installing it?** Follow [Installation](#installation) below.
- **[docs.md](docs.md)**: running a second, separate Docker stack (`lms2`), the addresses and demo accounts, and how the system administrator manages academies and their administrators.
- **[doc2.md](doc2.md)**: the whole system from the start, with 36 screenshots: the system administrator adds an academy administrator, who creates users, the academic year, a class, a quiz and homework; the student does the work; it is marked; the student and the parent see the results.
- **Reviewing the latest changes?** Follow [Review steps](#review-steps) below.

## Review steps

What changed in this round, and how to check each part yourself in about 20 minutes. Start
from a fresh install ([Installation](#installation), steps 1 to 5, with `--demo`), so the only
academy is **Thamarai Achievers Academy**.

**What changed**

| Area | Change |
|---|---|
| System administrator | Can add an administrator to an existing academy, sees each academy's administrators (avatars, count, full list), and lands on Academies (no Dashboard). |
| Forms | When the server refuses a form, the message names the problem (for example "Password must be at least 12 characters") instead of "Request validation failed". |
| Academy creation | If the first administrator cannot be added, the academy is not left behind half-created. |
| Demo data | The seed creates only Thamarai Achievers Academy; South Academy is gone. |
| Bug fix | Opening **Teachers** on a class with no teachers no longer shows "Something went wrong". |

**Steps** (✓ = what you should see)

| # | Sign in as | Do this | ✓ |
|---|---|---|---|
| 1 | System administrator (`SEED_ADMIN_EMAIL`) at http://localhost:5173 | Sign in | You land on **Academies**; the menu has Academies, Website, My Account (no Dashboard). The only academy is Thamarai. |
| 2 | System administrator | **Add administrator** on Thamarai's row; try a password of 5 characters first | The form is not sent: the password field asks for at least 12 characters. |
| 3 | System administrator | Enter a full name, a new email and a password of 12+ characters; **Add administrator** | The window closes and the *Administrators* column shows **2 administrators**; clicking it lists both with name, email and status. |
| 4 | The new academy administrator | Sign in at http://localhost:5173; **Users** → **Add user** three times: a teacher (no password), a student and a guardian (with passwords) | Each appears in the list as *Active*. The teacher's invitation email is in Mailpit (http://localhost:8025). |
| 5 | Academy administrator | **Users** → **Link guardian to student** (relationship: Mother) | The link is listed under *Guardian links*. |
| 6 | Academy administrator | **Academic Setup**: add academic year `2026/27` (with dates) and subject `Mathematics` | Both are listed. |
| 7 | Academy administrator | **Classes** → **Add class** `Grade 10 A`; **Students** → add the student; **Teachers** → assign the teacher | The Teachers window opens without an error ("No teacher assigned yet"); afterwards the row shows 1 student and the teacher's name. |
| 8 | Academy administrator | **Question Bank**: one multiple-choice and one written question; **Assessments**: a quiz with both for Grade 10 A, **Publish**. **Assignments**: a homework for Grade 10 A, **Publish**. | Both are listed as published. |
| 9 | The student, at http://localhost:5170 → **Student Login** | Take the quiz and hand it in; hand in the homework | The quiz shows *Handed in · waiting for marks*. |
| 10 | Academy administrator | **Marking** → **Start marking**: give the written answer marks, **Save marks**; then mark the homework with points and feedback | The total appears (for example 6 / 6); the page ends with "Nothing is waiting to be marked". |
| 11 | The student, then the guardian (http://localhost:5170 → **Parent Login**) | Open results and homework | Both see the same marks and the homework feedback. |

Every step, with a screenshot of each screen, is in [doc2.md](doc2.md). Automated checks: `cd api && npm test`,
`npm run test:integration` (needs `TEST_DATABASE_URL`), and `npm test` in `admin-web`,
`student-web` and `guardian-web`. At the time of writing: 25 API unit tests, 181 integration
tests and 144 portal tests, all passing.

| Folder | What it is | Docker service | Local URL |
|---|---|---|---|
| [`welcome-web/`](welcome-web/README.md) | Public website and the login page for students and parents; content edited in the administration portal | `welcome-web` | http://localhost:5170 |
| [`admin-web/`](admin-web/README.md) | Administration portal (platform admin, academy admin, teacher) and the Website editor | `admin-web` | http://localhost:5173 |
| [`student-web/`](student-web/README.md) | Student portal | `student-web` | http://localhost:5174 |
| [`guardian-web/`](guardian-web/README.md) | Parent / guardian portal | `guardian-web` | http://localhost:5175 |
| [`api/`](api/README.md) | Backend API, the only service that touches the database and uploads | `api`, `migrate` | http://localhost:4000/api/v1 |
| — | PostgreSQL 17 | `postgres` | 127.0.0.1:5432 (development only) |

Students and parents sign in on the website's login page and are sent to their portal; staff sign in on the administration portal. Each project has its own `package.json`, lock file, `node_modules`, Dockerfile, environment file and tests. Nothing is shared at build time.

**Status:** all nine phases are built; the API is version 1.0.0.

## What it does

| Portal | For | Sections |
|---|---|---|
| Website | everyone | courses, results, online classroom, FAQs, contact, login page (all editable) |
| Administration | platform administrators, academy administrators, teachers | website editor, academies, users, academic set-up, classes, courses and media, question bank, assessments, grading, assignments, attendance, calendar, reports, audit log |
| Student | students | dashboard, courses, assignments, timed exams and quizzes, results, attendance, calendar |
| Guardian | parents and guardians | overview, attendance, results, coursework and calendar of each linked child |

Every record belongs to one academy. The API takes the academy from the signed-in session, never from the request, and answers 404 for another academy's records.

## Installation

A complete local installation, from nothing to signed in. About 15 minutes, most of it building images.

### 1. What you need

| Need | Why |
|---|---|
| Docker Desktop (Windows, macOS) or Docker Engine (Linux) with Docker Compose v2 | Runs the database, API and the four web applications |
| Git | To get the code |
| Node.js 22 or newer | Only to run a project outside Docker, run tests, or generate passwords as shown below |
| About 4 GB of free memory and 5 GB of disk | Building the images |
| Free ports 4000, 5170, 5173, 5174, 5175, 5432 and 8025 | One per service (see the table at the top) |

### 2. Get the code

```bash
git clone git@github.com:Sivanesan-Arivar/Lms_taa.git
cd Lms_taa
git checkout dev
```

### 3. Create the `.env` file

```bash
cp .env.example .env
```

Open `.env` and set every value marked `CHANGE_ME`:

| Setting | What to put |
|---|---|
| `POSTGRES_PASSWORD` | A long random password for the database |
| `SEED_ADMIN_EMAIL` | The platform administrator's email (default `admin@platform.example`) |
| `SEED_ADMIN_PASSWORD` | The platform administrator's password: at least 12 characters |
| `SEED_DEMO_PASSWORD` | The password every demo account gets (development only): at least 12 characters |
| `ADMISSIONS_ACADEMY_SLUG` | The academy that receives website admission applications: `thamarai` for the demo; empty closes online applications |

To generate a random password:

```bash
node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"
```

`SMTP_URL` is also marked `CHANGE_ME`, but only production uses it: locally every email goes to Mailpit, so it can
stay as it is. The other settings (ports, upload size, rate limits, CORS origins) work as they are for a local
installation. Never commit `.env`.

`POSTGRES_PASSWORD` is used only when the database is first created. Changing it later needs a fresh database
(see [Start again with a fresh database](#start-again-with-a-fresh-database)).

### 4. Build and start

On a small machine, build the images one at a time, then start everything:

```bash
docker compose build api
docker compose build welcome-web
docker compose build admin-web
docker compose build student-web
docker compose build guardian-web
docker compose up -d
```

(`docker compose up -d --build` does the same in one step if the machine has enough memory.)

Start-up creates the database, and the one-shot `migrate` service applies every migration and then exits.
Check that it worked:

```bash
docker compose ps                                  # every service "healthy"; migrate is not listed once it has exited
docker compose ps -a migrate                       # migrate: "Exited (0)"
curl http://localhost:4000/api/v1/health           # {"data":{"status":"ok","service":"api",...}}
```

### 5. Create the first accounts

```bash
docker compose exec api node dist/scripts/seed.js --demo
```

This creates the platform administrator from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` and, with `--demo`, the Thamarai
Achievers Academy demo with one account of every role. Leave out `--demo` on a real installation: it then creates only the
platform administrator. It is safe to run again; existing accounts are left as they are.

| Account | Role | Password | Signs in at |
|---|---|---|---|
| `admin@platform.example` (or your `SEED_ADMIN_EMAIL`) | Platform administrator | `SEED_ADMIN_PASSWORD` | http://localhost:5173/login |
| `academy-admin@thamarai.example` | Academy administrator, Thamarai Achievers Academy | `SEED_DEMO_PASSWORD` | http://localhost:5173/login |
| `teacher@thamarai.example` | Teacher, Thamarai Achievers Academy | `SEED_DEMO_PASSWORD` | http://localhost:5173/login |
| `student@thamarai.example` | Student, Thamarai Achievers Academy | `SEED_DEMO_PASSWORD` | http://localhost:5170/login → **Student Login** |
| `guardian@thamarai.example` | Parent of that student | `SEED_DEMO_PASSWORD` | http://localhost:5170/login → **Parent Login** |

### 6. Open it

| What | Address |
|---|---|
| Public website, and the login for students and parents | http://localhost:5170 |
| Administration portal (staff sign in here; never on the website) | http://localhost:5173 |
| Student portal | http://localhost:5174 |
| Parent portal | http://localhost:5175 |
| API documentation (Swagger) | http://localhost:4000/api/v1/docs |
| Mailpit: every email the system sends locally, such as password resets | http://localhost:8025 |

The demo accounts start empty: no classes, courses or exams. Sign in as the academy administrator and set up an
academic year, subjects and a class (**Academic Setup**, **Classes**), put the demo student in the class and link the
parent (**Users** → **Link guardian to student**), then add courses and exams as the teacher.

### Stop and start

```bash
docker compose stop          # stop everything; data is kept
docker compose start         # start again
docker compose down          # remove the containers; the database and uploads are kept
```

To run a second, completely separate copy with its own empty database, use the project name
`lms2` (`docker compose -p lms2 up -d`, then seed it). Only one stack can run at a time because
they share ports. See [docs.md](docs.md).

### Start again with a fresh database

This deletes every record and uploaded file. Back up first:

```bash
COMPOSE_FILE=docker-compose.yml ENV_FILE=.env sh infrastructure/scripts/backup.sh   # writes ./backups/
docker compose down
docker volume rm lms_pgdata                     # the database
# move the old files out of storage/uploads/ (keep storage/uploads/.gitkeep)
docker compose up -d
docker compose exec api node dist/scripts/seed.js --demo
```

### If something goes wrong

| Symptom | Cause and fix |
|---|---|
| `Set POSTGRES_PASSWORD in .env` | `.env` is missing or the value is empty: step 3 |
| A port is already in use | Another program uses one of the ports above; stop it, or change the left-hand port in `docker-compose.yml` |
| `api` never becomes healthy | `docker compose logs migrate api`; usually a failed migration or a wrong `POSTGRES_PASSWORD` |
| `password authentication failed` after changing `POSTGRES_PASSWORD` | The database kept its first password: start with a fresh database |
| Seeding fails with `... is not set` | Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` and, with `--demo`, `SEED_DEMO_PASSWORD` in `.env`, then `docker compose up -d api` and seed again |
| "This is not a parent account. Choose the login that matches your account." (or "a student") | The wrong button was chosen on the website login: pick **Student Login** or **Parent Login** to match the account |
| Staff sign-in refused on the website | By design: staff sign in at http://localhost:5173/login |
| Admission form says "Online applications are not open at the moment" | `ADMISSIONS_ACADEMY_SLUG` is empty or names no academy, or the academy closed the form (**Admissions** → **Application form**); set it to `thamarai` and `docker compose up -d api` |
| A changed `VITE_*` / `PUBLIC_*` address has no effect | Frontend addresses are built into the images: `docker compose build <service>` then `docker compose up -d <service>` |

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

`docker-compose.prod.yml` adds an nginx reverse proxy with TLS, publishes only ports 80 and 443, keeps Postgres on an internal network, and runs migrations as an explicit step. Backups: `infrastructure/scripts/backup.sh`; restores: `infrastructure/scripts/restore.sh`.

## Repository layout

```text
welcome-web/  admin-web/  student-web/  guardian-web/  api/     the five projects
infrastructure/nginx/      production reverse-proxy configuration
infrastructure/scripts/    contract sync, backup and restore scripts
storage/uploads/           uploaded media (git-ignored)
docs.md                    second Docker stack (lms2), accounts, academy and administrator management
doc2.md, doc2-images/      academy administrator walkthrough with screenshots
docker-compose.yml         development stack
docker-compose.prod.yml    production stack
```

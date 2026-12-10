# Thamarai Achievers Academy LMS

A learning management system for Thamarai Achievers Academy: a public website, an
administration portal for staff, a student portal and a parent portal, all served by one API
and one database. It runs locally with Docker.

**Contents:** [Quick start](#quick-start) · [Addresses and accounts](#addresses-and-accounts) ·
[Which guide to read](#which-guide-to-read) · [What it does](#what-it-does) ·
[Installation in detail](#installation-in-detail) · [Review steps](#review-steps) ·
[If something goes wrong](#if-something-goes-wrong) · [For developers](#for-developers)

---

## Quick start

You need **Docker Desktop** (running) and **Git**. Then, in a terminal:

```bash
# 1. Get the code
git clone git@github.com:Sivanesan-Arivar/Lms_taa.git
cd Lms_taa

# 2. Create the settings file, then open .env and replace every CHANGE_ME (see below)
cp .env.example .env

# 3. Build and start everything (10 to 15 minutes the first time)
docker compose up -d --build

# 4. Create the first accounts (the administrator and one demo user of each role)
docker compose exec api node dist/scripts/seed.js --demo

# 5. Open the administration portal and sign in as the administrator
#    http://localhost:5173
```

In `.env`, the three values you must set (each is marked `CHANGE_ME`):

| Setting | What to put |
|---|---|
| `POSTGRES_PASSWORD` | Any long random password (the database's) |
| `SEED_ADMIN_PASSWORD` | The system administrator's password, at least 12 characters |
| `SEED_DEMO_PASSWORD` | The password every demo account gets, at least 12 characters |

The system administrator signs in with `SEED_ADMIN_EMAIL`, which is `admin@platform.example`
unless you change it.

Leave everything else as it is. If step 3 runs out of memory, build one service at a time
instead ([details](#4-build-and-start)).

## Addresses and accounts

| Open this | To | Who signs in there |
|---|---|---|
| http://localhost:5173 | Administration portal | System administrator, academy administrators, teachers |
| http://localhost:5170 | Public website, with **Student Login** and **Parent Login** | Students and parents |
| http://localhost:8025 | Mailpit: every email the system sends (invitations, password resets) | — |
| http://localhost:4000/api/v1/docs | API documentation | — |

After step 4 of the quick start these accounts exist:

| Email | Role | Password |
|---|---|---|
| your `SEED_ADMIN_EMAIL` | System administrator | your `SEED_ADMIN_PASSWORD` |
| `academy-admin@thamarai.example` | Academy administrator | your `SEED_DEMO_PASSWORD` |
| `teacher@thamarai.example` | Teacher | your `SEED_DEMO_PASSWORD` |
| `student@thamarai.example` | Student (sign in on the website → **Student Login**) | your `SEED_DEMO_PASSWORD` |
| `guardian@thamarai.example` | Parent (sign in on the website → **Parent Login**) | your `SEED_DEMO_PASSWORD` |

The academy starts empty: no classes, quizzes or homework yet. [doc2.md](doc2.md) shows how to
set them up.

To stop: `docker compose stop`. To start again: `docker compose start`. Your data is kept.

## Which guide to read

| I want to… | Read |
|---|---|
| See how the whole system is used, step by step with screenshots | **[doc2.md](doc2.md)**: from the system administrator adding an academy administrator, through users, classes, a quiz and homework, to marking and the parent seeing the results (36 screenshots) |
| Check the latest changes | **[Review steps](#review-steps)** below (about 20 minutes) |
| Run a second, separate copy with its own empty database | **[docs.md](docs.md)**: the `lms2` stack, and how the system administrator manages academies and administrators |
| Install it properly, step by step | **[Installation in detail](#installation-in-detail)** below |
| Fix a problem | **[If something goes wrong](#if-something-goes-wrong)** below |

## What it does

| Portal | Used by | What they do there |
|---|---|---|
| Website (:5170) | Everyone | Courses, results, FAQs, contact, admission form, and the student and parent login |
| Administration (:5173) | System administrator | Academies and their administrators, the website's content |
| | Academy administrators, teachers | Users, academic setup, classes, courses and study material, question bank, quizzes and exams, assignments, marking, attendance, timetable, calendar, reports, audit log |
| Student (:5174) | Students | Courses, assignments, timed quizzes and exams, results, practice, attendance, calendar |
| Parent (:5175) | Parents | Each linked child's attendance, results, coursework and calendar |

Every record belongs to one academy, and nobody can see another academy's data.

---

## Installation in detail

The same steps as the quick start, with explanations. About 15 minutes, most of it building.

### 1. What you need

| Need | Why |
|---|---|
| Docker Desktop (Windows, macOS) or Docker Engine (Linux), with Docker Compose v2 | Runs the database, the API and the four web applications |
| Git | To get the code |
| Node.js 22 or newer | Only for running tests or a project outside Docker, or generating a password as below |
| About 4 GB of free memory and 5 GB of disk | Building the images |
| Free ports 4000, 5170, 5173, 5174, 5175, 5432 and 8025 | One per service |

### 2. Get the code

```bash
git clone git@github.com:Sivanesan-Arivar/Lms_taa.git
cd Lms_taa
```

The `main` branch holds the latest reviewed code; `dev` is where work happens.

### 3. Create the `.env` file

```bash
cp .env.example .env
```

Open `.env`. Replace every `CHANGE_ME`, and check the other settings below:

| Setting | What to put |
|---|---|
| `POSTGRES_PASSWORD` | A long random password for the database |
| `SEED_ADMIN_EMAIL` | The system administrator's email (already set to `admin@platform.example`; change it if you like) |
| `SEED_ADMIN_PASSWORD` | The system administrator's password: at least 12 characters |
| `SEED_DEMO_PASSWORD` | The password every demo account gets (development only): at least 12 characters |
| `ADMISSIONS_ACADEMY_SLUG` | The academy that receives the website's admission applications: `thamarai`; empty closes online applications |

To generate a random password:

```bash
node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"
```

`SMTP_URL` is also marked `CHANGE_ME` but only production uses it; locally every email goes to
Mailpit. Everything else works as it is. **Never commit `.env`.**

`POSTGRES_PASSWORD` is used only when the database is first created. Changing it later needs a
[fresh database](#start-again-with-a-fresh-database).

### 4. Build and start

On a machine with plenty of memory:

```bash
docker compose up -d --build
```

On a smaller machine, build one image at a time, then start:

```bash
docker compose build api
docker compose build welcome-web
docker compose build admin-web
docker compose build student-web
docker compose build guardian-web
docker compose up -d
```

Start-up creates the database, and the one-time `migrate` service sets up its tables and exits.
Check it worked:

```bash
docker compose ps                          # every service "healthy"
docker compose ps -a migrate               # migrate: "Exited (0)"
curl http://localhost:4000/api/v1/health   # {"data":{"status":"ok",...}}
```

### 5. Create the first accounts

```bash
docker compose exec api node dist/scripts/seed.js --demo
```

This creates the system administrator from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` and, with
`--demo`, the academy **Thamarai Achievers Academy** with one account of each role (see
[Addresses and accounts](#addresses-and-accounts)). On a real installation leave out `--demo`:
only the system administrator is created. Running it again is safe; existing accounts are not
changed.

### 6. Open it and set up the academy

Open http://localhost:5173 and sign in. Then follow [doc2.md](doc2.md): the system administrator
adds an academy administrator, who creates the academic year, subjects, classes, users, quizzes
and homework.

### Stop and start

```bash
docker compose stop          # stop everything; data is kept
docker compose start         # start again
docker compose down          # remove the containers; the database and uploads are kept
```

A second, completely separate copy with its own empty database can run under the name `lms2`
(`docker compose -p lms2 up -d`, then seed it). Only one copy can run at a time because they use
the same ports. See [docs.md](docs.md).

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

---

## Review steps

How to check this round's changes yourself, in about 20 minutes. Start from a fresh install
with `--demo` (quick start, steps 1 to 4), so the only academy is Thamarai Achievers Academy.
Every step below is shown with screenshots in [doc2.md](doc2.md).

**What changed**

| Area | Change |
|---|---|
| System administrator | Can add an administrator to an existing academy, sees each academy's administrators (avatars, count, full list), and lands on Academies (no Dashboard). |
| Forms | When the server refuses a form, the message names the problem (for example "Password must be at least 12 characters") instead of "Request validation failed". |
| Academy creation | If the first administrator cannot be added, the academy is not left behind half-created. |
| Demo data | The seed creates only Thamarai Achievers Academy; the old second demo academy is gone. |
| Bug fix | Opening **Teachers** on a class with no teachers no longer shows "Something went wrong". |

**Steps** (✓ = what you should see)

| # | Who | Do this | ✓ |
|---|---|---|---|
| 1 | System administrator, at http://localhost:5173 | Sign in | You land on **Academies**; the menu has Academies, Website, My Account (no Dashboard). The only academy is Thamarai. |
| 2 | System administrator | **Add administrator** on Thamarai's row; try a 5-character password first | The form is not sent: the password field asks for at least 12 characters. |
| 3 | System administrator | Enter a full name, a new email and a password of 12+ characters; **Add administrator** | The window closes and the *Administrators* column shows **2 administrators**; clicking it lists both. |
| 4 | The new academy administrator, at http://localhost:5173 | **Users** → **Add user** three times: a teacher (no password), a student and a guardian (with passwords) | Each appears as *Active*. The teacher's invitation email is in Mailpit (http://localhost:8025). |
| 5 | Academy administrator | **Users** → **Link guardian to student** (relationship: Mother) | The link is listed under *Guardian links*. |
| 6 | Academy administrator | **Academic Setup**: academic year `2026/27` (with dates) and subject `Mathematics` | Both are listed. |
| 7 | Academy administrator | **Classes** → **Add class** `Grade 10 A`; **Students** → add the student; **Teachers** → assign the teacher | The Teachers window opens without an error ("No teacher assigned yet"); the row then shows 1 student and the teacher. |
| 8 | Academy administrator | **Question Bank**: one multiple-choice and one written question. **Assessments**: a quiz with both, for Grade 10 A, **Publish**. **Assignments**: a homework for Grade 10 A, **Publish**. | Both show as published. |
| 9 | The student, at http://localhost:5170 → **Student Login** | Take the quiz and hand it in; hand in the homework | The quiz shows *Handed in · waiting for marks*. |
| 10 | Academy administrator | **Marking** → mark the written answer (**Save marks**), then the homework (points and feedback) | The quiz total appears (for example 6 / 6); the page ends with "Nothing is waiting to be marked". |
| 11 | The student, then the parent (http://localhost:5170 → **Parent Login**) | Open results and homework | Both see the same marks and the homework feedback. |

Automated checks, all passing at the time of writing: 25 API unit tests, 181 API integration
tests, and 144 tests across the admin, student and parent portals. How to run them is under
[Tests](#tests).

---

## If something goes wrong

| What you see | Cause and fix |
|---|---|
| `Set POSTGRES_PASSWORD in .env` | `.env` is missing or a value is empty: [step 3](#3-create-the-env-file) |
| A port is already in use | Another program, or the other copy (`lms` / `lms2`), uses one of the ports: stop it |
| `api` never becomes healthy | Run `docker compose logs migrate api`; usually a failed migration or a wrong `POSTGRES_PASSWORD` |
| `password authentication failed` after changing `POSTGRES_PASSWORD` | The database kept its first password: [start with a fresh database](#start-again-with-a-fresh-database) |
| Cannot sign in at all | The accounts are created only by the seed command: quick start, step 4 |
| Seeding fails with `... is not set` | Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` and (with `--demo`) `SEED_DEMO_PASSWORD` in `.env`, run `docker compose up -d api`, then seed again |
| "This is not a parent account…" (or "a student") | The wrong button on the website login: choose **Student Login** or **Parent Login** to match the account |
| Staff sign-in refused on the website | By design: staff sign in at http://localhost:5173 |
| "Online applications are not open at the moment" | Set `ADMISSIONS_ACADEMY_SLUG=thamarai` in `.env` and run `docker compose up -d api`; or the academy closed the form (**Admissions** → **Application form**) |
| A page still shows old behaviour after a code change | Rebuild that service: `docker compose build admin-web` then `docker compose up -d admin-web` |

---

## For developers

### Projects

| Folder | What it is | Docker service | Local address |
|---|---|---|---|
| [`welcome-web/`](welcome-web/README.md) | Public website and the student/parent login | `welcome-web` | http://localhost:5170 |
| [`admin-web/`](admin-web/README.md) | Administration portal | `admin-web` | http://localhost:5173 |
| [`student-web/`](student-web/README.md) | Student portal | `student-web` | http://localhost:5174 |
| [`guardian-web/`](guardian-web/README.md) | Parent portal | `guardian-web` | http://localhost:5175 |
| [`api/`](api/README.md) | API; the only service that touches the database and uploads | `api`, `migrate` | http://localhost:4000/api/v1 |
| — | PostgreSQL 17 | `postgres` | 127.0.0.1:5432 |

Each project has its own `package.json`, Dockerfile, environment file and tests; nothing is
shared at build time. The API takes the academy from the signed-in session, never from the
request, and answers 404 for another academy's records.

### Work on one application

```bash
docker compose build student-web                 # rebuild only the student portal
docker compose up -d --no-deps student-web       # replace only its container
docker compose restart api                       # restart the API; data is untouched
docker compose run --rm migrate                  # apply database migrations
docker compose logs -f api                       # the API's logs
```

Outside Docker, each project runs on its own:

```bash
cd student-web
npm install
cp .env.example .env
npm run dev          # also: npm test, npm run typecheck, npm run build
```

The API also needs Postgres running (`docker compose up -d postgres`) and its own `api/.env`.

### Where data lives

| Data | Location | Kept when containers are recreated |
|---|---|---|
| Database | Docker volume `lms_pgdata` | yes |
| Uploaded files | [`storage/uploads/`](storage/README.md) on the host | yes |

`docker compose down` keeps both. Only `docker compose down -v` deletes the database.

### API contracts

Response schemas and role types live in `src/contracts/` in every project; `api/src/contracts`
is the original. After changing it:

```bash
node infrastructure/scripts/sync-contracts.mjs           # copy to the portals and the website
node infrastructure/scripts/sync-contracts.mjs --check   # fail if a copy has drifted
```

### Tests

```bash
cd api && npm test                    # API unit tests, no database needed
cd api && npm run test:integration    # needs TEST_DATABASE_URL pointing at an empty test database
cd admin-web && npm test              # likewise student-web, guardian-web, welcome-web
```

For the integration tests, `TEST_DATABASE_URL` looks like
`postgresql://lms:<POSTGRES_PASSWORD>@localhost:5432/lms_test`; the tests create, fill and empty
that database themselves, so never point it at one with real data.

### Production

`docker-compose.prod.yml` adds an nginx reverse proxy with TLS, publishes only ports 80 and 443,
keeps Postgres on an internal network, and runs migrations as a separate step. Backups:
`infrastructure/scripts/backup.sh`; restores: `infrastructure/scripts/restore.sh`.

### Repository layout

```text
welcome-web/ admin-web/ student-web/ guardian-web/ api/   the five projects
infrastructure/nginx/       production reverse-proxy configuration
infrastructure/scripts/     contract sync, backup and restore scripts
storage/uploads/            uploaded files (not in git)
doc2.md, doc2-images/       full walkthrough with screenshots
docs.md                     second copy (lms2), academies and administrators
docker-compose.yml          development
docker-compose.prod.yml     production
```

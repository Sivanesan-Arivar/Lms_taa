# LMS: running the `lms2` stack and managing academies

How to run the Thamarai Achievers Academy LMS as a separate Docker stack called `lms2`, and how
the system administrator manages academies and their administrators. For first-time
installation (prerequisites, the `.env` file) see [README.md](README.md).

## 1. Two stacks, one codebase

The same `docker-compose.yml` can run as more than one Docker Compose *project*. Each project
has its own containers, network and database volume, so `lms2` starts with an empty database
and never touches the data of the original `lms` stack.

| | `lms` (original) | `lms2` (new) |
|---|---|---|
| Containers | `lms-api-1`, `lms-postgres-1`, … | `lms2-api-1`, `lms2-postgres-1`, … |
| Database volume | `lms_pgdata` | `lms2_pgdata` |
| Uploaded files | `storage/uploads/` on the host | **the same folder** (it is a bind mount) |
| Images | `lms/api:dev`, `lms/admin-web:dev`, … | **the same images**: a rebuild for one stack is used by both |
| Ports | 4000, 5170, 5173–5175, 5432, 8025 | the same ports |

Because both stacks use the same ports, **only one can run at a time**. Stop one before
starting the other.

## 2. Commands

Run these from the repository root. `-p lms2` selects the stack; leave it out (or use
`-p lms`) for the original one.

```bash
# Stop the original stack (keeps its data)
docker compose -p lms stop

# Build the images, one service at a time (the machine runs out of memory building all at once)
docker compose -p lms2 build api
docker compose -p lms2 build admin-web
docker compose -p lms2 build student-web
docker compose -p lms2 build guardian-web
docker compose -p lms2 build welcome-web

# Start everything; the migrate service applies database migrations before the API starts
docker compose -p lms2 up -d

# Create the system administrator and the Thamarai demo accounts
docker compose -p lms2 run --rm api node dist/scripts/seed.js --demo

# Status and logs
docker compose -p lms2 ps
docker compose -p lms2 logs -f api

# Stop (keeps data) / start again
docker compose -p lms2 stop
docker compose -p lms2 start

# Delete the lms2 stack and its database (cannot be undone)
docker compose -p lms2 down -v
```

To go back to the original stack: `docker compose -p lms2 stop`, then
`docker compose -p lms start`.

## 3. Addresses

| What | Address |
|---|---|
| Public website, student and parent login | http://localhost:5170 |
| Administration portal (system admin, academy admins, teachers) | http://localhost:5173 |
| Student portal | http://localhost:5174 |
| Parent portal | http://localhost:5175 |
| API | http://localhost:4000/api/v1 |
| API documentation (Swagger) | http://localhost:4000/api/v1/docs |
| Health check | http://localhost:4000/api/v1/health |
| Test mailbox (Mailpit) | http://localhost:8025 |

## 4. Accounts after seeding

Passwords come from `.env` and are never printed.

| Email | Role | Password | Sign in at |
|---|---|---|---|
| `SEED_ADMIN_EMAIL` (default `admin@platform.example`) | System administrator | `SEED_ADMIN_PASSWORD` | :5173 |
| `academy-admin@thamarai.example` | Academy administrator | `SEED_DEMO_PASSWORD` | :5173 |
| `teacher@thamarai.example` | Teacher | `SEED_DEMO_PASSWORD` | :5173 |
| `student@thamarai.example` | Student | `SEED_DEMO_PASSWORD` | :5170 → Student Login |
| `guardian@thamarai.example` | Parent | `SEED_DEMO_PASSWORD` | :5170 → Parent Login |

The seed creates one academy only, **Thamarai Achievers Academy** (`thamarai`). The old second
demo academy, South Academy, is no longer created. Website admissions also go to Thamarai
(`ADMISSIONS_ACADEMY_SLUG=thamarai`). Running the seed again is safe: existing accounts are
left as they are.

## 5. System administrator: academies and administrators

The system administrator signs in at http://localhost:5173 and lands on **Academies**. The
menu shows Academies, Website and My Account; the Dashboard belongs to academy members.

**Add an academy:** click *Add academy* and give the name, a short identifier (lower-case
letters, digits and hyphens, for example `thamarai-annex`) and its first administrator. If the
administrator cannot be added, the academy is not kept, so the same identifier can be used
again straight away.

**See who runs an academy:** the *Administrators* column shows up to three initials and a
count, for example "4 administrators". Click it for the full list with each person's name,
email and status. An academy with nobody shows a red *No administrator* tag.

**Add another administrator to an existing academy:** click *Add administrator* on the
academy's row and enter a full name, email and password (at least 12 characters). The new
administrator appears in the list immediately. If the email already has an account, that
person keeps their own password and simply gains the role in this academy.

**Suspend or reactivate an academy:** *Suspend* on the row blocks every user of that academy
at once; *Reactivate* restores them.

**Errors:** when the server refuses a form, the message names what is wrong, for example
"Password must be at least 12 characters", instead of a general "Request validation failed".

### API routes behind it (system administrators only)

| Method and path | Does |
|---|---|
| `GET /academies` | List academies |
| `POST /academies` | Create an academy with its first administrator |
| `PATCH /academies/:id` | Rename, suspend or reactivate |
| `GET /academies/:id/admins` | List the academy's administrators |
| `POST /academies/:id/admins` | Add an administrator: `{ fullName, email, password }` |

Anyone else gets `403`; an unknown academy gets `404`; a person who already has the role gets
`409`. Every change is written to the academy's audit log.

## 6. Checks

```bash
cd api && npm test                    # API unit tests
cd api && npm run test:integration    # needs TEST_DATABASE_URL, e.g. postgresql://lms:<password>@localhost:5432/lms_test
cd admin-web && npm test              # likewise student-web, guardian-web
npm run typecheck                     # in each project
node infrastructure/scripts/sync-contracts.mjs --check   # contracts copied to every portal
```

The integration tests create, migrate and empty their own `lms_test` database; never point
`TEST_DATABASE_URL` at a database with real data.

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| `port is already allocated` on start | The other stack is still running: `docker compose -p lms stop` (or `-p lms2`). |
| Cannot sign in on a new stack | The database is empty until you run the seed command in section 2. |
| A page shows old behaviour after a code change | Rebuild that service: `docker compose -p lms2 build admin-web` then `docker compose -p lms2 up -d admin-web`. |
| API not healthy | `docker compose -p lms2 logs api`; check that `migrate` finished (`docker compose -p lms2 ps -a`). |
| Emails (invitations, password resets) | They are caught by Mailpit at http://localhost:8025, not delivered. |

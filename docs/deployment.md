# Deployment and operations

How to put the platform on a server, upgrade it, back it up and restore it. Commands are run
on the Docker host from the repository folder. `dc` below stands for:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production
```

## What runs in production

| Service | Published | Notes |
| --- | --- | --- |
| `proxy` (nginx) | ports 80 and 443 | TLS; one hostname per application |
| `welcome-web` | no | public website and login page at the parent domain and `www.`; its content and design are edited in the administration portal (Website) and read from the API; students and guardians sign in here and are sent to their portal |
| `admin-web`, `student-web`, `guardian-web` | no | static files behind the proxy |
| `api` | no | the only service that reaches the database and the uploads |
| `postgres` | no | internal network only; no port is published |
| `migrate` | — | runs once, on request, then exits |

Data lives in two places, and neither is inside a container image:

| Data | Where | Deleted by |
| --- | --- | --- |
| Database | Docker volume `lms-prod_pgdata` | `docker compose down -v` or `docker volume rm` only |
| Uploaded files | host directory `UPLOADS_HOST_DIR` (default `/srv/lms/uploads`) | deleting that directory only |

Rebuilding or replacing any application container touches neither.

## First deployment

1. DNS: point the parent domain itself, `www.`, `admin.`, `student.`, `guardian.` and `api.` at the server.
2. TLS: put `fullchain.pem` and `privkey.pem`, valid for those six names, in
   `infrastructure/nginx/certs/`. Renew them before they expire and run `dc restart proxy`.
3. Uploads directory, owned by the user the API runs as (uid 1000 in the image):

   ```bash
   sudo mkdir -p /srv/lms/uploads && sudo chown 1000:1000 /srv/lms/uploads
   ```

4. Settings: copy `.env.example` to `.env.production` and set at least

   | Variable | Value |
   | --- | --- |
   | `POSTGRES_PASSWORD` | a long random password |
   | `LMS_DOMAIN` | the parent domain, for example `school.example.org` |
   | `SMTP_URL`, `MAIL_FROM` | your mail server, for password-reset email |
   | `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | the first platform administrator (12+ characters) |
   | `UPLOADS_HOST_DIR` | only if not `/srv/lms/uploads` |

   Keep this file readable by the deploying user only (`chmod 600 .env.production`). It is
   git-ignored. With a secrets manager, export the same variables into the environment
   instead of writing the file.

5. Build, migrate, start, and create the first administrator:

   ```bash
   dc build
   dc --profile tools run --rm migrate
   dc up -d
   dc run --rm api node dist/scripts/seed.js      # no --demo in production
   dc ps                                          # every service "healthy"
   ```

6. Check `https://api.<domain>/api/v1/ready` answers `ready`, then sign in at
   `https://admin.<domain>` and create the first academy. After that, remove
   `SEED_ADMIN_PASSWORD` from `.env.production`.

## Upgrading

Take a backup first (below). Then:

```bash
git pull
dc build api                            # or only the service that changed
dc --profile tools run --rm migrate     # before starting a new api version
dc up -d
dc ps
```

- The API never migrates by itself; `migrate` is the one explicit step that changes the
  database schema. Migrations are in `api/prisma/migrations` and are applied in order, once.
- A portal can be upgraded alone: `dc build student-web && dc up -d --no-deps student-web`.
  Nothing else restarts and no data is touched.
- The portals are built with the public API address baked in. If the domain changes, rebuild
  the three portals.

### Rolling back

- Application only (no new migration was applied): check out the previous version,
  `dc build`, `dc up -d`.
- After a migration: migrations are forward-only. Restore the backup taken before the upgrade
  (below), then start the previous version.

## Backups

```bash
infrastructure/scripts/backup.sh
```

writes into `./backups` (git-ignored, readable by the owner only):

| File | Content |
| --- | --- |
| `db-<UTC time>.dump` | the whole database, PostgreSQL custom format |
| `uploads-<UTC time>.tar.gz` | every uploaded file |
| `checksums-<UTC time>.txt` | SHA-256 of both, for `sha256sum -c` |

The stack keeps running while the backup is taken. The database is dumped first, so the
archive always holds every file the dump refers to.

- Run it daily from cron, and before every upgrade:
  `15 2 * * * cd /opt/lms && infrastructure/scripts/backup.sh >> backups/backup.log 2>&1`
- Copy the files to another machine or object storage. A backup on the same disk does not
  survive losing the disk.
- The files contain personal data and password hashes. Store them encrypted and limit who can
  read them.
- Decide how long to keep them and delete older ones, for example
  `find backups -name '*.dump' -mtime +30 -delete` (and the same for `*.tar.gz`, `*.txt`).
- For the local stack: `COMPOSE_FILE=docker-compose.yml ENV_FILE=.env infrastructure/scripts/backup.sh`.
  In Git Bash on Windows also set `MSYS_NO_PATHCONV=1`.

## Checking that a backup restores

```bash
infrastructure/scripts/restore.sh --verify backups/db-<time>.dump
```

restores the dump into a scratch database, prints row counts, and removes the scratch
database. Live data is not touched. Do this regularly: a backup that has never been restored
is a hope, not a backup.

## Restoring

```bash
infrastructure/scripts/backup.sh      # keep the current state, even if it is damaged
infrastructure/scripts/restore.sh --replace backups/db-<time>.dump backups/uploads-<time>.tar.gz
```

`--replace` overwrites the live database. It asks you to type the database name, stops the
API, restores the database, unpacks the uploads over the uploads directory, and starts the API
again. Files uploaded after the backup stay on disk but nothing refers to them.

On a new server: follow "First deployment" up to and including `dc up -d` (skip the seed),
then run the restore.

## Day to day

| Task | Command |
| --- | --- |
| Status | `dc ps` |
| API logs (JSON, one line per request, with a request id) | `dc logs -f api` |
| Is the API up / is the database reachable | `GET /api/v1/health`, `GET /api/v1/ready` |
| API reference | `https://api.<domain>/api/v1/docs` |
| Disk used by uploads | `du -sh /srv/lms/uploads` |
| Open a database shell | `dc exec postgres sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"'` |

Watch `GET /api/v1/ready` from outside (it answers 503 when the database is down) and the free
space of the disk holding the database volume and the uploads.

## Security settings in place

- Only ports 80 and 443 are published; HTTP redirects to HTTPS; HSTS is sent.
- Sessions are opaque tokens in HttpOnly, Secure, SameSite=Lax cookies, one per portal, stored
  hashed. Nothing about the session is kept in browser storage. State-changing requests need
  the CSRF token.
- Each portal sends a Content-Security-Policy that allows scripts from itself only and
  connections and media from the API only, and forbids being framed.
- Sign-in attempts are limited per account and per address (`LOGIN_RATE_LIMIT_MAX`); all other
  requests are limited per session (`API_RATE_LIMIT_PER_MINUTE`).
- Uploads: allowed types only, size limit (`MAX_UPLOAD_MB`), random stored names, served only
  through the API after an access check.
- Expired sessions and reset links are deleted hourly.

## Limits to know before going live

- The request limits are counted in the API process's memory. They reset when the API restarts
  and are not shared between several API containers. Run one `api` container, or move the
  counters to a shared store before running more.
- Tenant isolation is enforced in the API (every query is scoped to the academy of the
  session, with composite foreign keys in the database as a second barrier). PostgreSQL
  row-level security, planned as a third barrier, is not in place.
- Uploaded files are not scanned for malware.
- No load test has been run. Size the server from real use and watch it.
- Only local-disk storage for uploads is implemented; object storage (S3 or MinIO) is not.

## Welcome website and sign-in

- The API setting `PORTAL_URL_WELCOME` (production: `https://<domain>`) names the one address
  whose login page may sign students and guardians in; it must also be in `CORS_ORIGINS`.
  The proxy redirects `www.<domain>` to the parent domain, so the login page always runs there.
- The student and guardian portals have no sign-in page of their own: a signed-out visitor is
  sent to `<welcome>/login`. They are built with `VITE_WELCOME_URL`. The administration portal
  keeps its own sign-in page for staff.
- Website content is one row in the `site_content` table. Only a platform administrator
  (`SEED_ADMIN_EMAIL`) can change it; each change is written to the audit log.

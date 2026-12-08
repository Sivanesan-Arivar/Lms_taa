#!/bin/sh
# Restores a backup made by backup.sh, or checks that one can be restored.
#
#   Check a dump without touching live data (restores into a scratch database, then drops it):
#     infrastructure/scripts/restore.sh --verify backups/db-<time>.dump
#
#   Replace the live database and uploads with a backup:
#     infrastructure/scripts/restore.sh --replace backups/db-<time>.dump backups/uploads-<time>.tar.gz
#
# --replace OVERWRITES the current database and adds the archived files back into the uploads
# directory. It stops the api first and asks you to type the database name to confirm.
# Take a fresh backup before using it.
#
# COMPOSE_FILE and ENV_FILE select the stack, as for backup.sh.
set -eu

COMPOSE_FILE=${COMPOSE_FILE:-docker-compose.prod.yml}
ENV_FILE=${ENV_FILE:-.env.production}
SCRATCH_DB=lms_restore_check

dc() { docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" "$@"; }
# Runs a shell snippet inside the postgres container, where POSTGRES_USER and POSTGRES_DB are set.
pg() { dc exec -T postgres sh -c "$1"; }

usage() {
  sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
}

mode=${1:-}
dump=${2:-}
[ -n "$mode" ] && [ -n "$dump" ] || usage
[ -f "$dump" ] || { echo "No such file: $dump" >&2; exit 1; }

case "$mode" in
  --verify)
    echo "Restoring $dump into the scratch database $SCRATCH_DB..."
    pg "dropdb -U \"\$POSTGRES_USER\" --if-exists $SCRATCH_DB && createdb -U \"\$POSTGRES_USER\" $SCRATCH_DB"
    # Whatever happens next, do not leave the scratch copy behind.
    trap 'pg "dropdb -U \"\$POSTGRES_USER\" --if-exists $SCRATCH_DB" || true' EXIT
    pg "pg_restore -U \"\$POSTGRES_USER\" -d $SCRATCH_DB --no-owner --no-privileges --exit-on-error" < "$dump"
    echo "Restored. Row counts in the copy:"
    pg "psql -U \"\$POSTGRES_USER\" -d $SCRATCH_DB -At -c \"select 'academies', count(*) from academies union all select 'users', count(*) from users union all select 'academy_memberships', count(*) from academy_memberships union all select 'migrations applied', count(*) from _prisma_migrations where finished_at is not null\""
    echo "The dump is restorable. The scratch database has been removed."
    ;;

  --replace)
    archive=${3:-}
    [ -n "$archive" ] || usage
    [ -f "$archive" ] || { echo "No such file: $archive" >&2; exit 1; }

    name=$(pg 'printf %s "$POSTGRES_DB"')
    echo "This replaces ALL data in the database \"$name\" with $dump"
    echo "and unpacks $archive over the uploads directory."
    printf 'Type the database name to continue: '
    read -r answer
    [ "$answer" = "$name" ] || { echo "Not confirmed; nothing was changed."; exit 1; }

    echo "Stopping the api..."
    dc stop api
    echo "Restoring the database..."
    pg 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges --exit-on-error' < "$dump"
    echo "Restoring uploaded files..."
    dc run --rm --no-deps -T --entrypoint sh api -c 'tar -C /app/uploads -xzf -' < "$archive"
    echo "Starting the api..."
    dc up -d api
    echo "Restore finished. Check https://api.<your domain>/api/v1/ready and sign in."
    ;;

  *)
    usage
    ;;
esac

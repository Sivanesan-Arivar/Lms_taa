#!/bin/sh
# Backs up the database and the uploaded files of a running stack.
#
#   infrastructure/scripts/backup.sh                       # production stack
#   COMPOSE_FILE=docker-compose.yml ENV_FILE=.env infrastructure/scripts/backup.sh   # local stack
#
# Writes two files into BACKUP_DIR (default ./backups), named with the UTC time:
#   db-<time>.dump          PostgreSQL custom-format dump (restore with pg_restore)
#   uploads-<time>.tar.gz   everything under /app/uploads in the api container
# and a SHA-256 line for each in checksums-<time>.txt.
#
# The database is dumped first. Uploads are only ever added between the two steps, so the
# archive always contains every file the dump refers to.
# Copy the three files off this machine afterwards: a backup on the same disk is not a backup.
set -eu

COMPOSE_FILE=${COMPOSE_FILE:-docker-compose.prod.yml}
ENV_FILE=${ENV_FILE:-.env.production}
BACKUP_DIR=${BACKUP_DIR:-./backups}

dc() { docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" "$@"; }

stamp=$(date -u +%Y%m%dT%H%M%SZ)
db="$BACKUP_DIR/db-$stamp.dump"
uploads="$BACKUP_DIR/uploads-$stamp.tar.gz"
mkdir -p "$BACKUP_DIR"
umask 077

# A failed step must not leave a file that looks like a good backup.
trap 'rm -f "$db.part" "$uploads.part"' EXIT

echo "Dumping the database..."
dc exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-privileges' > "$db.part"
mv "$db.part" "$db"

echo "Archiving uploaded files..."
dc exec -T api tar -C /app/uploads -czf - . > "$uploads.part"
mv "$uploads.part" "$uploads"

(cd "$BACKUP_DIR" && sha256sum "db-$stamp.dump" "uploads-$stamp.tar.gz" > "checksums-$stamp.txt")

echo "Done:"
ls -l "$db" "$uploads" "$BACKUP_DIR/checksums-$stamp.txt"

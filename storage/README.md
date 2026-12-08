# Uploaded-file storage

`storage/uploads/` is the development location for uploaded media. It is mounted into the `api` container at `/app/uploads` and is git-ignored.

- Only the API reads or writes here. The portals download media through authorized API endpoints.
- Files survive container restarts, recreation and image upgrades because they live on the host.
- Production uses a dedicated host directory, set with `UPLOADS_HOST_DIR` (for example `/srv/lms/uploads`). On Linux it must be writable by uid 1000: `chown -R 1000:1000 /srv/lms/uploads`.
- File metadata and ownership are stored in PostgreSQL (from Phase 4); file contents never are.
- Back this directory up separately from the database.

The storage design, including the later move to MinIO or another S3-compatible service, is in [docs/architecture.md](../docs/architecture.md), section 7.

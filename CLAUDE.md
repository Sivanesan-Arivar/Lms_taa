# Thamarai Achievers Academy LMS

Follow [docs/CONVENTIONS.md](docs/CONVENTIONS.md) for project layout, API and frontend rules, and
the checks to run before every commit. Product guide: [docs/GUIDE.md](docs/GUIDE.md).

Quick rules:

- `api/src/contracts` is canonical; run `node infrastructure/scripts/sync-contracts.mjs` after changing it.
- Every academy query goes through `scope(auth)`; new academy-owned models go into `TENANT_MODELS`.
- New features: `api/src/modules/<feature>/` and `<portal>/src/pages/<feature>/` with an `index.ts`.
- Every new route: contract, OpenAPI entry, integration test (success, refusal, academy isolation).
- Run tests from PowerShell on this machine; build Docker images one service at a time.
- Work on `dev`; ask before committing or pushing.

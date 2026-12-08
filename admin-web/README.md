# Administration Portal

An independent React application for system administrators, academy administrators and teachers. It reads and writes data only through the API and never connects to the database.

```bash
npm install
cp .env.example .env        # VITE_API_URL, default http://localhost:4000
npm run dev                 # http://localhost:5173
npm test
npm run typecheck
npm run build               # output in dist/
```

Docker: `docker compose build admin-web && docker compose up -d --no-deps admin-web` from the repository root rebuilds and replaces only this portal.

Layout: `src/components/AppShell.tsx` is the sidebar and top bar; `src/config/navigation.ts` defines the menu; `src/pages/` holds the pages; `src/api/` is the typed API client; `src/contracts/` is this project's copy of the API response schemas (synced from `api/src/contracts`).

Phase 1 delivers the shell and a status dashboard. From Phase 2 the menu is filtered by role, so teachers see only their own courses and classes. The API enforces the same rules regardless of what the menu shows.

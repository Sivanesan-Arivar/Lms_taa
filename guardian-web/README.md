# Guardian Portal

An independent React application for parents and guardians. It reads data only through the API and never connects to the database.

```bash
npm install
cp .env.example .env        # VITE_API_URL, default http://localhost:4000
npm run dev                 # http://localhost:5175
npm test
npm run typecheck
npm run build               # output in dist/
```

Docker: `docker compose build guardian-web && docker compose up -d --no-deps guardian-web` from the repository root rebuilds and replaces only this portal.

Layout: `src/components/AppShell.tsx` is the sidebar and top bar; `src/config/navigation.ts` defines the menu; `src/pages/` holds the pages; `src/api/` is the typed API client; `src/contracts/` is this project's copy of the API response schemas (synced from `api/src/contracts`).

Phase 1 delivers the shell and a status dashboard. Guardian features arrive in Phase 8: a guardian sees only children linked to their account, and only the data the academy's policy permits.

# API

The backend for all three portals. It is the only service that connects to PostgreSQL and to uploaded-file storage.

```bash
npm install
cp .env.example .env        # set DATABASE_URL to match the root .env
npm run dev                 # http://localhost:4000/api/v1, reloads on change
npm test                    # no database needed
npm run typecheck
npm run build && npm start
npm run migrate:dev         # create and apply a migration during development
npm run migrate:deploy      # apply committed migrations
```

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/health` | the process is running |
| `GET /api/v1/ready` | the database is reachable (503 if not) |
| `GET /api/v1/docs` | Swagger UI |

Layout: `src/modules/<name>/` holds one module's routes and services; `src/contracts/` is the canonical copy of the response schemas shared with the portals; `src/lib/` holds logging, database access and error handling; `prisma/` holds the schema and migrations.

Responses are `{ data }` on success and `{ error: { code, message, details? } }` on failure.

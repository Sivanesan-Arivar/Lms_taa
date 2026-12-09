# welcome-web

The public website of the Thamarai Achievers Academy LMS and its login page. It runs in its
own container (`welcome-web` in Docker Compose).

- **Content and design come from the API.** Every text, list, link and colour is stored by the
  API (`GET /api/v1/site/content`, public) and edited in the administration portal under
  **Website** by a platform administrator. If the API cannot be reached, the built-in content
  (`defaultSiteContent` in `src/contracts/site.ts`) is shown.
- **Login page** at `/login`: Student Login and Parent Login. The password is sent to the API
  (`POST /api/v1/auth/login`) and kept nowhere. The API sets the HttpOnly session cookie of the
  chosen portal and the browser is sent to that portal. The API decides whether the account
  really is a student's or a parent's. Staff sign in on the administration portal.
- It never talks to the database, and stores nothing about a person in the browser (only the
  last public content, so a returning visitor sees the site at once).
- Independent project: its own `package.json`, lock file, Dockerfile and Compose service.
  `src/contracts` is a copy of `api/src/contracts`, kept in step by
  `node infrastructure/scripts/sync-contracts.mjs`.

## Run

```bash
npm install
npm run dev        # http://localhost:5172
npm test
npm run build
```

With Docker, from the repository root:
`docker compose build welcome-web && docker compose up -d welcome-web`, then open
http://localhost:5170.

The API only accepts sign-in from the address in its `PORTAL_URL_WELCOME` setting, which must
also be listed in `CORS_ORIGINS` (default `http://localhost:5170`). To sign in from the dev
server, set both to `http://localhost:5172` for the API.

## Settings (build time)

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:4000` | API address (content and sign-in); also goes into the Content-Security-Policy |
| `VITE_STUDENT_URL` | `http://localhost:5174` | Student portal address |
| `VITE_GUARDIAN_URL` | `http://localhost:5175` | Guardian portal address |
| `VITE_ADMIN_URL` | `http://localhost:5173` | Administration portal address (staff login link) |
| `VITE_WELCOME_URL` | `http://localhost:5170` | This website's own public address: the share image in `index.html`, and `/robots.txt` and `/sitemap.xml`, which nginx serves with it filled in |

Pages: `/` (home), `/about`, `/faculty`, `/gallery` (each switched on or off under **Website**),
`/admission` and `/login`. The page title, description, link-preview tags and the academy's
structured data are set from the saved search-engine details (`seo` in the content; see
`src/lib/seo.ts`).

## Before going live

The starting content (result figures, phone numbers, addresses, courses) was copied from the
academy's website. Confirm it with the academy, and add achievers and testimonials only for
real people who agreed. Edit all of it in the administration portal, not in code.

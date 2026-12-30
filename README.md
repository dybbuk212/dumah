# Dumah

**The quiet email platform.** Dumah is an open-source email workspace for transactional mail, campaigns, workflows and segments — dark by design, silent by default.

Dumah is an independent product implementation inspired by [useplunk/plunk](https://github.com/useplunk/plunk) — same product surface (transactional email, campaigns, workflows, segments, analytics), rebuilt with a dark, quiet interface, a full seven-tab settings surface, and a portable persistence layer for PostgreSQL and Cloudflare D1.

## Product surface

- Editorial dashboard with live KPIs, engagement charts, audience composition, and activity
- Campaign creation, drafts, scheduling, sending, duplication, editing, and deletion
- Contact management with search, segments, subscription states, CSV import, and bulk actions
- Workflow creation, status controls, metrics, and flow previews
- Reusable email templates with categories and live previews
- Analytics with performance trends, campaign rankings, and delivery health
- Workspace settings, sender identity, domain records, and usage
- Global search (`⌘K` / `Ctrl+K`), notifications, responsive navigation, and accessible dialogs

## Stack

- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS 4 and a custom Dumah design system
- Drizzle ORM with PostgreSQL
- Cloudflare D1 + Queues through OpenNext for Cloudflare
- SES, Postmark, Resend and an optional VPS SMTP bridge over HTTPS
- Lucide icons and custom SVG data visualizations

## Local development

### 1. Install dependencies

```bash
npm install
```

### 2. Configure PostgreSQL

Copy your database URL into `.env`:

```bash
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
```

### 3. Apply the schema

```bash
npx drizzle-kit push
```

The first workspace request seeds realistic demo campaigns, contacts, workflows, templates, activities, and metrics.

### 4. Start the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Production build

```bash
npx next typegen
npm exec tsc -- --noEmit --pretty false
npm run build
npm run start
```

The health endpoint is available at `/api/health`.

## Cloudflare Workers + D1

Dumah uses D1 when the `DUMAH_DB` binding is present, and PostgreSQL (`DATABASE_URL`) otherwise. Sending runs on Cloudflare Queues, so it only works on Workers.

### One-time setup

```bash
npx wrangler login
npx wrangler d1 create dumah-email     # paste the database_id into wrangler.jsonc, then commit
npx wrangler queues create dumah-send
npx wrangler queues create dumah-send-dlq
```

### Deploy from your machine

```bash
npm ci
npx wrangler d1 migrations apply DUMAH_DB --remote
npx opennextjs-cloudflare build
npx wrangler deploy
npx wrangler secret put DUMAH_API_KEY          # admin password + bearer token (12+ chars)
npx wrangler secret put DUMAH_SESSION_SECRET   # 32+ chars: openssl rand -base64 48
npx wrangler secret put UNSUB_SECRET           # one-click unsubscribe tokens
```

`worker.ts` is the entry point: it wraps the OpenNext fetch handler and adds the queue consumer. `opennextjs-cloudflare build` only generates `.open-next/worker.js`; it does not rewrite `wrangler.jsonc`.

### Deploy from Git (Workers Builds)

| Setting | Value |
| --- | --- |
| Worker name | `dumah-email` (must match `wrangler.jsonc`) |
| Build command | `npx opennextjs-cloudflare build` |
| Deploy command | `npx wrangler d1 migrations apply DUMAH_DB --remote && npx wrangler deploy` |

Add **D1: Edit** to the API token Workers Builds uses; the generated token does not include it.
Add secrets under **Settings → Variables and Secrets** (runtime), not under build variables.

### Local Workers preview

```bash
cp .dev.vars.example .dev.vars   # then edit the values
npx wrangler d1 migrations apply DUMAH_DB --local
npx opennextjs-cloudflare build && npx wrangler dev
```

A new database is empty apart from settings and starter templates. For sample records on a throwaway database:
`npx wrangler d1 execute DUMAH_DB --local --file=cloudflare/d1/demo-data.sql`

### Sending

1. Add a relay in **Settings → SMTP** (SES, Postmark, Resend, or an HTTPS bridge to a VPS that can reach port 25).
2. Set the credential it names as a Worker secret (`npx wrangler secret put SES_ACCESS_KEY_ID`, etc.).
3. Verify a sending domain, then use **Send** on a campaign.

Sending is HTTPS-only from Workers — port 25 is not reachable, so PowerMTA is only usable through the bridge.

### Webhooks

| Provider | Endpoint | Auth |
| --- | --- | --- |
| SES | `/api/webhooks/ses` | SNS signature (verified) |
| Postmark | `/api/webhooks/postmark?t=<secret>` | shared secret in the URL |
| Resend | `/api/webhooks/resend` | Svix signature (verified) |

Hard bounces and complaints suppress the address automatically.

## Git and CI

The repository includes:

- `.gitignore` rules for secrets, build output, and local Cloudflare state
- GitHub Actions validation for type generation, TypeScript, and production builds
- Versioned D1 migrations under `cloudflare/d1/migrations`
- A shared repository contract under `src/lib/storage/types.ts`

Recommended workflow:

1. Create a feature branch.
2. Apply PostgreSQL or D1 schema changes.
3. Run the validation commands above.
4. Open a pull request and let CI validate the build.
5. Deploy to your preferred Node or Cloudflare runtime.

## Project structure

```text
src/
  app/                 App Router pages and API routes
  components/          UI primitives, charts, and workspace views
  db/                  PostgreSQL connection, schema, and seed data
  lib/storage/         PostgreSQL and D1 repository adapters
cloudflare/
  d1/migrations/       Versioned D1 schema and seed migrations
public/                Dumah brand assets
```

## API routes

- `GET /api/data` — complete workspace payload
- `GET /api/health` — active database health check
- `POST /api/campaigns` — create a campaign
- `PATCH/DELETE /api/campaigns/:id` — update or delete a campaign
- `POST /api/contacts` — create a contact
- `PATCH/DELETE /api/contacts/:id` — update or delete a contact
- `POST /api/workflows` — create a workflow
- `PATCH/DELETE /api/workflows/:id` — update or delete a workflow
- `PATCH /api/settings` — update workspace settings
- `POST /api/campaigns/:id/preflight` — recipient counts, suppression and verification check
- `POST /api/campaigns/:id/send` — create a send job and enqueue recipients
- `GET /api/campaigns/:id/progress` — send job progress
- `POST /api/campaigns/:id/cancel` — cancel a running send job
- `POST /api/relays` / `PATCH|DELETE /api/relays/:id` — manage relays
- `POST /api/webhooks/ses|postmark|resend` — bounce and complaint ingestion
- `POST /api/unsubscribe?t=` — one-click unsubscribe (RFC 8058)
- `GET /api/auth/me` — whether the caller is signed in

## What is not connected yet

- **Domain verification.** Domains stay pending until a provider confirms them; SPF/DKIM/DMARC records are set in your DNS zone and provider console.
- **Soft-bounce promotion.** Transient bounces are logged in `send_log` but do not auto-suppress after N consecutive failures.
- **Rate limiting on `/api/auth/login`.** There is a 400 ms delay on failed attempts. Add a Cloudflare rate-limiting rule for that path, or put Cloudflare Access in front.
- **Address verification (Sharmota).** Preflight skips it unless `SHARMOTA_API_URL` is set. Mode B (SMTP RCPT) needs a VPS with port 25.
- **API-key authentication and public event tracking.** Keys can be issued but no route accepts them yet.
- **Roles.** There is a single admin password; team roles are a record only.
- **Sign-in.** Off when no password is configured (local and preview). Always on for Cloudflare, because `wrangler.jsonc` sets `DUMAH_REQUIRE_AUTH` to `true`.
- Campaign type, description, sender fields and tracking choice are not saved yet.

## Attribution

Dumah is inspired by the open-source Plunk email platform. Plunk is licensed under AGPL-3.0. See `NOTICE.md` for attribution and licensing notes.

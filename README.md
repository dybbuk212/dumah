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

1. **Add a relay** in **Settings → SMTP** (SES, Postmark, Resend, or an HTTPS bridge to a VPS that can reach port 25) and set the secrets it names (`npx wrangler secret put SES_ACCESS_KEY_ID`, …).
2. **Add and verify a domain** in **Settings → Domains**. Dumah asks the relay's provider for the DNS records and shows them; add them at your DNS host and press **Verify**. A domain only becomes *verified* when the provider (or DNS, for your own server) confirms it.
3. Press **Send** on a campaign. Sending is refused with a clear message until a verified domain and an enabled relay exist, and when the audience is not a real segment.

| Relay | How verification works | Extra secret |
| --- | --- | --- |
| Amazon SES | `POST/GET /v2/email/identities` (DKIM tokens) | none |
| Postmark | Domains API (DKIM + return-path CNAME) | **Account** API token, named as the relay's second secret (e.g. `POSTMARK_ACCOUNT_TOKEN`) |
| Resend | Domains API | a **full-access** key, not sending-only |
| Own server (bridge) | DNS lookup over HTTPS for SPF, DKIM (`dumah` selector) and DMARC | none |

> The three provider integrations follow each provider's published API and are covered by unit tests with mocked responses. They have **not** been run against live accounts, so check the first domain you add.

Sending is HTTPS-only from Workers (port 25 is not reachable), so PowerMTA is only usable through the bridge.

`APP_BASE_URL` (optional) is the public origin used in unsubscribe and tracking links. If it is not set, the origin of the request that pressed **Send** is used.

### Bounces, soft bounces and suppression

Every bounce or complaint is stored in `bounce_events`, then acted on:

- **Permanent bounce or complaint:** suppressed for good, and the contact shows `bounced` / `complained`.
- **Transient bounce** (mailbox full, 4xx): counted. The third within 30 days suppresses the address for 30 days. A delivered message resets the count.
- Provider outages and configuration errors never suppress anyone.

### Open and click tracking

Opens use a 1×1 pixel and clicks use a redirect, both on your own origin. Tracking can be switched off in **Settings → General → Email tracking**. The destination of a click link is inside the signed token, so the redirect cannot be pointed at another site. Opens are approximate: Apple Mail Privacy Protection and image proxies load pixels automatically. Tell your recipients you track, as privacy law may require.

### Protecting the login

The login route has a 400 ms delay on wrong passwords, nothing more. Add a rate-limit rule in Cloudflare: **Security → WAF → Rate limiting rules → Create rule**, expression `(http.request.uri.path eq "/api/auth/login")`, 10 requests per 1 minute per IP, action Block for 1 hour. Or put Cloudflare Access in front of the whole app.

### Webhooks

| Provider | Endpoint | Auth |
| --- | --- | --- |
| SES | `/api/webhooks/ses` | SNS signature (verified) |
| Postmark | `/api/webhooks/postmark?t=<secret>` | shared secret in the URL |
| Resend | `/api/webhooks/resend` | Svix signature (verified) |

Every event is logged first, then acted on as described above.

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
- `GET /api/campaigns/:id/progress` — `{ progress }`, or `{ progress: null }` before any send
- `POST /api/campaigns/:id/cancel` — cancel a running send job
- `POST /api/relays` / `PATCH|DELETE /api/relays/:id` — manage relays
- `POST /api/webhooks/ses|postmark|resend` — bounce and complaint ingestion
- `GET /api/unsubscribe?t=` — the page a person sees; `POST` is the one-click unsubscribe (RFC 8058)
- `POST /api/domains` / `POST /api/domains/:id/verify` — add a domain and check it with the provider
- `GET /api/track/open/:token`, `GET /api/track/click/:token` — open pixel and click redirect
- `GET /api/auth/me` — whether the caller is signed in

## What is not connected yet

- **Provider verification against live accounts.** Implemented and unit-tested with mocked responses only (see above).
- **API-key authentication.** Keys can be issued and are stored as hashes, but no route accepts them yet; only the admin password works.
- **Multiple users and roles.** There is one admin password. The Team page is a record only; invitations send no email and roles are not enforced.
- **Campaign type, description, sender override and per-campaign tracking switches.** The form shows them but they are not saved yet. Sender comes from Settings; tracking is workspace-wide.
- **Per-relay rate limits.** `maxMessagesPerSecond` is stored but not enforced; throughput is capped only by the queue's batch size and concurrency.
- **Failed-message inbox.** Failures are recorded in `send_log` and counted on the job. There is no screen for them or a replay button.
- **Server-side CSV import and global search.** Import runs in the browser one contact at a time, and search filters what is already loaded.
- **Notifications.** The bell lists recent activity; nothing generates alerts (for example a rising complaint rate).
- **Sharmota Mode B (SMTP probing).** Needs a VPS with port 25; preflight skips verification unless `SHARMOTA_API_URL` is set.
- **Billing, 2FA, SMTP relay server.** Not available.

## Attribution

Dumah is inspired by the open-source Plunk email platform. Plunk is licensed under AGPL-3.0. See `NOTICE.md` for attribution and licensing notes.

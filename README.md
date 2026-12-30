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
- Cloudflare D1 through OpenNext for Cloudflare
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
npm test
npm run build
npm run start
```

The health endpoint is available at `/api/health`.

## Cloudflare Workers + D1

Dumah uses D1 when the `DUMAH_DB` binding is present, and PostgreSQL (`DATABASE_URL`) otherwise.

### One-time setup

```bash
npx wrangler login
npx wrangler d1 create dumah-email          # paste the database_id into wrangler.jsonc, then commit
npx wrangler queues create dumah-send
npx wrangler queues create dumah-send-dlq
```

### Deploy from your machine

```bash
npm ci
npx wrangler d1 migrations apply DUMAH_DB --remote
npx opennextjs-cloudflare build
npx opennextjs-cloudflare deploy
npx wrangler secret put DUMAH_API_KEY          # 12+ characters: login password + bearer token
npx wrangler secret put DUMAH_SESSION_SECRET   # 32+ characters: openssl rand -base64 48
npx wrangler secret put UNSUB_SECRET           # one-click unsubscribe tokens
npx wrangler secret put SES_ACCESS_KEY_ID      # or RESEND_API_KEY / POSTMARK_SERVER_TOKEN
npx wrangler secret put SES_SECRET_ACCESS_KEY
npx wrangler secret put POSTMARK_WEBHOOK_SECRET
npx wrangler secret put RESEND_WEBHOOK_SECRET
```

OpenNext copies values from local `.env*` files into the bundle, so keep secrets out of them when deploying from your machine.

### Deploy from Git (Workers Builds)

| Setting | Value |
| --- | --- |
| Worker name | `dumah-email` (must match `wrangler.jsonc`) |
| Build command | `npx opennextjs-cloudflare build` |
| Deploy command | `npx wrangler d1 migrations apply DUMAH_DB --remote && npx opennextjs-cloudflare deploy` |

Add **D1: Edit** to the API token Workers Builds uses; the generated token does not include it.
Add the two secrets under **Settings → Variables and Secrets** (runtime), not under build variables.

### Local Workers preview

```bash
cp .dev.vars.example .dev.vars   # then edit both values
npx wrangler d1 migrations apply DUMAH_DB --local
npx opennextjs-cloudflare build && npx opennextjs-cloudflare preview
```

A new database is empty apart from settings and starter templates. For sample records on a throwaway database:
`npx wrangler d1 execute DUMAH_DB --local --file=cloudflare/d1/demo-data.sql`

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

## Sending pipeline

`POST /api/campaigns/:id/send` resolves the audience, filters suppressions, creates a
`send_jobs` row and enqueues one `SendQueueMessage` per contact on the `SEND_QUEUE`
binding. `worker.ts` (the Worker entry) passes HTTP to OpenNext and hands batches to
`handleSendQueue`, which calls `processOne` per message:

1. skip if the job was cancelled or the contact is already suppressed;
2. claim `send_log` (`UNIQUE(campaign_id, contact_id, job_id)`) so retries are idempotent;
3. compose the message (`src/lib/mail/compose.ts`): HTML → text, `List-Unsubscribe`
   headers, VERP return path, `Message-ID`, `Feedback-ID`;
4. pick a relay (`src/lib/mail/relay.ts`): routing rules → domain default → workspace default → first enabled;
5. send over HTTPS: SES (SigV4 via `aws4fetch`), Postmark, Resend, or an optional
   SMTP bridge on a VPS for PowerMTA;
6. record the result and flush job counters; a 5xx hard-bounce reply suppresses the address.

`GET /api/campaigns/:id/progress` reports counts and `POST /api/campaigns/:id/cancel`
stops a running job. `POST /api/campaigns/:id/preflight` checks the audience with the
optional Sharmota hygiene service before you send.

Bounces and complaints arrive at `POST /api/webhooks/{ses,postmark,resend}` (SNS
signature, shared-secret query token, Svix signature respectively) and land in
`suppressions`, so a hard-bounced address is never mailed again. One-click unsubscribe
links open `POST /api/unsubscribe?t=<signed token>` (RFC 8058).

Transport notes: Cloudflare Workers cannot open port 25, so SES/Postmark/Resend must
be called over HTTPS. PowerMTA + Storm + SpamScope are not part of this codebase; the
only SMTP path is the `smtp-bridge` transport, which POSTs raw MIME to a VPS you run.

### Configure a relay

Relays live in the `relays` table (`provider`, `transport`, `authSecretRef`, `secretRef`,
`region`, `poolName`, `maxMessagesPerSecond`, `enabled`). Point a domain or the
workspace at one through `domains.default_relay_id` / `workspace_settings.default_relay_id`,
or add per-recipient-domain rules in `workspace_settings.routing`
(`[{"recipientDomains":["gmail.com"],"provider":"ses"}]`). Until a verified domain and
an enabled relay exist, queued messages are logged as `skipped` (`context missing`).

## Attribution

Dumah is inspired by the open-source Plunk email platform. Plunk is licensed under AGPL-3.0. See `NOTICE.md` for attribution and licensing notes.

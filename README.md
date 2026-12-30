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
npm run build
npm run start
```

The health endpoint is available at `/api/health`.

## Cloudflare Workers + D1

Dumah automatically selects D1 when the `DUMAH_DB` Cloudflare binding is present. Without that binding it uses PostgreSQL via `DATABASE_URL`.

### 1. Create a D1 database

```bash
npx wrangler d1 create dumah-email
```

Put the returned database ID in `wrangler.jsonc`.

### 2. Apply migrations

```bash
npx wrangler d1 migrations apply dumah-email --remote
```

The migrations create the full Dumah schema and insert the demo workspace.

### 3. Build and deploy

```bash
npx opennextjs-cloudflare build
npx wrangler deploy
```

For a local Workers preview:

```bash
npx opennextjs-cloudflare preview
```

The Worker uses `nodejs_compat` and serves OpenNext assets through the `ASSETS` binding. The D1 adapter lives in `src/lib/storage/d1.ts`; the PostgreSQL adapter lives in `src/lib/storage/postgres.ts`.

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

## Important notes

- The current build manages workspace data but does not connect to a live email delivery provider. Add your provider credentials in a server-only integration before sending production email.
- Authentication is not included in this demonstration workspace. Add your identity provider and authorize every API route before exposing a production deployment.
- Demo metrics and domain verification are illustrative. Connect real event ingestion and DNS verification for production use.
- Never commit `.env`, `.dev.vars`, provider keys, or Cloudflare credentials.

## Attribution

Dumah is inspired by the open-source Plunk email platform. Plunk is licensed under AGPL-3.0. See `NOTICE.md` for attribution and licensing notes.

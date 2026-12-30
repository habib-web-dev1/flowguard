# FlowGuard

[Live demo](https://flowguard.md-ahsan-habib.workers.dev/) · [API health](https://flowguard.md-ahsan-habib.workers.dev/api/health)

FlowGuard will detect missing steps in business workflows. The first demo follows order `demo-101` from payment to confirmation.

When `payment.success` arrives, the store has five minutes to send `order.confirmed` for the same project and order. If confirmation is missing, the next scheduled scan opens one incident and alerts the owner. A late confirmation stays visible when the operator resolves the incident.

## Local development

Use Node.js 24 LTS or newer and npm. From the repository root in PowerShell, run

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the URL printed by Vite. Choose **View sample timeline** to follow a simulated checkout incident. The design system preview at `/design-system` displays **API connected** when the local Hono route at `/api/health` responds with `{"status":"ok"}`. No secrets or Cloudflare account are needed for this check.

Run `npm.cmd run lint` and `npm.cmd run build` before committing. The build runs `npm.cmd run typecheck` and produces `apps/web/dist` and `apps/api/dist/index.js`. Both workspaces use types from `packages/shared`.

## Project documents

- [Development roadmap](docs/roadmap.md)
- [Development log](docs/development-log.md)
- [Project rules](AGENTS.md)

The planned stack uses React and TypeScript with a Hono API on Cloudflare Workers and D1 storage. Keep local Worker secrets in `.dev.vars` and leave [.env.example](.env.example) blank.

## Cloudflare Worker

Run `npm.cmd run preview` to build and serve the site locally with Wrangler. Check the printed URL and `/api/health`. To validate the bundle without uploading, run `npm.cmd run deploy -- --dry-run` after building.

In Workers Builds, grant access only to `habib-web-dev1/flowguard`. Use Worker name `flowguard`, repository root, production branch `main`, Node.js 24, build command `npm run lint && npm run build` and deploy command `npm run deploy`. Keep non-production branch builds off. The root Wrangler configuration serves Vite assets and routes API requests to Hono.

After a production build, verify the deployed commit, load the workers.dev homepage and confirm that `/api/health` returns HTTP 200 with `{"status":"ok"}`.

## D1 readiness

The Worker uses the `DB` binding through Drizzle in `packages/database`. Wrangler provisions the hosted database on deployment and stores local data separately under ignored `.wrangler/state`.

Run `npm.cmd run preview` and open `/api/ready` on the printed local URL. The Vite-only development server has no D1 binding. For a direct local check, run `npx.cmd wrangler d1 execute DB --local --command "SELECT 1 AS ready"`.

The [production readiness check](https://flowguard.md-ahsan-habib.workers.dev/api/ready) performs a read-only query. It returns HTTP 200 when successful or 503 when unavailable. The separate `/api/health` route checks the Worker without querying D1.

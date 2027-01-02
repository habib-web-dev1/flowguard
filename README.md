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

The [production readiness check](https://flowguard.md-ahsan-habib.workers.dev/api/ready) checks for the workflow tables, rule author column and deadline index. It returns HTTP 200 with `X-FlowGuard-Schema: 0007` when these objects exist or 503 when unavailable. The separate `/api/health` route checks the Worker without querying D1.

## Database migrations

Migration 0006 adds project-scoped rule versions, pending checks and incidents. Rule timeouts use seconds. Deadlines and creation times use Unix milliseconds. The trigger event supplies the reference ID. A rule and trigger event can produce one check per project, even across rule versions. A failed check can have at most one incident. A partial index covers pending rows ordered by deadline and check ID.

Run `npm.cmd run db:local` after installing dependencies. To rebuild from scratch without touching development data, run `npm.cmd run db:local -- --persist-to .wrangler/fresh-check` with an unused directory. Run `npm.cmd test` on Node 24+ to check constraints in memory.

Versioned SQL in `packages/database/migrations` defines the database constraints and triggers. Keep the Drizzle mappings in sync. Set `workspaces.owner_id` on creation. The database creates the owner membership. Changing the owner promotes the new owner and retains the previous one as an editor.

Review pending SQL and test locally before running `npm.cmd run db:remote` with an authenticated Wrangler session. This records a [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) recovery bookmark in the command output before applying pending migrations. Keep it private. Routine deployments do not migrate D1.

For recovery, pause writes and preserve the current database first. Roll back the Worker through Cloudflare Deployments. For additive changes prefer leaving compatible tables in place. If database restoration is necessary, review intervening writes before using `npx.cmd wrangler d1 time-travel restore DB --bookmark=<saved-bookmark>`. Verify readiness and data before resuming writes.

## Email accounts

Open [Account](https://flowguard.md-ahsan-habib.workers.dev/account) to sign in or register with a tester code. Registration requires the private shared code and a password of 12–128 characters. Use synthetic tester details. Email ownership is not verified. Keep the code out of URLs, Git and screenshots.

For local testing run `npm.cmd run db:local`, then `npm.cmd run auth:local` once to generate a local secret and tester code in ignored `.dev.vars`. Run `npm.cmd run preview` and use `http://localhost:8787/account` with the local code. Run `npm.cmd run test:auth` in another terminal while preview is running. The test creates a synthetic local user. Vite alone has no Worker bindings.

Production uses a separate Worker secret named `BETTER_AUTH_SECRET` and an exact public origin in `BETTER_AUTH_URL`. Only the SHA-256 digest of the random production tester code is deployed as `DEMO_CODE_HASH`. To close registration, remove the digest and redeploy. Existing testers can still sign in.

## Optional Google login

Use a Google OAuth web client with these exact redirect URIs for the corresponding environments.

- Local `http://localhost:8787/api/auth/callback/google`
- Hosted `https://flowguard.md-ahsan-habib.workers.dev/api/auth/callback/google`

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in ignored `.dev.vars` for local use and in Cloudflare Worker secrets for production. Without both values, Google stays disabled and email login works independently.

For direct first-time Google sign-in, set the private Worker secret `GOOGLE_TESTER_EMAIL` to the invited tester address. Only a verified Google address matching that value can create a new Google account in FlowGuard. Removing the setting closes new registrations without revoking existing accounts.

For an existing email account, sign in with your password, choose **Link Google account** and select the same email address. Sign out and choose **Sign in with Google**. Matching email addresses are never automatically linked. If you cancel, return to the account form and retry or use email.

After local D1 setup, run `npm.cmd run test:google` from the root. It uses synthetic OAuth settings to check the redirect, cancellation and expiry locally. A successful Google consent flow must also be verified with a configured test user.

## Project ingestion keys

Workspace owners can open Projects, choose **Ingestion key** on an active project and generate one server credential. Save it in your server secret store before closing. The dashboard never retrieves an existing secret. If you lose it, rotate it and update the server immediately. Rotation and revocation invalidate the previous key immediately. Archived projects cannot authenticate.

The Worker generates 32 random bytes. D1 stores the SHA-256 digest, version and change metadata. The audit table records the project, actor, version, action and time. Do not put keys in URLs, frontend bundles, logs or screenshots.

Run `npm.cmd run db:local` followed by `npm.cmd run test:access` to verify key handling using temporary local projects.

## Receive a project event

Send a server-side `POST /api/events` request with `Authorization: Bearer <project-key>` and `Content-Type: application/json`. The active key determines the project. Keep credentials and personal data out of the payload.

```json
{
  "eventId": "pay-demo-101",
  "name": "payment.success",
  "referenceId": "demo-101",
  "timestamp": "2026-12-30T10:00:00Z",
  "metadata": { "source": "demo-store" }
}
```

Use an ISO 8601 timestamp with a timezone. Identifiers and names start with an ASCII letter or digit and allow letters, digits, dots, underscores, colons and hyphens up to 128 characters. Optional metadata accepts up to 10 flat fields. Field names start with a letter and allow letters, digits, underscores and hyphens up to 32 characters. Values may be booleans, numbers or strings up to 256 characters. The JSON body is limited to 8 KiB.

Keep the event ID and timestamp stable across retries. Timestamps support up to three fractional digits. Each project has its own event IDs. The first accepted payload and receipt time stay unchanged.

| Delivery | HTTP response |
| --- | --- |
| First delivery | 201 with the event ID |
| Same event retried | 200 with the event ID and `duplicate: true` |
| Same project and ID with a different name, reference, instant or metadata | 409 |
| Missing or inactive key with a valid payload | 401 |
| Invalid JSON or event fields | 400 |
| Body over 8,192 bytes | 413 |
| Unsupported content type | 415 |

Metadata field order and equivalent timezone offsets do not affect matching. Omitted metadata matches an empty object. Run `npm.cmd run db:local` and `npm.cmd run test:access` to exercise the endpoint and verify stored rows in local D1.

## Browse event history

Open **Projects** and choose **Event history** for an active project. Search by part of an event name, ignoring case, or enter an exact reference ID. Both date boundaries include the full UTC day. Results show the event name, occurrence time, reference and event ID. Metadata stays out of the response.

The authenticated dashboard uses `GET /api/workspaces/{workspaceId}/projects/{projectId}/events` with optional `from`, `to` (YYYY-MM-DD), `name`, `referenceId` and `cursor` parameters. Pages contain up to 25 events, newest first, with descending event ID as the tie-breaker. Pass the returned `next` value as the next cursor with the same filters. A null cursor marks the end.

## Event feed refresh

Event history refreshes the current page every 15 seconds while the tab is visible. Switching back to the tab triggers a fresh request. Use **Refresh** to fetch sooner without changing filters or pagination. The UTC timestamp shows the last successful fetch for the current view. New events appear on the first page when they match the filters and sort ahead of the current results.

Run `npm.cmd run test:feed` to verify polling, hidden-tab pause, resume and manual refresh with simulated browser visibility.

## Trace a transaction

In **Projects → Event history**, choose **Trace transaction** on an event. The timeline shows events from the same project with that exact reference, including matches outside the current date and name filters. Events appear oldest first in UTC. Select **Show later events** for the next 25 entries or **Back to events** to return to the filtered feed.

Timeline entries contain the event name and occurrence time only. Metadata stays out of the response. The pagination cursor includes the last event ID to break timestamp ties.

## Checkout rule editor

Open Projects and choose Rule editor for an active project. Tab through the trigger, wait time (1–1,440 whole minutes) and expected event. The diagram updates as you type. The default workflow waits five minutes after payment.success for order.confirmed and shows an incident if confirmation is missing.

Owners and editors can press Enter to save. Reopen the editor to see the latest project draft. Viewers have read-only access. Drafts remain disabled and cannot open incidents. Migration 0007 records the author of each new draft while leaving older rows unchanged.

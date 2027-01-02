# Development log

### 2026-12-30 — Day 01
- Built the standalone repository on main, project rules, README, roadmap and environment templates.
- Verified the Git root, Git identity, Node, npm, Git, ignore patterns and empty environment placeholders. Staged whitespace and secret checks passed.
- Published [FlowGuard](https://github.com/habib-web-dev1/flowguard) publicly and verified the default branch commit and README file hash. No application checks exist yet.
- Day 01 complete. Day 02 workspace setup remains pending.
- Commit [0d39d2b](https://github.com/habib-web-dev1/flowguard/commit/0d39d2b) `chore: initialize FlowGuard repository`

### 2026-12-30 — Day 02
- Configured npm workspaces, React with Vite, Hono, strict TypeScript, ESLint and shared API types under one lockfile.
- Verified a clean npm ci, lint, type checking, both builds and local HTTP responses for the page, React entry and API health route.
- Updated the local Hono adapter to resolve the audit finding. npm reported zero vulnerabilities.
- Next task is Day 03 design system work, which remains pending.
- Commit `chore: configure TypeScript workspaces`

### 2026-12-30 — Day 03
- Added Tailwind, manual shadcn/ui configuration, Inter Variable, spacing and color tokens, and reusable Button, Card and Input components.
- Verified ESLint, TypeScript, both builds and Chrome at 320px and 1280px in light and dark modes. Tab reached all controls with 3px outlines. Space switched themes and Enter activated Preview and Reset.
- Minimum tested contrast was 5.43:1 for text and 3.62:1 for input borders and focus against surrounding surfaces. The form only changes local preview state.
- Next task is the Day 04 landing page.
- Commit `feat: add accessible design primitives`

### 2026-12-30 — Day 04
- Built the landing page with navigation, a workflow diagram and a link to a sample incident timeline for demo-101.
- Verified lint, TypeScript and both builds. In Chrome, tapped the main link at 320px and 360px and pressed Enter at 1280px. The timeline received focus at all three widths without horizontal overflow.
- The timeline uses static sample data. Verified the API status on the existing /design-system preview.
- Next task is Day 05 integration documentation.
- Commit `feat: introduce the event monitoring demo`

### 2026-12-30 — Day 05
- Added a planned Node.js SDK example, copy button, missing confirmation scenario and footer navigation.
- Verified lint, TypeScript, both builds and all visible links in Chrome at 1280px (8 links) and 360px (6 links). Clipboard content matched after normalizing Windows line endings. Manual copy guidance appeared without clipboard access.
- The SDK call is illustrative. No live events are sent.
- Next task is Day 06 responsive layout work.
- Commit `docs: illustrate the checkout monitoring workflow`

### 2026-12-30 — Day 06
- Added a native mobile navigation popover and stored the selected theme locally. Smooth scrolling and color transitions run only when reduced motion is off.
- Verified lint, TypeScript, both builds and Chrome at 360px and 1280px. Checked all header destinations, menu dismissal with Escape, focus return, horizontal overflow and both motion settings.
- Light and dark choices survived reloads with either system theme. If storage is blocked, changes apply to the current page only.
- Next task is Day 07 deployment.
- Commit `fix: improve mobile navigation and theme persistence`

### 2026-12-30 — Day 07
- Configured one Worker for Vite assets and the Hono API. Added local preview and deployment scripts.
- Passed lint, type checking, both builds and a deployment dry run. Local Wrangler served the homepage, JavaScript, CSS, design system and health JSON. Unknown API routes returned 404.
- Connected habib-web-dev1/flowguard to Cloudflare Workers Builds on main with Node 24 and preview builds off. Verified the rendered [homepage](https://flowguard.md-ahsan-habib.workers.dev/), JS, CSS and [health endpoint](https://flowguard.md-ahsan-habib.workers.dev/api/health).
- Next task is Day 08 D1 setup.
- Commit `ci: deploy the landing page and health endpoint`

### 2026-12-30 — Day 08
- Bound DB through Wrangler with separate local state and hosted D1 provisioned by Workers Builds. Added Drizzle in packages/database.
- Passed lint, type checking, both builds and deployment dry run. Verified SELECT 1 locally and through the live readiness route. Production readiness and health returned 200 with status ok.
- Verified generic 503 responses with absent and failing bindings. No tables or migrations were created.
- Next task is Day 09 migrations.
- Commit [52bd108](https://github.com/habib-web-dev1/flowguard/commit/52bd108) `feat: connect the API to D1`

### 2026-12-30 — Day 09
- Added migration 0001 and Drizzle mappings for user, session, account, verification, workspaces and memberships. Each workspace has one designated owner.
- Rebuilt isolated local D1 and confirmed repeat application was a no-op. Constraint tests, lint, type checking, builds and Worker dry run passed.
- Workers Builds recorded a Time Travel bookmark before applying 0001 at 2026-12-30 16:57 UTC. Verified all six hosted tables and successful deployment of 48a0c7e. Previous Worker version 9decfbfb. See README for recovery.
- Removed the one-time migration hook. Day 10 email sign-in remains pending.
- Commit [48a0c7e](https://github.com/habib-web-dev1/flowguard/commit/48a0c7e) `feat: add account and workspace schema`

### 2026-12-30 — Day 10
- Added Better Auth email registration, login, session lookup and logout with Drizzle and D1. Only demo testers with a private code can register.
- Verified lint, schema tests, type checking, builds, Wrangler dry run and local API tests. Tested mobile registration, reload, logout and login in Chrome.
- Production commit 365edcb passed live tests for missing codes, duplicate registration, wrong passwords, valid sessions and logout. One synthetic tester account remains signed out. Removed the one-time Worker secret setup after deployment.
- The shared code is a demo restriction. Email ownership verification and public registration are outside this milestone. Day 11 remains pending.
- Commit [365edcb](https://github.com/habib-web-dev1/flowguard/commit/365edcb) `feat: implement email authentication`

### 2027-01-01 — Day 11
- Added optional Better Auth Google login with explicit linking for existing demo testers. No Google credentials are committed.
- Verified the local authorization URL, simulated consent cancellation, session expiry and email-only authentication. Lint, schema tests, type checking, both builds and Worker dry run passed.
- Registered both callbacks, rotated the OAuth secret and stored production credentials as Worker secrets. Verified live cancellation and return to the email sign-in form. Google remains in testing mode.
- Fixed `signup_disabled` for the invited, verified Google tester. The Worker checks the private invitation before creating a user. Existing email accounts still require explicit linking.
- Verified first-time Google sign-in, session persistence after reload, logout and returning Google sign-in in production. No Day 11 blockers remain. Day 12 is pending.
- Commits [a28e573](https://github.com/habib-web-dev1/flowguard/commit/a28e573), [d94c061](https://github.com/habib-web-dev1/flowguard/commit/d94c061) and [0ab0d2e](https://github.com/habib-web-dev1/flowguard/commit/0ab0d2e).

### 2027-01-01 — Day 12
- Protected workspace reads with live Better Auth sessions and indexed membership checks. The dashboard uses the first accessible workspace by ID unless one is specified. No schema changes.
- Verified the signed-out dashboard redirect in a local browser. Two-account local D1 tests covered denied reads, viewer access, revocation and expired sessions. Lint, type checking, builds, schema, email and Google tests passed.
- No blockers. Next is Day 13 dashboard navigation.
- Commit `feat: enforce workspace access checks`

### 2027-01-01 — Day 13
- Added a responsive dashboard sidebar, workspace picker, breadcrumbs, overview and membership directory. The URL preserves workspace and view across reloads.
- Verified two-account membership filtering and revocation in local D1. Lint, schema tests, type checking, builds and Google tests passed.
- Used synthetic workspaces in the built app to test switching and navigation at 375px, deep-link refresh, loading, empty and error states. No production fixtures or schema changes.
- No blockers. Next is Day 14 settings.
- Commit `feat: build dashboard navigation`

### 2027-01-01 — Day 14
- Added dashboard settings for personal display names and owner-only workspace names. React Hook Form and shared Zod validation enforce nonblank names up to 80 characters. Sign-in email remains read-only.
- Verified blank input feedback and both saves after a browser reload with local D1. Tested profile isolation, invalid payloads, cross-origin requests, expired sessions, and denied viewer, editor and nonmember edits.
- Lint, type checking, builds, schema, access and Google checks passed. No migration or blockers. Next is Day 15.
- Commit `feat: add profile and workspace settings`

### 2027-01-01 — Day 15
- Added workspace-scoped project creation, active lists, renaming and confirmed archival. Owners and editors can manage projects. Viewers can read. Accounts with no memberships can explicitly create a first workspace.
- Verified migration 0002 locally and on an empty schema. Local D1 tests covered cross-workspace isolation, viewer restrictions, edits and retention of unrelated projects after archive. Lint, type checking, builds, schema and Google checks passed.
- Deployed [1658a12](https://github.com/habib-web-dev1/flowguard/commit/1658a12) with a one-time Workers Builds predeploy step for the D1 Time Travel bookmark, migration and column check. Verified the live bundle, readiness, health and signed-out project rejection. Removed the hook for routine deployments.
- Previous working release b654379. For rollback, restore that Worker and leave the additive projects table intact. See README for D1 recovery. No blockers. Next is Day 16.

### 2027-01-01 — Day 16
- Added owner-only issuance, one-time display, rotation and revocation for one active ingestion key per project. D1 stores a digest and records each change through audit triggers.
- Tested current, stale, revoked and archived credentials, project isolation, owner restrictions and absence of raw keys in captured application logs and audit data using local D1. Schema, lint, type checking, builds, Google tests and Wrangler dry run passed.
- Released [05055f3](https://github.com/habib-web-dev1/flowguard/commit/05055f3) with a one-time backup-first D1 migration 0003 hook. Verified the live bundle, health, readiness and signed-out rejection without issuing production keys. Removed the hook.
- Roll back to ccd1ec8 if necessary, retaining both additive tables. See README for D1 recovery. No blockers. Next is Day 17 event ingestion.

### 2027-01-01 — Day 17
- Added POST /api/events and migration 0004. An atomic insert derives the project from its active key. The endpoint accepts checkout identifiers, timestamp and bounded flat metadata. The project-scoped primary key prevents overwrites.
- Local D1 accepted a synthetic payment.success for demo-101. Verified the stored project, fields and metadata and rejected invalid inputs and inactive credentials. Lint, schema, access, email, Google, type checking, builds and Wrangler dry run passed.
- Released [90fe1f9](https://github.com/habib-web-dev1/flowguard/commit/90fe1f9) with the one-time backup-first migration hook. Verified live health, readiness and 401 responses for missing and unknown keys. Removed the temporary hook. No production test data was added.
- Roll back to 6156795 and retain the additive events table if necessary. See README for D1 recovery. No blockers. Next is Day 18 duplicate handling.

### 2027-01-01 — Day 18
- Used the existing project and event ID primary key from migration 0004. Matching retries return 200, conflicting reuses return 409 and neither changes the original record. No schema change.
- Verified one stored row after two deliveries in local D1. Also tested concurrent retries, metadata order and types, equivalent timestamps, separate projects, inactive keys, malformed inputs and the 8,192-byte boundary.
- Lint, schema, access, type checking, builds, Google tests and Wrangler dry run passed. No blockers. Next is Day 19 event history.
- Commit `feat: validate and deduplicate events`

### 2027-01-01 — Day 19
- Added event history for active projects with UTC day ranges, exact references, case-insensitive name search and 25-row cursor pages. Responses exclude metadata.
- Verified both migration 0005 indexes with query plans. Seeded 53 local D1 events and confirmed 51 in-range events across pages of 25, 25 and 1, including 50 equal timestamps. Tested exact page boundaries, invalid filters and access restrictions.
- Lint, schema, access, email, Google, type checking, builds and Wrangler dry run passed. Released [1b21231](https://github.com/habib-web-dev1/flowguard/commit/1b21231) with the backup-first index rollout. Verified the live bundle, signed-out rejection, health and readiness. Removed the temporary hook.
- For rollback, restore Worker 37ce7c8 and retain the compatible indexes. See README for D1 recovery. No blockers. Next is Day 20.

### 2027-01-02 — Day 20
- Added TanStack Query polling every 15 seconds for visible event history, refresh on return, a manual refresh button and the last successful UTC refresh time. The query includes workspace, project, filters and cursor.
- A second tab sent a synthetic event through the local API to D1. It appeared automatically in 14.9 seconds. A second event appeared in 0.5 seconds with manual refresh. These are single local observations.
- The in-app browser kept both tabs visible. A Vitest component test simulated visibility changes and confirmed no requests during 45 seconds hidden, immediate resume, timestamp updates and manual refresh.
- Schema, access, Google, type and build checks passed. No database migration. Next is Day 21.
- Commit `feat: refresh visible event feeds`

### 2027-01-02 — Day 21
- Added transaction tracing from project event history. Timelines use exact reference matching, ascending UTC timestamps and event ID tie-breakers. Entries include only names and times. The existing project/reference/time index supports this query.
- Verified demo-101 isolation across two local D1 projects, chronological ordering, metadata exclusion, cursor boundaries and access controls. Component tests covered tracing beyond a name filter, returning to the filtered feed and polling.
- Lint, schema, access, Google, feed, type checking, builds and Worker dry run passed. No migration or blockers. Next is Day 22.
- Commit `feat: trace related events`

### 2027-01-02 — Day 22
- Added versioned rules, project-scoped checks and incidents in migration 0006. Pending rows have a partial deadline index. Foreign keys restrict incidents to failed checks and a unique check ID prevents duplicates.
- Rebuilt the schema in memory and migrated local D1. Verified uniqueness, project isolation, preserved trigger evidence and indexed deadline ordering. Lint, type checking, builds, schema, access, email, Google, feed and Worker dry run passed.
- Deployed [aca71f2](https://github.com/habib-web-dev1/flowguard/commit/aca71f2) with a one-time D1 Time Travel bookmark and migration hook. Production readiness returned HTTP 200 with schema 0006 and Worker health passed. Removed the hook.
- Roll back to Worker 77fb0da if needed and retain the additive tables and indexes. See README for database recovery. No blockers. Next is Day 23 rule editing.

### 2027-01-02 — Day 23
- Added the fixed React Flow checkout diagram and keyboard form. Owners and editors can save disabled drafts per project. Viewers can read them. Migration 0007 records the author of each save.
- Verified Tab navigation, Enter to save and reopening the edited workflow locally. Access, stale save, schema, email, Google, feed, lint, typecheck, build and Worker dry run checks passed.
- Deployed [0214183](https://github.com/habib-web-dev1/flowguard/commit/0214183) with a one-time D1 Time Travel bookmark and migration hook. Verified live readiness HTTP 200 with schema 0007, Worker health, editor assets and HTTP 401 for signed-out draft access. Removed the hook.
- Roll back to Worker f0dc1b2 if needed and retain the nullable author column. See README for database recovery. No blockers. Next is Day 24 rule validation.

# FlowGuard — 45-day development plan

Build a small SaaS that detects missing steps in business workflows. Aim for 1–2 hours per day, a $0 hosting budget and one meaningful GitHub push per working day. Split larger tasks across days as needed. FlowGuard is a working name.

## Step 1 — Define the first working demo

A demo store emits `payment.success` for order `demo-101`. FlowGuard expects `order.confirmed` for the same project and reference within five minutes.

- [ ] **Success path** — Send both events on time and show a completed timeline with no incident.
- [ ] **Failure path** — Omit confirmation. Open one incident on the first scheduled check after the deadline and notify the owner. A five-minute scan interval can add roughly five minutes of delay, plus scheduling or backlog delays.
- [ ] **Recovery path** — Display a late confirmation, let an operator resolve the incident and preserve the history.
- [ ] **Safety check** — Duplicate events and repeated scans must leave the incident count unchanged.

Prioritize this loop if time runs short. Defer a general automation engine, paid subscriptions, automatic business transaction retries and public SDK publication until the core works reliably.

## Step 2 — Prepare accounts and tools

| When | Action | What to prepare |
| --- | --- | --- |
| Before Day 1 | Sign in to [GitHub](https://github.com/) | Confirm push access and link your Git email or GitHub-provided no-reply address to your account |
| Before Day 7 | Create a [Cloudflare](https://dash.cloudflare.com/sign-up) Free account | Verify email and choose a workers.dev subdomain. Grant the GitHub integration access only to this repository |
| Day 8 | Create D1 and bind it to the Worker | Use Wrangler locally and keep production data separate |
| Day 10 | Configure Better Auth | Generate a strong unique secret for each environment and set the correct base URL |
| Day 11 | Optional [Google login](https://console.cloud.google.com/) | OAuth client ID, secret and exact callback URLs |
| Day 30 | Optional [Discord](https://discord.com/) alerts | Private test channel webhook URL |
| Day 37 | Optional [npm](https://www.npmjs.com/) publication | Check package name availability before publishing. Local packages work without an account |
| Day 40 | Optional [Google AI Studio](https://aistudio.google.com/) | Verify eligibility and free quota first. Skip if billing is required |
| Later | Optional [Resend](https://resend.com/) | Check sender verification and domain requirements before enabling email |

No paid subscription, custom domain, AI key or payment provider is required for the first version. Use the in-app inbox as the default notification channel.

### Local preflight in PowerShell

Node.js, npm and Git were detected on this computer. Check again when starting and use a supported Node LTS version if dependencies require it.

```powershell
node --version
npm.cmd --version
git --version
git config --get user.name
git config --get user.email
```

- [ ] Choose an editor and reserve a daily work session.
- [x] Create an **empty** GitHub repository named `flowguard` without a generated README. Use public visibility only for code and sample data you intend to share.
- [x] Start in a separate project directory. Check that the Git root is the new folder before staging files.

```powershell
Set-Location D:\PGH\Web
New-Item -ItemType Directory -Path flowguard
Set-Location .\flowguard
git init -b main
git rev-parse --show-toplevel
New-Item -ItemType Directory -Path docs
Copy-Item ..\FlowGuard-Plan.md .\docs\roadmap.md
```

Create README.md, .env.example and .gitignore before the first commit. Put these patterns in .gitignore.

```gitignore
node_modules/
dist/
coverage/
.wrangler/
.env
.env.*
!.env.example
.dev.vars
.dev.vars.*
playwright-report/
test-results/
```

Use empty placeholders in .env.example. Keep local Worker secrets in .dev.vars and hosted secrets in Cloudflare Worker settings. Never place private credentials in VITE_ variables, browser code, screenshots or Git history. D1 uses a Worker binding named DB.

```dotenv
BETTER_AUTH_URL=
BETTER_AUTH_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
DISCORD_WEBHOOK_URL=
```

## Step 3 — Choose the architecture

| Layer | Tools and purpose |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS, shadcn/ui and optional Motion |
| Data and forms | TanStack Query, React Hook Form and Zod. Add Zustand only for shared editor state if needed |
| Visualization | Recharts for analytics and React Flow for the rule editor |
| API | Hono on Cloudflare Workers, serving /api routes alongside static frontend assets |
| Storage | Cloudflare D1 with Drizzle ORM and versioned SQL migrations |
| Identity | Better Auth with email/password and optional Google OAuth |
| Background work | Cloudflare Cron Triggers and persistent D1 pending checks |
| Quality | Vitest, Playwright, TypeScript and linting |
| Delivery | GitHub main branch to Cloudflare Workers Builds |

```text
flowguard/
  apps/web/             Dashboard and landing page
  apps/api/             HTTP API and scheduled handler
  packages/database/    Schema and migrations
  packages/shared/      Types and validation
  packages/sdk/         Node.js client
  examples/demo-store/  Synthetic checkout
  docs/                 Roadmap, architecture, API reference, development log
  .github/workflows/    Optional CI checks
  README.md
  CHANGELOG.md
  CONTRIBUTING.md
  .env.example
  .gitignore
  package.json
  package-lock.json
```

Create folders as needed. Use a single npm workspace lockfile. Configure root scripts for dev, lint, typecheck, test, build and test:e2e as the corresponding tools are introduced.

### Free hosting guardrails

Planning snapshot from Cloudflare documentation. Recheck before deployment because allowances can change.

| Resource | Free allowance |
| --- | --- |
| Worker requests | 100,000 per day |
| Static asset requests served directly | Free and unlimited |
| Worker CPU | 10 ms per invocation on Free |
| D1 reads and writes | 5 million rows read and 100,000 rows written per day |
| D1 storage | 5 GB total across the account |
| Workers Builds | 3,000 build minutes per month |

One event can consume multiple reads and writes. Start with seven days of demo event history, small indexed batches, capped payloads and polling only on visible pages. Preserve records needed for open incidents. Monitor usage weekly. If limits approach, slow polling and reduce demo traffic before considering any paid service.

References include [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) and [Workers Builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/).

## Step 4 — Establish the GitHub routine

For the first push, replace YOUR_USERNAME with your GitHub username.

```powershell
git remote add origin https://github.com/YOUR_USERNAME/flowguard.git
git add README.md .gitignore .env.example docs/roadmap.md
git diff --cached
git commit -m "chore: initialize FlowGuard repository"
git push -u origin main
```

Each following day, start with a clean working tree and run `git pull --ff-only`. Pick one task, implement it, run the available checks, update docs/development-log.md and tick completed items in docs/roadmap.md. Stage only intended paths. The example below assumes the Day 2 scripts are already configured.

```powershell
git status --short
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
git add -p
git status --short
git diff --cached
git commit -m "feat: add accessible design primitives"
git push origin main
```

Use `git add path/to/file` for new files. Stop and fix failing checks before merging. For unfinished work, push a feature branch with `git push -u origin HEAD` and merge when stable. Verify the commit on GitHub and the live site after deployment. Avoid empty commits. See [GitHub contribution rules](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference).

Daily log template

```markdown
### YYYY-MM-DD — Day NN
- Built
- Verified
- Learned or blocked by
- Next task
- Commit or pull request
```

## Step 5 — Follow the daily milestones

## Week 1 — Foundation and design

### Day 01 — Initialize the repository

- [x] Initialize a standalone FlowGuard repository with README, .gitignore, .env.example and this roadmap.
- [x] Create the public GitHub repository.
- [x] Check staged files for secrets before the first push.
- [x] Confirm the README appears on main.
- [x] Push after verification. Suggested commit `chore: initialize FlowGuard repository`

### Day 02 — Configure the workspace

- [x] Set up npm workspaces, React with Vite, TypeScript, Hono, linting and shared types. Commit the lockfile.
- [x] Run a clean npm ci and build.
- [x] Push after verification. Suggested commit `chore: configure TypeScript workspaces`

### Day 03 — Build the design system

- [x] Set up Tailwind, shadcn/ui, typography, spacing and theme tokens. Create reusable buttons, cards and inputs.
- [x] Check contrast and keyboard focus in both themes.
- [x] Push after verification. Suggested commit `feat: add accessible design primitives`

### Day 04 — Build the landing page

- [x] Add navigation, a concise product explanation and a link to a sample incident timeline.
- [x] Follow the main action on desktop and mobile.
- [x] Push after verification. Suggested commit `feat: introduce the event monitoring demo`

### Day 05 — Explain the integration

- [x] Add a sample SDK call, a missing-event example and footer links. Label planned features clearly.
- [x] Check every link and copy the code sample.
- [x] Push after verification. Suggested commit `docs: illustrate the checkout monitoring workflow`

### Day 06 — Polish responsive layouts

- [x] Add mobile navigation, saved theme preferences and reduced motion support.
- [x] Test at 360px and 1280px and reload to verify preferences.
- [x] Push after verification. Suggested commit `fix: improve mobile navigation and theme persistence`

### Day 07 — Deploy a first version

- [x] Configure and verify Vite assets and a Hono health endpoint through one local Worker.
- [x] Connect GitHub to Workers Builds. Configure main for production.
- [x] Open the workers.dev URL and check /api/health after a push.
- [x] Push after verification. Suggested commit `ci: deploy the landing page and health endpoint`

## Week 2 — Accounts and dashboard

### Day 08 — Connect D1

- [x] Create separate local and hosted D1 databases with Wrangler. Bind DB to the Worker and configure Drizzle.
- [x] Run a simple query locally and remotely without exposing database details.
- [x] Push after verification. Suggested commit `feat: connect the API to D1`

### Day 09 — Create migrations

- [x] Add Better Auth tables, workspaces and memberships. Define ownership constraints and indexes. Test locally before applying hosted migrations.
- [x] Rebuild an empty local database from versioned migrations.
- [x] Push after verification. Suggested commit `feat: add account and workspace schema`

### Day 10 — Add email sign-in

- [x] Configure Better Auth, server secrets, registration, login and logout. Limit sign-up to demo testers until abuse controls are ready.
- [x] Test wrong passwords, duplicate accounts and logout.
- [x] Push after verification. Suggested commit `feat: implement email authentication`

### Day 11 — Add Google login

- [x] Register OAuth callbacks for local and hosted environments. Store the client secret in Worker secrets. Keep email login usable independently.
- [x] Test login, cancelled consent and session expiry.
- [x] Push after verification. Suggested commit `feat: support Google sign-in`

### Day 12 — Protect data

- [x] Validate the session and workspace membership on every private API route. Redirect signed-out dashboard visitors.
- [x] Verify a second account cannot read the first workspace.
- [x] Push after verification. Suggested commit `feat: enforce workspace access checks`

### Day 13 — Build dashboard navigation

- [x] Add the sidebar, workspace picker, breadcrumbs and loading, empty and error states.
- [x] Navigate on mobile and refresh a deep link.
- [x] Push after verification. Suggested commit `feat: build dashboard navigation`

### Day 14 — Add settings

- [ ] Let users edit their profile and owners rename workspaces. Validate input with Zod and React Hook Form.
- [ ] Confirm persistence and reject unauthorized edits.
- [ ] Push after verification. Suggested commit `feat: add profile and workspace settings`

## Week 3 — Event monitoring

### Day 15 — Manage projects

- [ ] Add project tables, creation, listing, renaming and archiving. Scope each operation to the workspace.
- [ ] Archive a project and verify unrelated projects remain visible.
- [ ] Push after verification. Suggested commit `feat: manage monitored projects`

### Day 16 — Issue project keys

- [ ] Generate server-only ingestion keys, show each once, store hashes and support rotation and revocation.
- [ ] Confirm revoked keys fail and logs contain no credentials.
- [ ] Push after verification. Suggested commit `feat: manage scoped ingestion keys`

### Day 17 — Receive events

- [ ] Implement POST /api/events with project key authentication, event ID, name, reference ID, timestamp and limited metadata.
- [ ] Submit a synthetic event and find it in the correct project.
- [ ] Push after verification. Suggested commit `feat: ingest project events`

### Day 18 — Prevent duplicate events

- [ ] Validate payloads, enforce size limits and add a unique project and event ID constraint. Reject conflicting reuses.
- [ ] Send the same event twice and confirm one stored row.
- [ ] Push after verification. Suggested commit `feat: validate and deduplicate events`

### Day 19 — Browse event history

- [ ] Index project, reference and time fields. Add cursor pagination, date filters and name search.
- [ ] Check page boundaries using seeded events.
- [ ] Push after verification. Suggested commit `feat: filter and paginate event history`

### Day 20 — Refresh the feed

- [ ] Use TanStack Query polling while visible, pause in hidden tabs and offer manual refresh. Show the last refresh time.
- [ ] Send an event from a second tab and measure the delay.
- [ ] Push after verification. Suggested commit `feat: refresh visible event feeds`

### Day 21 — Trace a transaction

- [ ] Group events by project and reference ID. Show a time-ordered timeline with redacted details.
- [ ] Use identical references in two projects and verify separation.
- [ ] Push after verification. Suggested commit `feat: trace related events`

## Week 4 — Workflows and incidents

### Day 22 — Model rules

- [ ] Add rules, pending checks and incidents. Index due times and enforce one incident per failed check.
- [ ] Run migrations and verify uniqueness constraints.
- [ ] Push after verification. Suggested commit `feat: store workflow rules and deadlines`

### Day 23 — Build the rule editor

- [ ] Use React Flow for a fixed trigger, wait, expected event and action sequence. Include a keyboard-friendly form.
- [ ] Save and reopen a workflow.
- [ ] Push after verification. Suggested commit `feat: add a visual rule editor`

### Day 24 — Validate rules

- [ ] Configure event names, timeout, enabled state and action. Validate on the server and preserve rule versions for open checks.
- [ ] Reject empty event names and invalid timeouts.
- [ ] Push after verification. Suggested commit `feat: validate workflow configuration`

### Day 25 — Detect missing events

- [ ] Create a pending check on the trigger. Match by project, reference and expected event within the time window. Handle out-of-order arrival.
- [ ] Use a fake clock to test timely, late and absent confirmations.
- [ ] Push after verification. Suggested commit `feat: detect missing confirmations`

### Day 26 — Schedule checks

- [ ] Configure a Cron Trigger every five minutes. Process indexed due rows in small batches with safe repeat execution.
- [ ] Run the same scheduled job twice and verify consistent results.
- [ ] Push after verification. Suggested commit `feat: evaluate due workflows on a schedule`

### Day 27 — Open incidents

- [ ] Create an incident for each overdue unmatched check and attach the supporting timeline.
- [ ] Simulate a missing confirmation and verify one incident.
- [ ] Push after verification. Suggested commit `feat: open incidents for overdue checks`

### Day 28 — Resolve incidents

- [ ] Support acknowledgement, resolution notes and late confirmation history. Preserve the original failure record.
- [ ] Resolve an incident and verify actor, time and reason.
- [ ] Push after verification. Suggested commit `feat: record incident resolution history`

## Week 5 — Alerts, recovery and reporting

### Day 29 — Notify users

- [ ] Create a notification inbox with unread counts and links to incidents.
- [ ] Verify only authorized users see each alert.
- [ ] Push after verification. Suggested commit `feat: add an incident inbox`

### Day 30 — Connect Discord

- [ ] Use a private test channel and a secret webhook URL. Send minimal incident summaries and handle delivery failures.
- [ ] Test a successful delivery and a simulated failed request.
- [ ] Push after verification. Suggested commit `feat: send optional Discord alerts`

### Day 31 — Retry safely

- [ ] Allow authorized users to retry failed demo notifications only. Record attempts, limit retries and use idempotency where supported. Never replay payments.
- [ ] Double-click retry and verify only one job starts.
- [ ] Push after verification. Suggested commit `feat: add controlled notification retries`

### Day 32 — Build analytics

- [ ] Use Recharts for event volume, incident counts and average resolution time. Bound date ranges and database reads.
- [ ] Compare totals against known fixtures.
- [ ] Push after verification. Suggested commit `feat: chart incident trends`

### Day 33 — Report business impact

- [ ] Count distinct affected references and sum optional amounts by currency. Label estimates and exclude duplicate references.
- [ ] Verify two incidents for one order count once.
- [ ] Push after verification. Suggested commit `feat: estimate affected order value`

### Day 34 — Manage the team

- [ ] Implement owner, editor and viewer roles with expiring invitation links. Protect the last owner.
- [ ] Test each role against the API and reject expired invitations.
- [ ] Push after verification. Suggested commit `feat: add workspace roles and invitations`

### Day 35 — Add audit history

- [ ] Record rule edits, key changes, role changes and retry attempts without storing secrets.
- [ ] Inspect audit records for actor, action, target and time.
- [ ] Push after verification. Suggested commit `feat: log administrative actions`

## Week 6 — SDK, integration and quality

### Day 36 — Build the SDK

- [ ] Create a typed Node.js client with track(), stable event IDs, timeouts and bounded retries for transient errors.
- [ ] Test successful, unauthorized and timed-out requests.
- [ ] Push after verification. Suggested commit `feat: create the Node event client`

### Day 37 — Document the SDK

- [ ] Write installation, authentication, payload and error examples. Use npm pack and install locally before considering publication.
- [ ] Run the quickstart in a clean example app.
- [ ] Push after verification. Suggested commit `docs: add an SDK quickstart`

### Day 38 — Integrate an existing project

- [ ] Use a local development copy of TrendMart or LocalChefBazaar with synthetic orders. Emit backend events after successful operations.
- [ ] Trace a test order without touching production or committing credentials.
- [ ] Push after verification. Suggested commit `feat: demonstrate checkout event integration`

### Day 39 — Create the public demo

- [ ] Provide isolated sample data, success and failure buttons and a reset option. Cap usage and keep real dashboards private.
- [ ] Complete both scenarios in a signed-out browser.
- [ ] Push after verification. Suggested commit `feat: add a sandboxed checkout demo`

### Day 40 — Explain incidents

- [ ] Generate a deterministic summary of evidence and suggested checks. Optionally add AI using only redacted demo data if a free quota is available.
- [ ] Disable the provider and verify the summary still works.
- [ ] Push after verification. Suggested commit `feat: explain incidents from timeline evidence`

### Day 41 — Automate regression tests

- [ ] Cover rule timing, duplicate events, access control and retry behavior with Vitest. Add a Playwright checkout journey.
- [ ] Run tests from a clean checkout and fix failures.
- [ ] Push after verification. Suggested commit `test: cover critical monitoring journeys`

### Day 42 — Review performance and access

- [ ] Check indexes, retention, request limits, secret handling, permissions and free-tier usage. Document rollback and recovery.
- [ ] Run a bounded sample workload and inspect usage and logs.
- [ ] Push after verification. Suggested commit `perf: bound database and worker usage`

## Week 7 — Release

### Day 43 — Polish the interface

- [ ] Review keyboard access, responsive layouts, labels, contrast, error recovery and empty states.
- [ ] Complete the demo on mobile and with keyboard only.
- [ ] Push after verification. Suggested commit `fix: polish accessibility and dashboard states`

### Day 44 — Prepare launch documentation

- [ ] Add screenshots using synthetic data, setup instructions, architecture, API reference, limits, live URL and changelog. Review the repository for secrets.
- [ ] Follow the README from a fresh clone.
- [ ] Push after verification. Suggested commit `docs: prepare the release guide`

### Day 45 — Release v1.0.0

- [ ] Apply reviewed migrations, deploy main and run the launch checklist. Tag the verified commit and create GitHub release notes.
- [ ] Verify the public URL, health endpoint and both demo paths after deployment.
- [ ] Push after verification. Suggested commit `chore: prepare FlowGuard v1.0.0`

## Step 6 — Launch checklist

- [ ] A new developer can install dependencies, migrate a local database and run the demo from the README.
- [ ] The public demo uses synthetic records and cannot access connected projects.
- [ ] A valid event appears in the timeline, an omitted event opens one incident and a delayed event preserves history.
- [ ] Revoked keys, unauthorized users and duplicate requests are handled correctly.
- [ ] The deployed UI works on desktop and mobile. Verify login, logout, navigation and the scheduled handler.
- [ ] Review usage, retention, deployment logs and rollback instructions. Record the last working deployment and back up hosted data before schema changes.
- [ ] Confirm the live URL and release notes. After checks pass, run `git tag -a v1.0.0 -m "FlowGuard MVP"` then `git push origin v1.0.0` and publish the GitHub release.

## After launch

Review feedback and quota usage weekly. Consider verified email delivery, more integrations, signed recovery callbacks and paid plans only after validating demand. Keep the free demo available independently of optional providers.

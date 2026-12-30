# FlowGuard project rules

## Scope and priorities
- Read docs/roadmap.md and docs/development-log.md before work. The roadmap governs all milestone-specific requirements, acceptance checks and release gates. Follow the requested day only. Aim for one meaningful task in 1–2 hours. Carry unfinished work forward explicitly.
- Prioritize the demo store. For demo-101, match payment.success to order.confirmed in the same project and reference within five minutes. Timely confirmation completes the timeline without an incident. The first scheduled check after a missed deadline opens one incident and alerts the owner. Explain scan and backlog delays. Show late events and preserve history through manual resolution.
- Defer general automation, subscriptions, automatic transaction retries and public SDK publication until the core is reliable. Never replay payments.

## Architecture
- Create directories and scripts as needed. Use npm workspaces with one committed root package-lock.json. Use supported Node LTS when required and npm.cmd in PowerShell.
- apps/web uses React, Vite, TypeScript, Tailwind, shadcn/ui, TanStack Query, React Hook Form, Zod, Recharts and React Flow. Motion is optional. Add Zustand only if shared editor state needs it. Support both themes, keyboard navigation, focus, contrast and mobile layouts.
- apps/api uses Hono on Cloudflare Workers with /api and static assets. Use Better Auth email/password, optional Google OAuth with exact callback URLs, and unique secrets and base URLs per environment.
- packages/database owns Drizzle and versioned SQL migrations for D1 binding DB. Separate local Wrangler data from production. Persist pending checks in D1 and schedule scans with Cron Triggers.
- Share types and validation in packages/shared. Keep the Node client in packages/sdk and synthetic checkout in examples/demo-store. Keep docs in docs/ and optional CI in .github/workflows/.

## Data and access
- Commit empty placeholders only in .env.example. Store local secrets in .dev.vars and hosted secrets in Worker settings. Keep secrets out of VITE_ variables, client code, screenshots, logs, audit records and Git history.
- Enforce membership, project scope and roles server-side for every protected action. Show server ingestion keys once, store hashes, allow rotation and revocation. Audit rule, key, role and retry changes.
- Validate and cap event payloads and metadata. Enforce unique project and event ID pairs, reject conflicting reuse and make duplicate delivery and repeated scans safe. Redact timeline details. Use stable SDK event IDs, timeouts and bounded transient retries.
- Default to in-app alerts. Limit manual retries to authorized failed demo notifications, deduplicate jobs, cap attempts and record outcomes. Isolate public synthetic data from real projects. Use only redacted demo data for optional AI and retain deterministic summaries.

## Cost and delivery
- Stay at $0. Keep optional integrations independent. Recheck roadmap quota references before deployment and monitor weekly. Use small indexed batches, visible-page polling and seven days of demo history. Preserve open incident evidence. Reduce polling and traffic near limits.
- Start subsequent sessions with git status and a clean tree, then git pull --ff-only. Preserve unrelated work. Run available root lint, typecheck, test, build and relevant test:e2e scripts. Use Vitest for logic and Playwright for checkout. Fix failures before merging.
- Tick verified roadmap items and log date, day, work, checks, blockers, next task and commit or PR. Stage intended paths only. Review git status and git diff --cached for secrets. Use descriptive conventional commits. Avoid empty commits.
- Aim for one verified GitHub push per working day. Use main for stable work and a feature branch for unfinished changes. Verify GitHub after pushing. Limit Workers Builds access to this repository and deploy from main. Verify the live site after deployment.
- Before hosted schema changes back up data and review migrations. Document rollback and the last working deployment. Complete the roadmap launch checklist before tagging v1.0.0 and publishing release notes.

# FlowGuard

FlowGuard will detect missing steps in business workflows. The first demo follows order `demo-101` from payment to confirmation.

When `payment.success` arrives, the store has five minutes to send `order.confirmed` for the same project and order. If confirmation is missing, the next scheduled scan opens one incident and alerts the owner. A late confirmation stays visible when the operator resolves the incident.

## Project status

Day 1 establishes the repository. There is no runnable application or dependency installation yet.

- [Development roadmap](docs/roadmap.md)
- [Development log](docs/development-log.md)
- [Project rules](AGENTS.md)

The planned stack uses React and TypeScript with a Hono API on Cloudflare Workers and D1 storage. Keep local Worker secrets in `.dev.vars` and leave [.env.example](.env.example) blank.

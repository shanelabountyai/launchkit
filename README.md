# launchkit

Launch Readiness Board: a launch lead builds a product launch, campaign or rebrand from a template held as data,
reads readiness computed by rules held as data, records a go/no-go decision with an audit trail, and asks a slip
simulator what moves when a date moves. Built by Lab Intelligence.

> **Scope honesty.** launchkit is a learning and portfolio project by Lab Intelligence. It is not deployed and nobody
> has used it. Every person, company, product and address in it is invented (`example.com` addresses). Every duration,
> offset, gate, date, severity and rule value in this document is an **illustrative** value chosen for the worked
> examples; none is a benchmark or a recommendation, and nothing here measures how often launches succeed or fail.
> The optional AI assist runs against a fake model with a fixture response and a template fallback: this repository
> makes no model call and holds no API key.

**Numbers on this page.** Each count, date and figure was printed by the command named beside it. Version numbers
(Next.js 16, Postgres 17, Node 22, saas-foundation v1.7.0) name the stack in `package.json` and `FOUNDATION_VERSION`;
"Tindle 2" is an invented product's name. Nothing here is a statistic about launches.

## At a glance

- **Who it is for.** Inside the product: a launch lead running a launch across several teams, the workstream owners
  doing the work, the executive sponsor who owns the outcome, and the approver who makes the go/no-go call. Reading
  the repository: hiring managers for senior marketing-operations and applied-AI roles, and Lab Intelligence prospects.
- **What was decided.** A launch is built from a versioned template (workstreams, tasks with durations, due offsets and
  dependencies, gates with criteria). Each workstream names its Accountable. Readiness is computed on read by rules whose
  severities are data. Every change is an event in an append-only log, refused attempts included, and the launch's
  state is replayed from it. The go/no-go decision is checked against a policy held as data; a person decides. The
  decisions and their reasons are in [`docs/launchkit/DECISIONS.md`](docs/launchkit/DECISIONS.md).
- **What was left out.** Working-day calendars and holidays, resource levelling, budgets, attachments, integrations,
  notifications that leave the app, and any live model call ([PRD section 16](docs/launchkit/PRD.md)).
- **The journey.** The lead creates a launch from a template, names a sponsor and an approver, and fills the RACI.
  Owners move their tasks and leave notes. The board shows each workstream as ready, at risk or not ready with the
  reasons, and each gate as upcoming, met, met late or unmet. The schedule shows the critical path and what will be
  late; the slip simulator answers "if this moves, what moves with it?" without saving anything. The lead opens the
  go/no-go meeting, each Accountable votes, and the approver decides; a decision that breaks the policy is refused
  with its reasons and stays in the trail.
- **Why someone comes back in week three.** The board, the gates and the critical path are the agenda for the weekly
  launch meeting, and each owner's status and reasons are on the page the sponsor reads.
- **Design.** Plain, table-first pages; status is always a word, never colour alone; light and dark; usable on a
  phone ([`docs/launchkit/DESIGN-BRIEF.md`](docs/launchkit/DESIGN-BRIEF.md)).
- **The thesis it serves.** Shane's position, stated as a position and not as a finding: launches and AI projects fail
  on people and process, not technology. launchkit does not prove it. It writes the people-and-process side of a
  launch down as rules a team would have to agree on: who is accountable, what "ready" means, what blocks a go.

## See it

[`docs/DEMO.md`](docs/DEMO.md) is a click-through of the invented company Quobble & Fenn: `npm run launch:demo` prints
**4 launches, 58 events (56 applied, 2 refused)** and **9** invented people, read on the pinned day **2027-03-08**. One
launch is ready, one at risk, one must move (the schedule says "Launch must move 5 days"), and one is in a go/no-go
meeting with a refused decision in its trail. The same tour runs in CI as `e2e/launch-demo.spec.ts`.

```bash
npm ci
npm run db:setup      # local Postgres 17: creates the databases and .env.local (which sets DEMO_MODE=1)
npm run seed:launch   # the demo org; idempotent; refuses a database not on this machine
npm run dev           # then open /demo on the address it prints
```

## How it works

- **Pure engines** in `src/lib/launch/` (`npm run launch:lint` prints "13 files under src/lib/launch, 0 problems"):
  template validation and the dependency graph, readiness, gates, the schedule and slip simulator, the decision checks,
  the lifecycle replay and the fake assist. They import only each other and `zod`, take "today" as an argument, use
  whole calendar days as integers and basis points for shares, and never read a clock, the network or a database.
- **Rules as data** in `config/launchkit/`: illustrative templates (a product launch, and a small one for the lifecycle
  examples), the readiness severities, the decision policy, the assist's word list and the org's day offset. An org
  uploads its own versions; a launch pins the versions it was created with.
- **One store** (`src/app/o/[org]/launches/store.ts`) turns rows into engine inputs and back. A launch stores its
  events, never its state, readiness, due dates or critical path; each read replays the log. A database trigger refuses
  any update of an event, and any delete except the cascade of a deleted org, and every accepted event writes an audit row in the same transaction.
- **Pages** under `src/app/o/[org]/launches/`: the launch list, a create form, the board, a page per workstream (tasks,
  RACI, the labelled assist draft), the schedule with the slip simulator, the go/no-go meeting, the audit trail, and the
  templates and configuration. A form appears only when the lifecycle engine would not refuse that person for their
  launch role in that state.
- **The assist** drafts a workstream's status summary from its counts and notes, through a `FakeModel` that returns a
  stored fixture response or nothing, with a template fallback. It is off until an org saves an assist document, it
  is labelled "Draft from a fake model (fixture)" or "Template summary", and it never sets a status, vote, decision or
  date.

## What was checked, and how

| Check | Command | Printed at the Phase 4 head |
|---|---|---|
| The PRD's worked examples, derived by hand, as golden cases | `npm run launch:eval` | `36 cases, 36 match, 0 differ` |
| The demo launches against their hand derivation | `npm run launch:demo` | `4 launches, 58 events (56 applied, 2 refused); 4 match the hand derivation, 0 differ` |
| Engine and page-helper tests (no database) | `npm run test:launch` | `Tests  1001 passed (1001)` |
| No forbidden import or token in the engines | `npm run launch:lint` | `13 files under src/lib/launch, 0 problems` |
| The golden fixtures match their hashed manifest | `npm run fixtures:check` | `9 files, 0 problems` |
| No template-owned file edited | `npm run foundation:drift` | `clean against v1.7.0 (modules removed: billing)` |

The database tests, the build and the Playwright tests (the lifecycle through the pages, the slip simulator, every
launch page at a phone width in light and dark with axe-core's default rules, and the demo tour) run in CI; their
results for each phase are in [`NEXT.md`](NEXT.md) and the pull requests. What was not verified, including the
row-level-security enforce leg and any screen-reader or keyboard walk-through, is in
[`docs/launchkit/CLOSEOUT.md`](docs/launchkit/CLOSEOUT.md).

A passing test shows that the code does what the PRD's rules say on the cases written down. It does not show that the
rules fit a real launch team ([PRD section 17](docs/launchkit/PRD.md)).

## Commands

| Command | What it does |
|---|---|
| `npm run seed:launch` | the Quobble & Fenn demo (needs `DEMO_MODE=1`, which the script sets); a second run adds nothing; refuses a database not on this machine unless `ALLOW_CLOUD_DB=1` |
| `npm run launch:demo` | replays the demo launches through the engines and prints every number `docs/DEMO.md` uses; exits 1 on a difference |
| `npm run launch:eval` | every golden case, one line each, then totals; exits 1 on a difference |
| `npm run test:launch` | the engine tests (no database) |
| `npm run launch:lint` | fails on a forbidden import or token under `src/lib/launch/` |
| `npm run fixtures:check` | the golden fixtures against their manifest |
| `npm test` | vitest against the local test database: unit, integration and the foundation's invariants |
| `npm run test:e2e` | Playwright against a production build |
| `npm run lint` / `typecheck` / `build` | ESLint, `tsc`, `next build` |
| `npm run foundation:drift` | fails if a template-owned file was edited |
| `npm run foundation:status` | the template release in use against the latest tag it can see. On 2026-12-20 it printed `current v1.7.0, latest v1.7.0`, but with no `template` remote it compares local tags only; `git ls-remote --tags` on saas-foundation listed v1.7.0 as its newest tag the same day |

## Documents

- [`docs/launchkit/PRD.md`](docs/launchkit/PRD.md): the rules and the worked examples.
- [`docs/launchkit/DECISIONS.md`](docs/launchkit/DECISIONS.md): every call made, with the option not taken. It outranks the PRD.
- [`docs/launchkit/IMPLEMENTATION_PLAN.md`](docs/launchkit/IMPLEMENTATION_PLAN.md) and the phase plans beside it.
- [`docs/launchkit/CLOSEOUT.md`](docs/launchkit/CLOSEOUT.md): what was built, what was verified and how, what was not.
- [`NEXT.md`](NEXT.md): the session log, newest first.

## Built on saas-foundation

A tree copy of saas-foundation v1.7.0 (Next.js 16, Prisma 7, PostgreSQL 17, vitest, Playwright, Node 22), with no
shared git history: magic-link sign-in with TOTP, orgs and roles, one authorization path, row-level security, an
append-only audit log. `billing` is removed; `notifications`, `sso` and `apikeys` are kept and unwired. Template-owned
paths are never edited (`npm run foundation:drift`). The template's own documents stay as they came:
`FOUNDATION_SPEC.md`, `IMPLEMENTATION_PLAN.md`, `CHANGELOG.md`, `BACKLOG.md`.

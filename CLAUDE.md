# CLAUDE.md — launchkit

Launch Readiness Board: a launch lead builds a product launch, campaign or rebrand from a template held as data
(workstreams, tasks with durations, due offsets and dependencies, readiness gates with criteria), fills a RACI per
workstream, and reads readiness computed on read by rules held as data. A go/no-go meeting records each workstream's
vote with reasons and the approver's decision with conditions, checked by a closed set of rules, with a full audit
trail. A critical path and a slip simulator run over the dependency graph. A learning and portfolio project by Lab
Intelligence, on a tree copy of saas-foundation v1.7.0. **Synthetic data only. Not deployed. The AI assist runs on a
fake model with a fixture response and a template fallback, permanently in this repository.** Keep the scope-honesty
block in `README.md` verbatim (it is copied from `docs/launchkit/PRD.md`).

Read first, in order: `NEXT.md` (session state; the top section is the latest run), `docs/launchkit/DECISIONS.md`
(authoritative; outranks the PRD), `docs/launchkit/PRD.md` (what), `docs/launchkit/IMPLEMENTATION_PLAN.md` (phases
and gates), the current phase plan (`docs/launchkit/PHASE-1-PLAN.md`).

## Honesty rules

1. **No invented numbers.** No statistics, benchmarks, launch success or failure rates, time-saved figures,
   percentages or adoption figures unless a command in this repository printed them, and then with the command. A
   value chosen for an example is labelled illustrative. The templates, durations, offsets, gates, severities and
   policy in `config/launchkit/` are illustrative and say so.
2. **No testimonials, logos, quotes, customers or users.** There are none.
3. **Synthetic data only.** Invented people, companies and products (Quobble & Fenn, Tindle 2), addresses on
   `example.com`. Never a real name, brand, company, address or export in the repository, a fixture or a test.
4. **Not deployed.** Never write "live", "launched", "in production", "customers" or "users" about launchkit (the
   `launched` state of an invented in-app launch is a domain word, not a claim about this app). Do not create hosting
   projects, accounts, domains, environment variables or secrets. `.env.example` holds names only.
5. **The fake stays a fake.** No provider SDK, no AI SDK, no API key, no live model call: not locally, not in CI, not
   in a test. Output from `FakeModel` is never presented as model output or as accuracy.
6. **Nothing is sent.** No live email, SMS, chat message or webhook. A notice is a row a person reads.
7. **Say what a test shows.** "36 golden cases pass" is a fact; "correct" and "finds every risk" are not. The limits are
   in PRD section 17.
8. **The thesis is a thesis.** "Launches and AI projects fail on people and process, not technology" is Shane's
   position. Write it as his position, never as a finding.
9. **Never name PMI. Never use a "26 to 3" figure.** (Shane's cross-repo copy rules.)
10. **Report what could not run.** If a command cannot run in this session, record the command and the error in
    `NEXT.md` and the pull request. Never write that something passed unless you saw it pass.
11. **No biography here.** Copy about Shane or Lab Intelligence beyond "built by Lab Intelligence" is his to write.

## Non-negotiables

1. **All date, readiness and critical-path math is pure and takes `today` as an argument.** `src/lib/launch/` imports
   only itself and `zod`. No clock, randomness, network, environment, database, Next.js, `@/core`, `@/modules` or
   `@/app`. `launch:lint` enforces it.
2. **Integer days.** Dates are `YYYY-MM-DD` strings turned into integer day numbers by civil-date arithmetic. `Date` is
   not used under `src/lib/launch/`. No float, `parseFloat` or `toFixed`. Proportions are basis points by floor division
   through the one `idiv` helper.
3. **Nothing derived is stored.** A launch stores its events. State, readiness, gate status, due dates, float and the
   critical path are computed on read. No model gains a readiness, gate-status, due-date, float or critical-path column
   (a structure test scans the schema from Phase 2). A date of fact (done on, decided on) may be stored.
4. **The event log is append-only.** No code path edits or deletes a launch event; from Phase 2 a database trigger
   refuses it. State changes only through the one lifecycle function (`replay`).
5. **Closed sets in a fixed order.** Every event gets exactly one result code in the stated precedence, and a refused
   event is still recorded. Readiness reasons, decision checks and template validation codes report all that apply, in
   order. A new code needs a `DECISIONS.md` row first.
6. **Rules are data.** No workstream, task, duration, offset, gate, criterion, severity or decision-policy switch is
   hard-coded in an engine; it comes from validated configuration.
7. **Dependency cycles are refused** with `CYCLE` and the cycle's keys, before any schedule runs.
8. **Code checks; people decide; the assist only drafts.** The engine refuses a decision that breaks the policy; a
   person makes it. Assist output never sets a status, vote, decision or date.
9. **Deterministic.** The same events, configuration and `today` give byte-identical canonical JSON. Tasks in
   topological order (smallest key first), workstreams in template order, items by code point.
10. **Golden values are frozen.** Expected values come from the PRD's worked examples, derived by hand. If an engine
    and a golden case disagree, stop and show Shane both derivations in `NEXT.md`. Never edit an expected value, and
    never delete, skip or weaken a test, invariant or gate, to get green.
11. **Template-owned paths are never edited** (`src/core/**`, `src/modules/**`, `prisma/schema/core.prisma` and the
    module schema files except back-relation lines ending `// app`, template migrations, `tests/invariants/**`,
    `scripts/foundation-*.ts`, `FOUNDATION_VERSION`, the template's security routes: login, demo, onboarding, account,
    settings, share, health, cron, `src/proxy.ts`). `npm run foundation:drift` must pass. An unavoidable patch goes in
    `FOUNDATION_PATCHES.md` with a `D-` row.

## Foundation rules (the template's, unchanged)

- launchkit's own code lives in `src/lib/launch/` (pure engines), `config/launchkit/` (illustrative templates and
  rules), `fixtures/` (golden cases), `tests/launch/`, `scripts/launch/`, and from Phase 2
  `prisma/schema/launchkit.prisma` and `src/app/o/[org]/launches/`.
- Every page and route handler awaits `requireOrg` first. Every server action is built by `orgAction`, every row id in
  its schema is `ref('<model>')`, and a row from another org is `notFound()` before any other answer (INV-01 to 04).
- Every org-owned table has `orgId`, an RLS policy (`npm run rls:policies`), an entry in `src/app/export-hooks.ts` and
  a harness row in `tests/fixtures/app.ts`.
- Reads and writes go through `withOrg(ctx, tx => ...)`. "Now" in app code comes from `src/core/clock.ts` and is
  turned into a `YYYY-MM-DD` day at the edge before it reaches an engine; no bare `new Date()` for the current time.
- Every accepted launch event writes its `AuditEvent` row in the same transaction.

## Working rules

- **Phase gate.** Do not start a phase until the previous phase's exit criteria pass. Phases: 0 clone setup, 1 pure
  engines and fixtures, 2 schema and persistence, 3 UI, 4 demo seed, e2e and closeout. Write the next phase's plan at
  the gate and stop for review.
- **Fixtures first, then the failing test, then the code.**
- **Branch and draft pull request. Never force-push. Never commit to `main`.** Merge if green (D-009): launchkit is not
  deployed, so a pull request may be merged when every condition in D-009 holds, with a merge commit; otherwise leave
  it for Shane. A run does not merge its own pull request. A pull request that touches Prisma migrations is left for
  Shane.
- Small commits, one concern each, naming files explicitly (never `git add -A`, except the one template tree copy).
- **Ask before adding a dependency.** In an unattended run, do not add it: write the small thing yourself and record
  the choice. Specifically not without asking: a date or time-zone library, a graph or scheduling library, a
  state-machine library, a rules engine, a charting library, a CSV parser, a validation library other than `zod`, any
  provider SDK, any AI SDK.
- **Judgment calls** go in `docs/launchkit/DECISIONS.md` as the next `D-` row and in the pull request body. Never edit
  or renumber an existing row; a changed decision is a new row naming the one it replaces.
- **Decisions made in chat:** when Shane decides something outside this repo, the next session records it in
  `docs/launchkit/DECISIONS.md` (who, when, the options) before building on it. A question already answered there is
  not asked again.
- **Cloud sessions** may not be able to download the Prisma engine or Playwright browsers, start Postgres, or run
  `rsync`. Record exactly what could not run; CI decides. Do not work around it beyond what the template documents.
- End every session by updating `NEXT.md`: what was built, what was decided, what is open, the gate output as
  printed, and Shane's hand steps, each starting "You:".

## Cross-repo rules (Shane's, all build-log repos)

- Never call Notion, Stripe or Postman from unattended runs.
- Cloud builds of LLM phases use a fake model and a template fallback, no API key.
- No invented numbers, metrics or testimonials. Briefs carry an "At a glance" block: who it is for, what was decided
  and what was left out, the complete journey, why someone comes back in week three, and design.
- Build-log repos are public by default. Whether launchkit is on the Nightly PR merge loop scan list is unverified.
- **Not a production repo.** Merging `main` deploys nothing: `vercel.json` came with the template and no hosting
  project exists for launchkit (none was created; whether one is linked cannot be checked from the cloud).

## Stack

TypeScript on a tree copy of saas-foundation v1.7.0 (Next.js 16, Prisma 7, PostgreSQL 17, vitest, Playwright). Port
**9500**. Node 22. `billing` removed; `notifications`, `sso` and `apikeys` kept and unwired (D-007). No shared git
history with the template (D-003): upgrades are hand ports, and the template tag is fetched locally for
`foundation:drift` (`git fetch --depth=1 https://github.com/shanelabountyai/saas-foundation.git
refs/tags/v1.7.0:refs/tags/v1.7.0`).

## Commands

From the template (work now): `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`,
`npm run foundation:drift`, `npm run foundation:check-modules`, `npm run test:e2e`. Local setup on a laptop:
`npm ci`, `npm run db:setup`, `npm run seed:demo`, `npm run dev`, then `http://localhost:9500/demo`.

Created in Phase 1:

- `npm run test:launch` — `vitest run tests/launch`: engine tests; need no database
- `npm run launch:lint` — fails on a forbidden import or token under `src/lib/launch/`
- `npm run launch:eval` — runs every golden case, prints one line per case plus totals, exits non-zero on any difference
- `npm run fixtures:check` — verifies the golden fixtures' hashes against the manifest

## Definition of done (any task)

Tests green, or recorded as "could not run here" with the command and error. `launch:eval` matches every golden case.
`launch:lint` and `fixtures:check` clean. `foundation:drift` clean. `DECISIONS.md` updated if a rule changed.
`NEXT.md` updated. Numbers, not adjectives, in commit messages and the pull request.

## Morning pickup (after an overnight cloud run)

1. Read the run's PR and the top section of `NEXT.md`: what was built, decided and left open, and the gate output.
2. **Clean, green, no open questions:** nothing to do; merge-if-green handles it (D-009). No need to pull it down.
3. **Needs judgment, checks failed, or it touches deploy or secrets:** pick it up locally. `git fetch`, check out the
   PR branch in VS Code, start Claude Code. It reads this file and `NEXT.md`, so it continues on the same branch and PR.
4. Make the decisions in that local session, not in chat, and record each one in `docs/launchkit/DECISIONS.md` so
   tonight's run builds on it.

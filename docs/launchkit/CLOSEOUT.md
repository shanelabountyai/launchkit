# launchkit closeout

Written 2026-12-20 at the end of Phase 4 (PHASE-4-PLAN step 4.6), by Claude in an unattended scheduled run. It says
what was built, what was verified and how, and what was not. It is a record for Shane and for anyone reading the
repository, not a product claim: launchkit is a learning and portfolio project, not deployed, used by nobody, with
synthetic data only. Every number below was printed by the command or the CI run named beside it.

## What was built

| Phase | What | Pull request |
|---|---|---|
| 0 | A tree copy of saas-foundation v1.7.0, `billing` removed by the template's recipe, port set by `new-project` | #1 (kickoff) |
| Kickoff | The PRD with its worked examples derived by hand, independently recomputed before they were frozen (D-031); the kit (`CLAUDE.md`, `DECISIONS.md`, the plans) | #1 |
| 1 | Pure engines in `src/lib/launch/`: days and the dependency graph, template validation, gates, readiness, schedule and slip simulator, decision checks, the lifecycle replay, the fake assist. Rules as data in `config/launchkit/`. The golden fixtures with a hashed manifest; `launch:eval`, `launch:lint`, `fixtures:check` | #2 |
| 2 | Five tables (`Launch`, `LaunchEvent`, `LaunchTemplateVersion`, `LaunchConfigVersion`, `LaunchPerson`) in one migration, with CHECKs, an append-only trigger and RLS policies; the launch store (append, create, uploads, reads by replay); the server actions; integration tests | #3 |
| 3 | The design brief and the pages: list, create, board, workstream, schedule with the slip simulator, go/no-go meeting, trail, templates and configuration; the lifecycle, slip and page e2e, with an axe-core check at a phone width in light and dark | #4 |
| 4 | `npm run seed:launch` (the Quobble & Fenn demo, through the store), the hand-derived demo fixture and `npm run launch:demo`, `docs/DEMO.md`, the demo e2e, the README rewritten around the product, this note | #5 (this phase) |

## What was verified, and how

**The rules, against values derived by hand.**

- `npm run launch:eval` prints `launch:eval: 36 cases, 36 match, 0 differ`: every worked example in the PRD (LC-01 to
  AI-04). An independent agent recomputed all of them from the PRD text alone before they were frozen and reported 0
  mismatched (D-031).
- `npm run launch:demo` prints `launch:demo: 4 launches, 58 events (56 applied, 2 refused); 4 match the hand
  derivation, 0 differ`: the four demo launches, derived by hand in `fixtures/demo/DERIVATION.md` before they were
  replayed or seeded. All four matched on the first run (D-072). A planted wrong value made it print `1 differ` and
  exit 1.
- `npm run test:launch` prints `Tests  1001 passed (1001)` at the Phase 4 head: the golden cases, a 900-cell lifecycle
  table, generated acyclic and cyclic graphs, schedule properties against a naive day-by-day walk, determinism under
  shuffles, the words for every code, and the demo comparison.
- `npm run launch:lint` prints `13 files under src/lib/launch, 0 problems` (no clock, network, database, framework,
  `Date` or float in the engines); `npm run fixtures:check` prints `9 files, 0 problems`.

**The store, the database and the pages, in CI** (the cloud sessions could not generate the Prisma client, D-011,
D-052, so these ran only in GitHub Actions on PostgreSQL 17):

- Phase 2: the structure tests (no stored state, readiness, due date, float or critical-path column), the trigger
  refusing UPDATE and DELETE, LC-01 and LC-02 read back through the store byte-for-byte equal to `launch:eval`, another
  org's launch answered as not found, the foundation's action invariants with the 17 new actions.
- Phase 3: on `main` at `2229b13` (CI run 49656823513), `vitest` printed `Tests  1387 passed | 25 skipped (1412)` and
  Playwright `18 passed`. That includes `e2e/launch-flow.spec.ts` (the LC-01 path through the pages: 19 events, 15
  applied, 4 refused), `e2e/launch-slip.spec.ts` (PRD SL-02 in the simulator) and `e2e/launch-pages.spec.ts` (every
  launch page at a phone width in light and dark: no sideways scroll, every status a word, axe-core's default rules
  reporting no violation).
- Phase 4: `tests/integration/launch-seed.test.ts` (the seed is idempotent; each seeded launch read back through the
  store equals the hand derivation; one audit row per accepted event; the refusals) and `e2e/launch-demo.spec.ts`
  (`docs/DEMO.md`'s tour, signing in through `/demo`). Their CI result is in `NEXT.md` and pull request #5.

**The foundation.** `npm run foundation:drift` prints `clean against v1.7.0 (modules removed: billing)`: no
template-owned file was edited in any phase. `npm run foundation:status` printed `current v1.7.0, latest v1.7.0` on
2026-12-20; with no `template` remote it compares local tags only, so `git ls-remote --tags` on saas-foundation was
also read the same day: its newest tag is v1.7.0. CI's `modules-removed` job (the tree builds with `notifications`, `sso` and `apikeys` deleted) succeeded
on every phase.

## What was not verified

- **Row-level security in enforce mode.** CI runs the `enforce` leg only when the repository variable `RLS_ENFORCE=1`
  is set, and it never has been for launchkit. The five launch tables' policies were applied and checked by hand on a
  local PostgreSQL 16.15 in Phase 2 (D-045), not under the app role in CI. The 25 skipped tests in every CI run are
  those enforce-mode tests.
- **Accessibility beyond an automated check.** axe-core 4.13.0's default rules found no violation on the pages it
  scanned. No screen reader, no keyboard walk-through and no manual contrast review was done. The resume and
  meet-condition forms were never scanned. axe-core is injected from a transitive dev package (through
  `eslint-plugin-jsx-a11y`), not a declared dependency (D-061); if that package drops it, the e2e fails loudly.
- **Anything a cloud session could not run.** `prisma generate` (HTTP 403 from `binaries.prisma.sh`), and so the
  typecheck of Prisma-typed code, the template's database tests, the build, the seed against a database and
  Playwright, never ran in a cloud session; they ran in CI. `npm run foundation:check-modules` needs `rsync`, which the
  cloud sessions lack; CI's `modules-removed` job runs it.
- **Load and concurrency.** One test sends two events to one launch at once and expects two seqs. Nothing else tests
  concurrent use, and every page replays the whole log (the viewer's probes replay it once per candidate event), which
  is fine at the demo's size and untested beyond it.
- **Whether the rules fit a real launch team.** They are one reasonable reading, written as data so a team could
  change them. Nobody has used them. Calendar days rather than working days, owner-entered days left, and a critical
  path that assumes unlimited people are all simplifications (PRD section 17).
- **The fake assist.** It is a fixture lookup with a template fallback. Nothing about it says how a real model would
  behave; its output is never presented as model output.

## Open items

- `@axe-core/playwright` as a declared dev dependency (D-061): needs Shane's yes.
- The demo-only pinned day (D-057, D-067): kept for Phase 4 (PHASE-4-PLAN decision 4 (a)); whether the e2e should get
  another way to fix the day is Shane's call.
- The fake-model fixture `fixtures/fake-model/assist.json` and the demo fixture `fixtures/demo/launches.json` are not
  in the golden manifest (D-071).
- `viewerOf` cost: one replay per candidate event per page view; worth a look if a launch's log grows long.

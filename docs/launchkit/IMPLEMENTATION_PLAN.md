# launchkit: implementation plan

Implements `PRD.md`. `DECISIONS.md` outranks both. One phase per session; each stops at its gate, writes the next
phase's plan, and waits for review. No phase starts while the previous phase's exit criteria fail.

Sizes are in sessions and are a guess, not a measurement. The model column is a recommendation for Shane's model-fit
check (D-014), not a decision.

| Phase | Scope | Branch | Guess | Recommended model |
|---|---|---|---|---|
| 0 | Clone setup | `kickoff` | done in the kickoff run | |
| 1 | Pure engines and fixtures | `phase-1` (from `kickoff`) | 1 | Opus: date and graph math where a wrong answer is frozen |
| 2 | Schema and persistence | `phase-2` | 1 to 2 | Opus (Fable if the RLS and trigger work spans several paths) |
| 3 | UI | `phase-3` | 2 | Opus |
| 4 | Demo seed, e2e and closeout | `phase-4` | 1 | Sonnet |

## Phase 0: clone setup

**Scope.** Copy the saas-foundation v1.7.0 tree (no shared history, D-003), without the portfolio records (D-008).
`npm run new-project -- launchkit 9500`. Remove `billing` by the template's recipe (D-006). Keep CI as the template
ships it. Kickoff kit and scope-honesty block in place.

**Exit criteria.**

1. CI on the pull request is green: job `ci (off)` (lint, typecheck, migrate, vitest, Playwright against a production
   build) and job `modules-removed` (`foundation:check-modules`, which includes drift against a scratch base).
2. `npm run foundation:drift` prints clean against v1.7.0 with `billing` removed.
3. `git ls-files | grep -iE "\.env|secret|credential|\.pem$|\.key$"` lists only `.env.example` and template source
   files whose names contain those words.
4. No template-owned path differs from the tag except by the removal recipe.

## Phase 1: pure engines and fixtures

**Scope.** Everything under `src/lib/launch/`: day arithmetic, template validation and the dependency graph (topological
order, cycle detection), readiness, gates, the schedule (forward and backward pass, float, critical path, late list),
the slip simulator, the decision checks, the lifecycle replay, the fake assist. Illustrative configuration under
`config/launchkit/`. Golden fixtures transcribed from the PRD's 36 worked examples before any engine code. No
database, no route, no schema, no UI.

Detail: `PHASE-1-PLAN.md`.

**Exit criteria.**

1. `npm run launch:eval` reproduces every golden case exactly and prints the count.
2. `npm run launch:lint` is clean: no forbidden import or token under `src/lib/launch/`.
3. `npm run fixtures:check` is clean: each golden file's SHA-256 matches the manifest.
4. Property and determinism tests pass: shuffled inputs give byte-identical canonical output; generated acyclic graphs
   schedule; generated cyclic graphs are refused with `CYCLE` and a real cycle.
5. The template's gate is unchanged and green in CI: lint, typecheck, test, build, drift, check-modules.
6. `docs/launchkit/PHASE-2-PLAN.md` is written. Stop.

## Phase 2: schema and persistence

**Scope.** `prisma/schema/launchkit.prisma`: `Launch` (name, kind, pinned template version, plan start; no derived
column), `LaunchEvent` (append-only, trigger), `LaunchTemplateVersion` (versioned template documents with a SHA-256),
and the launch's config documents (readiness rules, decision policy) versioned the same way. Back-relations in
`core.prisma` on lines ending `// app`. RLS policies, export hooks, harness rows. A store that appends events with
"now" from `src/core/clock.ts` turned into a day at the edge, and reads every view by replaying through the Phase 1
engines. Server actions built by `orgAction` for every event. Launch-role checks at the edge (PRD section 13).

**Exit criteria.**

1. Structure tests: no model has a readiness, gate-status, due-date, float or critical-path column; state changes only
   through `replay`; every org-owned table has `orgId`, an RLS policy, an export entry and a harness row.
2. `LaunchEvent` refuses UPDATE and DELETE (integration test expects the trigger's exception).
3. LC-01 and LC-02, cast through the store and read back, give the same output as `launch:eval`.
4. A member of another org reading a launch gets `notFound()`, identical to a missing id.
5. The foundation's invariants pass with the new actions discovered by the harness.
6. CI green, including `prisma migrate deploy` on Postgres 17.
7. `PHASE-3-PLAN.md` written. Stop. The pull request touches migrations, so Shane merges it.

## Phase 3: UI

**Scope.** Under `src/app/o/[org]/launches/`: list; create from a template; the board (workstreams with status,
reasons and done share; gates with criteria); a workstream page (tasks, RACI, notes, the assist draft); the schedule
(critical path, floats, late list) and the slip simulator; the go/no-go meeting (votes, decision form, refusals shown
with their codes); the audit trail; template view and upload of a validated document. A design brief first.

**Exit criteria.**

1. e2e: a lead creates a launch, fills the RACI, opens readiness; owners update tasks; the lead opens the meeting; votes
   are cast; a refused decision shows its codes; the approver decides; launch day is marked; the launch is closed. The
   board shown at each step matches the engines under a fixed test day.
2. e2e: the slip simulator shows SL-02's moved tasks and "launch must move 2 days" on the fixture launch.
3. Every status is shown as a word, not colour alone; the pages fit 390 px wide with no sideways page scroll; an
   automated accessibility check reports no violations on each launch page (described as a check, not an audit).
4. The app works with the assist off; with it on, the draft is labelled as coming from a fake model or a template.
5. `PHASE-4-PLAN.md` written. Stop.

## Phase 4: demo seed, e2e and closeout

**Scope.** A synthetic demo org (Quobble & Fenn, invented people on `example.com`) with launches in several states:
one ready, one at risk, one with a slipping critical task, one in a go/no-go meeting with a refused decision in its
trail. Generated deterministically from a fixed "today". `docs/DEMO.md` click-through. README rewritten around the
product, the scope-honesty block unchanged. A closeout note: what was built, what was verified and how, what was not.

**Exit criteria.**

1. `npm run seed:launch` is idempotent and refuses a cloud database, as the template's seed does.
2. The demo script works end to end on the seeded data in e2e.
3. Every number in the README and the demo script was printed by a command in the repository, named beside it.
4. Full gate green in CI.

## Risks

| Risk | Mitigation |
|---|---|
| A hand-derived expected value is wrong | Arithmetic shown in the PRD; an independent agent recomputed all 36 examples (D-031); a disagreement stops the run |
| The rules are consistent but not what a real launch team wants | Numbered Decisions for Shane; every rule is data or a named decision |
| Hand-rolled civil-date arithmetic is subtly wrong | Known-answer tests, and a property test against a second, naive day-by-day walk |
| Cycle detection hangs or overflows on a bad graph | Iterative Kahn sort, no recursion; generated cyclic graphs in the property test |
| The cloud session cannot generate the Prisma client | Recorded (D-011); CI is the gate; Phase 1 engine tests need no client |
| The template moves on | `foundation:status` at the start of each phase; upgrades are hand ports with no shared history |

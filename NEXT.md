# NEXT

## ▶ 2026-12-30 (cloud, scheduled, unattended): independent pre-merge review of draft PR #5 (`phase-4` → `main`). **Ready for Shane to merge once CI is green on the last head.** No migration. Not deployed.

Reviewed `3d302a5` with a fresh agent (diff, PR body, `CLAUDE.md`, PHASE-4-PLAN): **0 must-fix, 2 should-fix (both fixed), 5 nice.** It re-derived all 4 demo launches with its own script from the PRD: every value equalled `expect`. The workflow change is exactly one line, `npm run launch:demo`.

- **Fixed:** `seed:launch` now refuses any database not on this machine, not only the three cloud hosts the template's guard names (D-078; `tests/launch/seed-local-db.test.ts`, 16 tests, failed first). Tests for the seed's offset and half-seeded refusals (3 tests in `launch-seed.test.ts`). DEMO.md no longer says nothing else can delete an event. A timing failure in the axe e2e (D-080).
- **Open, with options:** D-079 (the seed writes its people before checking the org; a hand-made launch with a demo name; two commands missing from `CLAUDE.md`), D-071 (demo fixture outside the manifest).
- **Gate, this cloud session:** `npm ci` exit 1 (`prisma generate`, `binaries.prisma.sh` 403; no stub, D-052) · `lint` 0 (0 errors, 1 template warning) · `typecheck` 2 (192 errors, as on `main`, all from the missing client) · `npm test` 1 (`43 failed | 15 passed (58)` files, `1094 passed`; the failures need the client) · `build` 1 (missing client) · `test:launch` 0 (`1001 passed`) · `launch:eval` 0 (36 match, 0 differ) · `launch:demo` 0 (4 match, 0 differ) · `launch:lint` 0 · `fixtures:check` 0 (9 files) · `foundation:drift` 0 (clean).
- **CI at `67ced8c`** (run 52886037928): `modules-removed` success; `ci (off)` failed on attempt 1 (the axe timing above) and succeeded on attempt 2, which this run did not start: vitest `1420 passed | 25 skipped`, `launch-seed` 9/9, Playwright `19 passed`. The head after it is in the PR comment.
- **Not verified:** the interface was not rendered in this session (no client here); the RLS enforce leg; a screen reader.
- **You:** merge PR #5 (no migration; nothing deploys from it as far as `CLAUDE.md` records).
- **You:** answer D-079 and D-071, or leave the defaults.

## ▶ 2026-12-20 (cloud, scheduled, unattended): Phase 4 built on `phase-4` (draft PR #5 → `main`). Demo seed, e2e and closeout. **Stopped after step 4.7. No migration, no dependency, no template file. Not deployed.**

A re-run: the 2026-12-17 Phase 4 run ended after about 20 seconds with no branch or PR. Start conditions held (D-069): CI on `main` `2229b13` succeeded (run 49656823513: vitest `1387 passed | 25 skipped`, Playwright `18 passed`); `foundation:status` printed `current v1.7.0, latest v1.7.0` and `git ls-remote --tags` on saas-foundation lists v1.7.0 as its newest tag. Model: `claude-opus-5-5` (Shane chose Opus).

**Built** (PHASE-4-PLAN 4.1 to 4.7, fixtures first):

- **4.2 first:** `fixtures/demo/launches.json` (9 invented people, 4 launches, 58 events, the pinned day 2027-03-08, expected values) and `fixtures/demo/DERIVATION.md` (every value derived by hand), committed before any replay or seed. `npm run launch:demo` (`scripts/launch/demo.ts`) replays them through the engines and compares: **4 of 4 matched on the first run**. `tests/launch/demo-seed.test.ts` (8 tests). CI step added.
- **4.1** `npm run seed:launch` (`scripts/launch/seed.ts`): the Quobble & Fenn org, its people as `isDemo` users, the 4 launches event by event through `createLaunch`/`appendEvent`, each stored code checked, then the assist document and the `edge` pin. Idempotent (adds no row on a second run); refuses a cloud database, a run without `DEMO_MODE=1`, and a half-seeded org. `tests/integration/launch-seed.test.ts` (6 tests).
- **4.3** `docs/DEMO.md`: the tour of the 4 launches as the lead, then the approver, an Accountable and the sponsor; every number printed by `npm run launch:demo`.
- **4.4** `e2e/launch-demo.spec.ts`: the tour end to end on seeded data, signing in through `/demo`; submits nothing.
- **4.5** `README.md` rewritten around the product; scope-honesty block verbatim (string comparison with PRD lines 9–14).
- **4.6** `docs/launchkit/CLOSEOUT.md`.
- **4.7** this entry; D-069 to D-077.

**Exit criteria (IMPLEMENTATION_PLAN Phase 4):**

1. **`seed:launch` is idempotent and refuses a cloud database: met.** `launch-seed.test.ts` passed 6 of 6 in CI (runs 50635948764 and 50636505271): every count equal after a second run; the cloud refusal (`Refusing a cloud database`) and the demo-mode refusal from spawned runs. The e2e also seeds twice.
2. **The demo works end to end in e2e: met.** `e2e/launch-demo.spec.ts` passed in CI runs 50636505271 (`bf75936`) and 50637599511 (`9952b0d`), each `19 passed`.
3. **Every number in README and DEMO.md printed by a named command: met.** `launch:demo`, `launch:eval`, `test:launch`, `launch:lint`, `fixtures:check`, `foundation:drift`, `foundation:status` (with its local-tags caveat), each named beside its number.
4. **Full gate green in CI: met** at `9952b0d` (run 50637599511): `ci (off)` and `modules-removed` both succeeded.

**CI on PR #5:**

| Head | `ci (off)` | `modules-removed` | Notes |
|---|---|---|---|
| `8b03fcf` (run 50635948764) | failure | success | INV-32: `scripts/launch/seed.ts` called `asSystem` (1 of 1426 tests). Fixed in `bf75936` without editing the template (D-074). `launch-seed` 6/6 passed. |
| `bf75936` (run 50636505271) | success | success | launch:demo 4/4 · test:launch 985 · launch-seed 6/6 · vitest `1401 passed \| 25 skipped (1426)` · Playwright `19 passed` (incl. launch-demo) |
| `9952b0d` (run 50637599511, review fixes) | success | success | launch:eval 36/36 · launch:demo 4/4 · test:launch 985 · launch-seed 6/6 · vitest `1401 passed \| 25 skipped (1426)` · Playwright `19 passed` (incl. launch-demo with the Legal-page check). The docs-only commit after it (this entry, D-069 to D-077) runs CI again; its result is in the PR body. |

**Review:** a fresh agent given the diff and PHASE-4-PLAN (D-077): 0 must-fix, 4 should-fixes (3 fixed, 1 recorded: the demo fixture is outside the golden manifest, D-071), 6 nits (fixed or resolved here). It re-derived launches 2 and 3 in full: no value differed.

**Gate output, local (cloud session), `main` `2229b13` → `phase-4` `9952b0d`:**

| Command | base exit | base printed | head exit | head printed |
|---|---|---|---|---|
| `npm ci` | 1 | `binaries.prisma.sh … 403 Forbidden` | — | not re-run (same lockfile; no stub, D-052) |
| `npm run lint` | 0 | `✖ 1 problem (0 errors, 1 warning)` (template) | 0 | same |
| `npm run typecheck` | 2 | 192 `error TS` | 2 | 192 (none in a new file; all from the missing client) |
| `npm test` | 1 | `Test Files 42 failed \| 13 passed (55)`, `Tests 1070 passed` | 1 | `Test Files 43 failed \| 14 passed (57)`, `Tests 1078 passed` (+`launch-seed`, needs the client) |
| `npm run build` | 1 | `Can't resolve '@/generated/prisma/client'` | 1 | same |
| `npm run test:launch` | 0 | `Tests 977 passed (977)` | 0 | `Tests 985 passed (985)` |
| `npm run launch:eval` | 0 | `36 cases, 36 match, 0 differ` | 0 | same |
| `npm run launch:demo` | — | (new) | 0 | `4 launches, 58 events (56 applied, 2 refused); 4 match the hand derivation, 0 differ` |
| `npm run launch:lint` | 0 | `13 files under src/lib/launch, 0 problems` | 0 | same |
| `npm run fixtures:check` | 0 | `9 files, 0 problems` | 0 | same |
| `npm run foundation:drift` | 0 | `clean against v1.7.0 (modules removed: billing)` | 0 | same |

**Not verified:** the RLS enforce leg (never run; `RLS_ENFORCE=1` unset); a screen reader or keyboard walk-through; the seed, integration tests, build and Playwright in a cloud session (CI only); `foundation:check-modules` locally (no `rsync`; CI's `modules-removed` ran it). Full list: `docs/launchkit/CLOSEOUT.md`.

**Decided:** D-069 to D-077. Defaults awaiting Shane: PHASE-4-PLAN's 4 (D-070) and the demo fixture outside the manifest (D-071).

**You:**
- **You:** review PR #5 and D-069 to D-077. It has no migration. This run does not merge its own PR (D-009); merge it, or let the merge loop do it if launchkit is on its list.
- **You:** try the demo on your laptop: `npm run db:setup`, `npm run seed:launch`, `npm run dev`, `/demo` (`docs/DEMO.md`).
- **You:** say whether `fixtures/demo/` should join the golden manifest (D-071).
- **You:** say yes or no to `@axe-core/playwright` (D-061), and whether the demo-only pinned day stays (D-067).
- **You:** consider setting `RLS_ENFORCE=1` once so the enforce leg runs.
- **You:** optionally add a `template` remote (`git remote add template https://github.com/shanelabountyai/saas-foundation.git`) so `foundation:status` sees new releases.

## ▶ 2026-12-15 (cloud, scheduled, unattended): Phase 3 built on `phase-3` (draft PR #4 → `phase-2`). UI. **Stopped at the Phase 3 gate. No migration. Not deployed.**

**Built** (PHASE-3-PLAN steps 3.0 to 3.9, one commit each, then review fixes):

- **3.0 Design brief** `docs/launchkit/DESIGN-BRIEF.md`; `src/app/launch.css` (stackline's tokens, `lk-` prefix, light and dark); org nav "Launches"; the org home redirects to the launch list (a scorekeeper keeps the empty state).
- **Store reads** (`store.ts`): display names; the pinned rules' severities; the viewer's launch roles and the events the lifecycle engine would not refuse from them, found by probe replays (D-058); the assist draft (D-062); slip input refusals in words (D-059); create options; documents. A pinned `as_of` day in the `edge` document, honoured only in demo mode (D-057, D-067).
- **Pages** under `src/app/o/[org]/launches/`: list (3.1), create (3.1), board (3.2), workstream with tasks, RACI and the assist draft (3.3), schedule with the slip simulator (3.4), go/no-go meeting (3.5), audit trail (3.6), templates and configuration (3.7). Words for every code in `words.ts`; one client form, `forms.tsx` (D-060).
- **Tests:** `tests/integration/launch-ui.test.ts` (11): LC-01 and LC-02 through the 15 event and create actions; 17 cross-org refusals, one per action; the Phase 3 reads cross-org; viewer probes; the pinned day in and out of demo mode; slip refusals; assist on, off and labelled. `tests/launch/words.test.ts` (4), `tests/launch/forms-input.test.ts` (3).
- **e2e (3.8):** `launch-flow` (the LC-01 path through the pages: 19 events, 15 applied, 4 refused), `launch-slip` (SL-02), `launch-pages` (every launch page at 390 px, light and dark, axe-core default rules; assist off on 8 pages). `e2e/onboarding.spec.ts` retargeted to the new home (D-065).
- **3.9:** `PHASE-4-PLAN.md`, this section, D-056 to D-068.

**Exit criteria (IMPLEMENTATION_PLAN Phase 3): 5 of 5 met**, on CI (see the PR's "Gate results" for the run at the head):

1. **Full lifecycle e2e:** `e2e/launch-flow.spec.ts` passed in CI. It checks the board's state, overall readiness, a workstream's reason, gate g2 and done share at each step under a pinned day, against values derived by hand from PRD 4.4, 6 and 7.
2. **SL-02 in the slip simulator:** `e2e/launch-slip.spec.ts` passed: 6 moved tasks with PRD 9.3's dates, "Launch must move 2 days.", the critical path and the late list.
3. **Status as words, 390 px, accessibility check:** `e2e/launch-pages.spec.ts` passed in light and dark: no sideways scroll, every status pill has a word, and **axe-core 4.13.0 (default rules) reported 0 violations on 14 page states per colour scheme**. A check, not an audit: no screen reader, keyboard walk-through or manual contrast review was done.
4. **Works with the assist off; labelled when on:** integration test (off until an `assist` document is saved, off with `AI_ENABLED=0`, labelled `fake_model` or `template`) and e2e (8 pages with no draft; the draft's label on the workstream page).
5. **`PHASE-4-PLAN.md` written.**

**Review:** a fresh agent reviewed the diff (D-067): 1 must-fix (the pinned day was a product feature; now demo-only, tested), 6 should-fixes (5 fixed, 1 recorded: axe-core is transitive, D-061), 4 nits recorded. Tenancy clean.

**Gate output, local (cloud session), `phase-2` 285277d → `phase-3`:**

| Command | base exit | base printed | after exit | after printed |
|---|---|---|---|---|
| `npm ci` | 1 | `binaries.prisma.sh … 403 Forbidden` | 1 | same (no stub: D-052) |
| `npm run lint` | 0 | 1 warning (template) | 0 | same |
| `npm run typecheck` | 2 | 186 `error TS` | 1 | 192 (+1 TS2307, +5 TS7006, all from the missing generated client) |
| `npm test` | 1 | 41 files failed, 1063 passed | 1 | 42 files failed (+`launch-ui`, needs the client), 1070 passed |
| `npm run build` | 1 | `@/generated/prisma/client` not found | 1 | same |
| `npm run launch:eval` | 0 | 36 cases, 36 match | 0 | same |
| `npm run launch:lint` | 0 | 13 files, 0 problems | 0 | same |
| `npm run fixtures:check` | 0 | 9 files, 0 problems | 0 | same |
| `npm run test:launch` | 0 | 970 passed | 0 | 977 passed |
| `npm run foundation:drift` | 0 | clean | 0 | clean |
| e2e | — | no Prisma client or app here | — | CI only |

**Decided:** D-056 to D-068. Defaults awaiting Shane: the design brief's 3 (D-056); plan decision 1 (no dependency; axe-core injected, D-061); decision 2 took (b), demo-only (D-057, D-067); decisions 3 and 4 keep their defaults (D-062).

**Open:**
- The RLS enforce CI leg has never run.
- axe-core is a transitive dev package (D-061).
- Not scanned by axe: the resume and meet-condition forms.
- A pin removed after later events leaves appends `OUT_OF_ORDER` until the clock passes the last accepted day (demo mode only now).

**You:**
- **You:** merge PR #3 (Phase 2, migrations) yourself, then review PR #4 (base `phase-2`; GitHub retargets it to `main` when #3 merges) and D-056 to D-068. PR #4 has no migration. Merge order: #3, then #4.
- **You:** say yes or no to `@axe-core/playwright` as a dev dependency (D-061); silence keeps the injected axe-core.
- **You:** say whether the demo-only pinned day (D-057, D-067) is acceptable, or whether the e2e should get another way to fix the day.
- **You:** pick the model for Phase 4 and answer `PHASE-4-PLAN.md`'s 4 decisions; silence keeps the defaults.
- **You:** consider `RLS_ENFORCE=1` once before merging.

## ▶ 2026-12-15 (cloud, scheduled, unattended): Phase 2 built on `phase-2` (draft PR #3 → `main`). Schema and persistence. **Stopped at the Phase 2 gate. Touches migrations: Shane merges. Not deployed.**

**Built** (PHASE-2-PLAN steps 2.1 to 2.8, one commit each):

- **Schema:** `prisma/schema/launchkit.prisma` has five models: `Launch`, `LaunchEvent`, `LaunchTemplateVersion`, `LaunchConfigVersion` and `LaunchPerson`.
  - None of them has a state, readiness, due, float or critical column.
  - There are five back-relations on `// app` lines in `core.prisma`.
- **Migration:** one migration, `20261215051000_launchkit_init`. It holds:
  - the tables;
  - 7 CHECK constraints;
  - the `launch_append_only` trigger on all five tables;
  - the five tables' RLS policies.
- **Tests and harness:** `tests/launch/structure.test.ts` has 9 checks. There are 5 export entries and harness rows in all five tables.
- **Store:** `src/app/o/[org]/launches/store.ts`.
  - **Appending an event** locks the launch row and takes the next seq. It then replays the whole log to get the new event's code and stores the event with that code, refused or not. An accepted event writes its audit row in the same transaction.
  - **Creating a launch** pins three versions: template, rules and policy.
  - **Uploads:** templates and configuration are versioned and SHA-256-hashed.
  - **The day at the edge** comes from a fixed UTC offset per org.
  - **Reads replay the log** for the board, gates, schedule (as-of and plan), slip, meeting, trail and list.
- **Actions:** `actions.ts` has 17 server actions, all built by `orgAction`: 14 lifecycle events, plus create, template upload and config.
- **Integration tests:** `tests/integration/launch-store.test.ts`.
- **Plan:** `PHASE-3-PLAN.md`.

**Exit criteria (IMPLEMENTATION_PLAN Phase 2): 7 of 7 met.** Evidence is from CI run 49469958301 at `5baeead`, then CI run 49471154298 at `e5a8439` (review fixes): `ci (off)` and `modules-removed` both succeeded; the integration test ran 14 of 14; `vitest` gave `Tests 1369 passed | 25 skipped (1394)`; Playwright gave `13 passed`.

1. **Structure tests pass:** 9 of 9 locally and in CI. They were red (3 of 9) before the hooks and the store existed.
2. **The trigger refuses UPDATE and DELETE:** this is an integration test in CI. The SQL was also checked by hand on a local PostgreSQL 16.15.
3. **LC-01 and LC-02 read back through the store equal `launch:eval`.** This is checked twice: against the golden projection and against a direct replay, canonical JSON byte for byte.
4. **Another org's launch gives `notFound()`, the same as a missing id,** with nothing written. This covers the view, slip, append and action paths.
5. **The foundation invariants pass with the 17 new actions:** `inv-01-04-22-actions.test.ts` 14 of 14 in CI.
6. **CI is green, including `prisma migrate deploy` on Postgres 17:** 22 migrations, `launchkit_init` applied.
7. **`PHASE-3-PLAN.md` is written.**

**Gate output, local (cloud session):**

| Command | `main` 5dba047 exit | `main` printed | `phase-2` exit | `phase-2` printed |
|---|---|---|---|---|
| `npm ci` | 1 | `binaries.prisma.sh … 403 Forbidden` | 1 | same |
| `npm run lint` | 0 | `✖ 1 problem (0 errors, 1 warning)` | 0 | same |
| `npm run typecheck` | 2 | 177 `error TS` lines | 2 | 186 `error TS` lines |
| `npm test` | 1 | `Test Files 39 failed \| 11 passed (50)`, `Tests 1056 passed` | 1 | `Test Files 41 failed \| 11 passed (52)`, `Tests 1063 passed` |
| `npm run build` | 1 | `Module not found: … @/generated/prisma/client` | 1 | same |
| `npm run launch:eval` | 0 | `36 cases, 36 match, 0 differ` | 0 | same |
| `npm run launch:lint` | 0 | `13 files under src/lib/launch, 0 problems` | 0 | same |
| `npm run fixtures:check` | 0 | `9 files, 0 problems` | 0 | same |
| `npm run test:launch` | 0 | `Tests 961 passed (961)` | 0 | `Tests 970 passed (970)` |
| `npm run foundation:drift` | 0 | `clean against v1.7.0 (modules removed: billing)` | 0 | same |

Notes on the table:

- The 9 extra typecheck lines are new files typed through the missing generated client. All 9 are TS2307 for `@/generated/prisma/client` or TS7006 from it.
- The 2 extra failing test files are the new integration test and the fixture-dependent files that need the client.

**Gate output, CI** at `5baeead`:

- `ci (off)` and `modules-removed` both succeeded.
- In order, the steps were `npm ci`, lint, typecheck, `launch:lint`, `fixtures:check`, `launch:eval` (36 of 36), `test:launch` (970), `migrate deploy`, `vitest` and Playwright.
- `vitest`: `Tests 1368 passed | 25 skipped (1393)`, `Test Files 52 passed`. The 25 skipped are the RLS-enforce tests.
- Playwright: `13 passed`.

**Decided.** D-041 to D-055. These include:

- the defaults for the plan's 4 decisions;
- the `edge` config kind for the offset;
- the pinned versions;
- one migration;
- the people check at the edge;
- no demo seed in Phase 2: the plan lists none, and Phase 4 has it (D-051);
- no Prisma stub (D-052);
- the review fixes (D-055).

**Review.** A fresh agent reviewed the diff against the PRD, the plan and CLAUDE.md. It found:

- **1 must-fix:** this file. Fixed.
- **4 should-fixes:** 3 fixed with tests, plus the store permission nit. The RLS enforce leg is left open.
- **7 nits.** The open ones are listed in D-055.

**Could not run here.**

- `prisma generate` gets HTTP 403 from `binaries.prisma.sh`. Because of that, these could not run either: the typecheck of Prisma-typed code, the template's database tests, the new integration test and the build.
- **No Postgres 17 was available.** The SQL was applied to a local 16.15 with `psql` instead (D-045).
- **The RLS enforce leg has never run in CI.** It needs the repository variable `RLS_ENFORCE=1`.

**Not verified:**

- RLS enforce mode against the five new tables (INV-29/30 as `app_rw`);
- `FOR UPDATE` under the app role;
- behaviour under real concurrent load beyond the one two-event test.

### You:

- **You:** review PR #3 and D-041 to D-055, then merge it yourself. It touches migrations, so merge-if-green does not apply (D-009). Silence keeps the plan's 4 defaults (D-041).
- **You:** consider setting the repository variable `RLS_ENFORCE=1` and re-running CI once before merging, so the new tables' policies run under `app_rw`.
- **You:** add port **9500** (launchkit) to the port table in your `~/.claude/CLAUDE.md` (D-002).
- **You:** pick the model for Phase 3. `PHASE-3-PLAN.md` recommends Sonnet for the pages, or Opus if the e2e fixture needs judgment. Answer its 4 decisions, or leave the defaults. Decision 1 adds `@axe-core/playwright` and needs your yes.

---

## ▶ 2026-12-08 (cloud, scheduled, unattended): Phase 1 built on `phase-1` (draft PR #2 → `kickoff`). Pure engines and golden fixtures. **Stopped at the Phase 1 gate. Not deployed.**

**Built.** Under `src/lib/launch/` (13 files, imports only siblings and `zod`):

- days and the dependency graph (Kahn order, cycle walk);
- template validation (5 codes), gates, readiness (5 reasons, severities as data);
- the schedule (float, critical path, late list) and the slip simulator;
- decision checks (10 detail codes) and the lifecycle replay (6 result codes);
- the fake assist with its template fallback.

Supporting work:

- `config/launchkit/`: 2 illustrative templates, plus the readiness, policy and assist files.
- `fixtures/golden/`: 36 cases with a hashed manifest, committed before any engine code.
- `scripts/launch/`: lint, eval, fixtures-check.
- `tests/launch/`: 7 files.
- 4 CI steps added to the `ci` job.

**Reviews.** An independent code review found 2 must-fix items (repeated `seq`); both are fixed with regression tests (D-035). Of its 5 should-fixes, 3 were fixed and 2 recorded (D-036 to D-038).

**Gate output, local (cloud session), `phase-1` head:**

| Command | Exit | Printed |
|---|---|---|
| `npm run launch:eval` | 0 | `launch:eval: 36 cases, 36 match, 0 differ` (36 of 36 on the first run, before the review) |
| `npm run launch:lint` | 0 | `launch:lint: 13 files under src/lib/launch, 0 problems` (negative control: 6 of 6 planted violations caught) |
| `npm run fixtures:check` | 0 | `fixtures:check: 9 files, 0 problems` |
| `npm run test:launch` | 0 | `Test Files 7 passed (7)`, `Tests 961 passed (961)`. This includes: 900 lifecycle-table cells; 500 acyclic and 500 cyclic generated graphs (seeds 20261208 and 20261209); 300 schedule properties; 20 shuffles. |
| `npm run foundation:drift` | 0 | `foundation:drift: clean against v1.7.0 (modules removed: billing)` |
| `npm run lint` | 0 | `✖ 1 problem (0 errors, 1 warning)` (the template's warning) |
| `npm run typecheck` | 1 | 177 `error TS` lines, all in template files that import `@/generated/prisma/*`; none in `src/lib/launch`, `scripts/launch` or `tests/launch` |
| `npm test` | 1 | `Test Files 39 failed \| 11 passed (50)`, `Tests 1056 passed (1056)`; the 39 need the generated client |
| `npm run build` | 1 | `Module not found: Can't resolve '@/generated/prisma/client'` |
| `npm run foundation:check-modules` | 1 | `Error: spawnSync rsync ENOENT` |

**Gate output, CI:** in the PR #2 body (the run polls it before it ends).

**Decided.** D-033 to D-040: Phase 1 was built in this run, and three rules came from the review. See `DECISIONS.md`.

**Could not run here.** `prisma generate` (HTTP 403). Because of that: typecheck of the template, 39 template test
files and the build. Also `check-modules` (no `rsync`). CI runs them.

**Open.** Nothing blocks review. Phase 2 (`docs/launchkit/PHASE-2-PLAN.md`) touches migrations, so Shane merges it.
It starts only after review.

### You:

- **You:** review `docs/launchkit/PRD.md` (At a glance; section 18, 14 decisions) and `PHASE-1-PLAN.md` (4 decisions),
  then PR #2. Silence keeps every default (D-017 to D-030, D-032).
- **You:** read D-034 to D-038. These are the rules the code added beyond the PRD; change any you disagree with.
- **You:** add port **9500** (launchkit) to the port table in your `~/.claude/CLAUDE.md` (D-002).
- **You:** pick the model for Phase 2 (plan recommends Opus) and merge #1 then #2, or let the merge loop do it if launchkit is on its list.

---

## ▶ 2026-12-08 (cloud, scheduled, unattended): kickoff on `kickoff` (draft PR #1 → `main`). PRD, kit, Phase 0 clone, Phase 1 plan. **Not deployed.**

Shane's go: chat 2026-12-07, about 7:35 PM CT. Start gate passed: launchkit was public with only a GitHub README on
`main` (`40cd691`); all four repositories answered; tag `v1.7.0` exists (`4938406`).

**Built.**

- Phase 0: the v1.7.0 tree without the portfolio records (D-004, D-008); `new-project launchkit 9500`; `billing` removed
  by the recipe (D-006).
- `docs/launchkit/PRD.md` with **36 worked examples** derived by hand. An independent agent recomputed all 36 from the
  PRD alone: 68 assertion groups, about 330 values, **0 mismatched**. Its 1 must-fix and 9 should-fixes were applied
  (D-031).
- Kit: `CLAUDE.md`, `DECISIONS.md` (D-001 to D-032), `IMPLEMENTATION_PLAN.md`, `PHASE-1-PLAN.md`, a README with the
  scope-honesty block.

**Gate output, local (cloud session), Phase 0 tree:**

| Command | Exit | Printed (last lines) |
|---|---|---|
| `npm ci` | 1 | `Failed to fetch sha256 checksum at https://binaries.prisma.sh/.../schema-engine.sha256 - 403 Forbidden`; `node_modules/` installed (400 entries) |
| `npm run lint` | 0 | `✖ 1 problem (0 errors, 1 warning)` (the template's `org-hooks.ts` warning) |
| `npm run typecheck` | 2 | `TS7006` and `TS2339` in `tests/invariants/*`: implicit `any` where the generated Prisma client is missing |
| `npm test` | 1 | `Test Files 39 failed \| 4 passed (43)`, `Tests 95 passed (95)`; failures: `Cannot find package '@/generated/prisma/client'` |
| `npm run build` | 1 | `Module not found: Can't resolve '@/generated/prisma/client'` |
| `npm run foundation:drift` | 0 | `foundation:drift: clean against v1.7.0 (modules removed: billing)` |
| `npm run foundation:check-modules` | 1 | `Error: spawnSync rsync ENOENT` (no `rsync` in the session) |

**Gate output, CI** on PR #1 at `93fe630` (Phase 0 (b)): `ci (off)` **success**, `modules-removed` **success**. The
result on the final `kickoff` head is in the PR body.

**Decided.** D-001 to D-032. Product defaults D-017 to D-030 are the PRD's 14 Decisions for Shane; D-032 is the Phase 1
plan's 4.

**Could not run here.** `prisma generate` (HTTP 403), so: typecheck, the template's database tests, the build.
`foundation:check-modules` (no `rsync`). No Postgres listening (`pg_isready`: no response). CI ran all of them.

**Open.** Nothing blocks Phase 1, which this run builds next on `phase-1` (PR into `kickoff`).

### You:

- **You:** review `docs/launchkit/PRD.md` (start at "At a glance" and section 18) and `docs/launchkit/PHASE-1-PLAN.md`.
- **You:** accept or change the defaults: PRD Decisions 1 to 14 (D-017 to D-030) and Phase 1 plan decisions 1 to 4
  (D-032). Silence keeps them. A changed default that a worked example uses means that example is re-derived first.
- **You:** add port **9500** (launchkit) to the port table in your `~/.claude/CLAUDE.md`. This run could not read it
  (D-002).
- **You:** if you want launchkit on the Nightly PR merge loop, add it to the scan list (unverified whether it is).

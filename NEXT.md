# NEXT

## ▶ 2026-12-15 (cloud, scheduled, unattended): independent pre-merge review of PR #3 (`phase-2`). **0 must-fix; 1 should-fix fixed with a second migration, on `phase-2` after the PR was merged. Not in `main` yet. Not deployed.**

- **Fixed (D-069):** `LaunchEvent` and `LaunchPerson` now reference their launch by `(launchId, orgId)`. Migration `20261215220000_launchkit_launch_org_fk`; the first migration is not edited. The failing test came first, in `tests/integration/launch-store.test.ts`. Red and green were shown on a local PostgreSQL 16.15; the test itself runs in CI only.
- **Decided:** D-069 to D-072.
- **Left open:** a `migrate diff` CI step (D-070, blocked by the kept billing tables); the lead's org-role floor after `create` (D-071); the offset-change `OUT_OF_ORDER` rows (D-055).
- **Gate output:** see the PR review comment. Local results are the same as before for every command, except that `npm ci`, `typecheck`, `npm test` and `build` still fail here on the Prisma engine download (HTTP 403).
- **Timing:** PR #3 and PR #4 were merged into `main` at 21:53 UTC, before these commits were pushed. So D-069 and these rows are on `phase-2` only, and no CI has run on them: CI runs on pull requests, and #3 is closed.
- **You:** open a pull request from `phase-2` to `main` to bring in the 4 review commits. It touches a migration, so you merge it. Expect a text conflict in `NEXT.md` and `DECISIONS.md`: keep both sides, with these rows after D-068.
- **You:** answer D-070 and D-071.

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

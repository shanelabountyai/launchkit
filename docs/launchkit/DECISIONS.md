# launchkit: decisions

This file outranks the PRD and the plans where they differ. Rows are never edited or renumbered; a change is a new
row that names the row it replaces.

Rows D-001 onward were made by Claude on 2026-12-08 in a scheduled run with nobody watching, on Shane's go in chat on
2026-12-07 (about 7:35 PM CT). The run prompt said not to ask questions: each row is the most reasonable reading, and
a row marked **default awaiting Shane** stays in force until he says otherwise. "Run prompt" means the stored prompt of
that scheduled task.

## Set-up and run decisions

| ID | Decision | Why | Option not taken |
|---|---|---|---|
| D-001 | **Stack: a clone of saas-foundation v1.7.0** (Next.js 16, Prisma 7, PostgreSQL 17, vitest, Playwright, Node 22). | Run prompt. | |
| D-002 | **Port 9500, recorded but not verified against Shane's port table.** The cloud session has no `~/.claude/CLAUDE.md` (`ls` printed "No such file or directory"), so `new-project`'s port-table check had nothing to read. The run prompt lists the ports taken and names 9500. | Run prompt. | Stopping to confirm: the run prompt said not to ask. |
| D-003 | **The v1.7.0 tree is copied; launchkit shares no git history with the template.** Later template releases are hand ports. | Run prompt; `main` already had its own root commit (`40cd691`, a GitHub-created README). | Rebuilding `main` on the template's history (needs a force-push). |
| D-004 | **The tree came from the template repository itself.** The start gate confirmed the tag through the API (`refs/tags/v1.7.0` → `4938406`). The tree was taken with `git archive v1.7.0` from a read-only clone. All 261 files committed in Phase 0 (a) are byte-identical to the tag, checked with `cmp` for each file. The template's README, `FOUNDATION_SPEC.md`, `CLONES.md`, `IMPLEMENTATION_PLAN.md` and `scripts/new-project.ts` were read from the same tag before any copy. Nothing was pushed to the template. | The run prompt asked for the template to be cloned read-only. | Copying from a sibling clone (intake-sla D-004 had to). |
| D-005 | **Phase 0 uses the tag v1.7.0, not saas-foundation `main`.** | `FOUNDATION_VERSION` names the release a clone started from, and `foundation:drift` compares against it. | Copying `main`. |
| D-006 | **`billing` is removed by the template's own recipe** (`removeModule('.', 'billing')` from `scripts/foundation-modules.ts`). It changed 13 files: 8 deleted (including `tests/invariants/inv-12-webhooks.test.ts` and `e2e/billing.spec.ts`, which test the removed module) and 5 with marked lines removed (including one in the template-owned `src/core/db/cross-org.ts`). `foundation:drift` accepts exactly this. No other test was touched. The `STRIPE_*` names stay in `.env.example` because INV-14 ties that file to the template-owned `env.ts`. | launchkit sells nothing. Run prompt names billing as the expected removal. | Keeping it. |
| D-007 | **`notifications`, `sso` and `apikeys` stay, unwired. Default awaiting Shane (PRD Decision 11).** | Each removal is a further difference from the template for no present gain. CI's `modules-removed` job already proves the tree builds without them. intake-sla D-007 and uptake D-005 made the same call. | Removing `notifications`, which would make "nothing is sent" structural. |
| D-008 | **`CLONES.md`, `audit/` and `docs/audits/` were left out of the tree copy, so no `CLONES.md` row is written.** Shane removed these portfolio-wide records from saas-foundation (`87b5ba8`) and intake-sla (`f7584e7`) on 2026-12-08 ("Remove portfolio-wide records that are not part of this project"). Leaving them out keeps them out of a public repository's history. The template's own `CLONES.md` no longer exists on its `main`, and this run may not write to the template. The `tar --exclude=audit` first also dropped `src/app/o/[org]/settings/audit/`. That was caught by the file-for-file comparison and restored before the commit. | Shane's own removal the same day; the run prompt said "CLONES.md row if expected". | Copying them and deleting them in a later commit (leaves them in history). |
| D-009 | **Merge if green.** launchkit is not deployed and merging `main` deploys nothing. A pull request may be merged when all of these hold: no unfixed must-fix item from an independent review; every check run on the head commit succeeded; GitHub reports it mergeable; the head is the commit that was pushed; the merge is a merge commit, never a squash or a rebase. Otherwise it waits for Shane. A pull request that touches Prisma migrations waits for Shane. **The run that wrote a pull request does not merge it**, and this kickoff run merges nothing (run prompt: "Never merge"). | Same rule as intake-sla D-009 and uptake D-009. | "Never merge", as the deployed repos have. |
| D-010 | **Two stacked draft pull requests:** `kickoff` → `main` (#1), opened right after the Phase 0 commits so CI could run while the PRD was written, and `phase-1` → `kickoff`. Commit order on `kickoff` is therefore Phase 0, then the PRD, then the kit, then the Phase 1 plan. | Run prompt; an early CI run shows a failure in time to fix it. | Pushing once at the end. |
| D-011 | **`npm ci` exits 1 in the cloud session: its `postinstall` (`prisma generate`) is refused by the network policy** (`binaries.prisma.sh`, HTTP 403). `node_modules/` is installed. No workaround was tried: no checksum-ignore variable, no stub engine, no mirror, no `.env` file. Typecheck, most template tests and the build then fail only for the missing generated client. `foundation:check-modules` fails earlier because the session has no `rsync` (`spawnSync rsync ENOENT`), and no Postgres is listening. CI is the gate. The printed results are in `NEXT.md`. | Run prompt: record, do not work around. | Stand-ins. |
| D-012 | **Local `foundation:drift` ran against the real tag**, fetched with `git fetch --depth=1 https://github.com/shanelabountyai/saas-foundation.git refs/tags/v1.7.0:refs/tags/v1.7.0`. The local repository is marked shallow at two root-level commits (`40cd691`, which has no parent anyway, and the tag's). No tag was pushed; pushes name the branch only. | `foundation:drift` diffs against the ref named by `FOUNDATION_VERSION`. | intake-sla D-012's local stand-in tag. |
| D-013 | **Kit layout.** `CLAUDE.md`, `NEXT.md` and `README.md` at the root; everything else under `docs/launchkit/`. Code homes: `src/lib/launch/` (pure engines), `config/launchkit/` (illustrative templates and rules), `fixtures/golden/`, `tests/launch/`, `scripts/launch/`; from Phase 2 `prisma/schema/launchkit.prisma` and `src/app/o/[org]/launches/`. The template's root `NEXT.md` is replaced; its `IMPLEMENTATION_PLAN.md`, `FOUNDATION_SPEC.md`, `BACKLOG.md` and `CHANGELOG.md` stay as the template's documents. | The shape of intake-sla and uptake, read for shape as asked. | |
| D-014 | **The model-fit check was not asked.** Shane's standing preference is to recommend a model and wait for his pick before a multi-step build. This run prompt says nobody is watching and not to ask. The session ran on its configured model (`claude-opus-5-5`). For later phases the plan recommends one in each phase's table. | Run prompt outranks a question nobody can answer. | Stopping to ask. |
| D-015 | **Invented names:** company Quobble & Fenn, product Tindle 2, people with `p.<name>` ids and `example.com` addresses. They were chosen to be unlikely brand names. No search was run to rule out a collision. | Honesty rule 3. | |
| D-016 | **The lifecycle state is called `launched`.** It names the invented in-app launch reaching launch day. It never describes launchkit itself; the honesty rule's ban is on describing this app. | The domain's own word; anything else is harder to read. | `released`. |

## Product defaults from the PRD's "Decisions for Shane"

Each is a **default awaiting Shane**. The number in brackets is the PRD's decision number (PRD section 18).

| ID | Default in force | Options offered |
|---|---|---|
| D-017 | **[1]** Foundation org role as the floor plus a clone-owned launch role per launch (lead, sponsor, approver, RACI). | (b) foundation roles only; (c) new roles upstream. |
| D-018 | **[2]** Calendar days everywhere. | (b) working days with a calendar as data. |
| D-019 | **[3]** Done on day x means ready on x + 1; on time means done on or before the due date. | (b) ready the same day. |
| D-020 | **[4]** A not-done task takes `remaining_days` if set, else its full duration. | (b) always the full duration; (c) percent complete. |
| D-021 | **[5]** Moving L moves every offset-derived due date and gate, done tasks included. | (b) done tasks keep their due date; (c) per-task overrides. |
| D-022 | **[6]** Readiness severities as PRD section 6.3. | Any others. |
| D-023 | **[7]** Go while `not_ready` is allowed with an override reason, recorded with the readiness at the time. | (b) refused outright. |
| D-024 | **[8]** A standing `no_go` vote blocks `go` and `conditional_go`. | (b) advisory. |
| D-025 | **[9]** Only the workstream's Accountable votes. | (b) any A or R. |
| D-026 | **[10]** The assist drafts status summaries only. | (b) also vote reasons. |
| D-027 | **[11]** Keep `notifications`, `sso`, `apikeys` unwired (same as D-007). | (b) remove now. |
| D-028 | **[12]** Critical path = every not-done task with the least float. | (b) one longest chain. |
| D-029 | **[13]** `OUT_OF_ORDER` compares with the latest earlier `OK` event. | (b) any earlier event (intake-sla's rule). |
| D-030 | **[14]** The illustrative values stand as written. Changing one that a worked example uses means re-deriving that example by hand first. | Any values Shane prefers. |

## Review and plan

| ID | Decision | Why | Option not taken |
|---|---|---|---|
| D-031 | **An independent review of the PRD ran before the fixtures were frozen, and its findings were applied.** One fresh agent was given only `PRD.md`. It wrote its own stdlib Python implementation from the text and recomputed every worked example: all **36** examples, 68 assertion groups (about 330 values), **68 matched, 0 mismatched**. It reported 1 must-fix, 9 should-fix and 4 nits. **Fixed in the PRD:** the must-fix (item order inside readiness reasons: now code point, which is what RD-01 printed; a topological reading would have reversed comms' two pairs). Should-fix 1: `due_offset_days` ≥ 1, so an on-time task cannot make the schedule late. 2: `plan_start` is a snapshot field. 3: a `done_on` after `today`, or a slip naming a done task, is invalid input. 4: a missing reason on `vote`, `hold` or `cancel` is `INVALID_PAYLOAD`. 5: `decide` hold resumes to `readiness`. 6: digit runs are maximal. 7: duplicate keys are per kind. 8: reference checks rank above `INVALID_TRANSITION`, stated. 9: covered by the item-order rule. Nits fixed: LC-01 seq 6, 15 and 22 now print their items; a forbidden word is a maximal run of ASCII letters; `CONDITION_INVALID` also refuses a due date before `on`. Not done: the org-role floor for `create` is checked at the Phase 2 edge, not in the Phase 1 engine. These fixes were written after the review and have been checked by hand only; none changes a stated expected value. | The examples become golden fixtures; a wrong one is a permanent bug. | Freezing them on the author's check alone. |

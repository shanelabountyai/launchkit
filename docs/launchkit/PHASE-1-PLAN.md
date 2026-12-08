# launchkit Phase 1 plan: pure engines and golden fixtures

Written at the Phase 0 gate. The run prompt asked for Phase 1 to be built in the same unattended run, on branch
`phase-1` cut from `kickoff`, with its own draft pull request into `kickoff` (D-010). Nothing in this phase touches
Prisma, a route, the database or the UI. No dependency is added: the engines use `zod`, which the template already
has, and nothing else.

## Start conditions

1. `kickoff` holds the PRD, the kit and this plan, and Phase 0's CI is green on it.
2. `docs/launchkit/DECISIONS.md` has been read for rows added since this plan; a decision there beats this plan.
3. If a default behind a worked example was changed (PRD section 18), the affected examples were re-derived by hand in
   the PRD **before** any fixture is written.

## Order of work

Fixtures first, then the failing test, then the code. One commit per step, naming its files.

| Step | What | Files |
|---|---|---|
| 1.1 | Illustrative configuration, exactly as the PRD states it | `config/launchkit/templates/product-launch.v1.json`, `config/launchkit/templates/mini-launch.v1.json`, `readiness-rules.json`, `decision-policy.json`, `assist.json`, `assist-fixtures.json` |
| 1.2 | **Golden fixtures, committed before any engine code.** One JSON file per family; each case carries its PRD id, inputs and the values the PRD states; a manifest with each file's SHA-256 | `fixtures/golden/{templates,readiness,gates,schedule,slip,decisions,lifecycle,assist}.json`, `fixtures/golden/MANIFEST.json`, `fixtures/README.md` |
| 1.3 | Scripts: `test:launch`, `launch:lint`, `launch:eval`, `fixtures:check` | `package.json`, `scripts/launch/{lint,eval,fixtures-check}.ts` |
| 1.4 | Integer helpers (`idiv`, code-point compare) and canonical JSON | `src/lib/launch/num.ts`, `canonical.ts` |
| 1.5 | Days: parse, format, add, difference, in civil-date integers | `src/lib/launch/day.ts` |
| 1.6 | Templates and the graph: schema, validation codes, topological order, cycle walk (TM-01 to TM-05) | `src/lib/launch/template.ts`, `graph.ts` |
| 1.7 | Snapshot schema; gates (GT-01 to GT-04); readiness (RD-01 to RD-04) | `src/lib/launch/snapshot.ts`, `gates.ts`, `readiness.ts` |
| 1.8 | Schedule and slip simulator (CP-01 to CP-03, SL-01 to SL-04) | `src/lib/launch/schedule.ts` |
| 1.9 | Decision checks (GN-01 to GN-10) | `src/lib/launch/decision.ts` |
| 1.10 | Lifecycle replay with the six result codes (LC-01, LC-02) | `src/lib/launch/lifecycle.ts` |
| 1.11 | Assist: `ModelPort`, `FakeModel`, checks, template fallback (AI-01 to AI-04) | `src/lib/launch/assist.ts` |
| 1.12 | `launch:eval` over all 36 cases; golden vitest | `scripts/launch/eval.ts`, `tests/launch/golden.test.ts` |
| 1.13 | Known-answer, property and determinism tests | `tests/launch/{day,graph,schedule-props,determinism,lifecycle-table}.test.ts` |
| 1.14 | CI: add the Phase 1 commands to the existing `ci` job as extra steps (no step removed or reordered) | `.github/workflows/ci.yml` |
| 1.15 | `PHASE-2-PLAN.md`, `NEXT.md`, `DECISIONS.md`; stop | docs |

## How the fixtures are made

- Each golden case is transcribed from the PRD by hand: inputs as the PRD states them, expected values as the PRD
  prints them. Where one example states several values, each is asserted. A field the PRD is silent on is not asserted.
- The transcription is committed in step 1.2, before `src/lib/launch/` exists, so no expected value is shaped by what
  the code produces. The manifest's hashes make a later edit visible; `fixtures:check` fails on one.
- If an engine and a golden case disagree: stop. Write both derivations in `NEXT.md`. The PRD's hand derivation is
  presumed right until Shane says otherwise. If it is the PRD that is wrong, the fix is a PRD edit plus a
  `DECISIONS.md` row plus regenerated hashes, in one commit that says so.

## `launch:lint`

Walks the TypeScript syntax tree of every file under `src/lib/launch/` (the same approach as intake-sla's `desk:lint`).
It fails on any of these:

- an import that is not `zod` and not a relative `./file` inside the directory, or any dynamic import;
- the identifiers `Date`, `parseFloat`, `toFixed`, `fetch` or `require`;
- `Math.random`, `process.env` or `Number.EPSILON`;
- a `/` or `/=` outside `num.ts`'s `idiv`;
- a numeric literal with a fraction or exponent;
- the text `prisma`, `@/core`, `@/modules`, `@/app`, `anthropic` or `openai`.

## Tests

- **Golden:** one vitest reads every fixture file and asserts every stated field; `launch:eval` prints one line per case.
- **Days:** 1970-01-01 → 0; 2027-01-01 → 20819; 2028-02-29 valid, 2027-02-29 refused; 2027-12-31 + 1 = 2028-01-01;
  round trip for every day from 1999-12-25 to 2101-01-05 checked against a naive day-by-day walk.
- **Graph properties** (fixed seed, count printed): generated acyclic graphs give a topological order in which every
  dependency comes first, the same order under any input permutation. Generated graphs with a planted cycle are refused
  with `CYCLE`, and the reported walk is a real cycle (each key depends on the next).
- **Schedule properties:** in plan mode every task starts no earlier than each dependency's ready-on; float ≥ least
  float; the critical path is non-empty when tasks exist; lengthening a task never moves any ready-on earlier.
- **Lifecycle table:** every event type in every state with every role gives the code the PRD's table implies, generated
  from the table so a missing transition cannot hide.
- **Determinism:** canonical output is byte-identical across two runs and across shuffled task, workstream, event and
  key order.

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 1: `launch:eval` reproduces all 36 golden cases and prints the count;
`launch:lint` and `fixtures:check` clean; the property and determinism tests pass; the template's gate is green in CI;
`PHASE-2-PLAN.md` written. Then stop.

## What may not run in a cloud session

`npm ci` exits 1 there because `prisma generate` cannot download the engine (D-011). The Phase 1 engine tests import
nothing from Prisma, so `npx vitest run tests/launch`, `launch:eval`, `launch:lint` and `fixtures:check` are expected
to run locally. Typecheck of the whole tree, the template's tests and the build need the generated client: record the
error and let CI decide.

## Risks

- **A transcription slip between the PRD and a fixture.** Each case carries its PRD id; the fixtures are read against
  the PRD once more before step 1.4; the manifest freezes them.
- **Negative float and negative day differences.** `idiv` is defined only for a non-negative dividend and a positive
  divisor and throws otherwise. Floats and slack are plain integer subtraction and may be negative.
- **Replay reading readiness at `decide`.** The lifecycle calls the same readiness function the board uses, on the
  state replayed so far, so the two cannot disagree.

## Decisions for Shane (Phase 1)

Defaults are in force; accepting them needs no reply.

1. **Second implementation.** (a) No committed oracle. The independent reviewer's Python reading (D-031) and the naive
   day-walk in the property tests are the second readings. (b) A committed Python stdlib oracle in `tools/`, as
   intake-sla has. **Default (a)**: the risky arithmetic here is small integer sums that the reviewer already
   recomputed. (b) is cheap to add in a later session.
2. **Fixture form.** (a) JSON files under `fixtures/golden/` with a hashed manifest. (b) A fenced block in Markdown.
   **Default (a).**
3. **Generated graph counts.** (a) A fixed 500 acyclic and 500 cyclic graphs from one seed, chosen so the vitest stays
   quick; the number is a choice, not a coverage claim. (b) Another number. **Default (a).**
4. **CI.** (a) Add steps to the existing `ci` job. (b) A separate job. **Default (a)**: it keeps the check-run names the
   merge rule already knows.

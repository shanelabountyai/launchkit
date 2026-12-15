# launchkit Phase 3 plan: UI

Not started. Written at the Phase 2 gate on 2026-12-15. Phase 3 starts in its own session, after Shane has merged the
Phase 2 pull request (it touches migrations, so he merges it, D-009) or said to build on `phase-2`. Branch `phase-3`
from `main` once Phase 2 is merged. One draft pull request.

Recommended model (D-014): Sonnet for the pages, which wire finished engines, store and actions into forms (stackline
D-057 made the same call). Opus if the e2e fixture or the accessibility scan needs judgment.

## Start conditions

1. The Phase 2 gate holds on the base branch: CI green including `prisma migrate deploy` and the integration tests;
   `launch:eval` 36 of 36; `launch:lint` and `fixtures:check` clean.
2. `DECISIONS.md` has been read for rows added since this plan (D-041 to D-054 are Phase 2's).
3. `npm run foundation:status` has been run; a newer template release is its own hand-port pull request first.

## Order of work

| Step | What | Files |
|---|---|---|
| 3.0 | Design brief: tokens shared with the sibling briefs, status as a word plus colour, the board's density at 390 px | `docs/launchkit/DESIGN-BRIEF.md` |
| 3.1 | Launch list (`launchList`) and create form (`createLaunch`): template key, name, kind, launch date, sponsor and approver picked from org members | `src/app/o/[org]/launches/page.tsx`, `new/page.tsx` |
| 3.2 | The board (`launchView`): overall status, each workstream's status, reasons and done share; gates with criteria; the lifecycle buttons the viewer's launch role allows (the engine still decides) | `[launch]/page.tsx` |
| 3.3 | Workstream page: tasks with status, remaining days and notes (`updateTask`); RACI (`setRaci`); the assist draft labelled "Draft from a fake model (fixture)" or "Template summary" | `[launch]/w/[ws]/page.tsx` |
| 3.4 | Schedule: critical path, floats, the late list; the slip simulator (`launchSlip`), which writes nothing | `[launch]/schedule/page.tsx` |
| 3.5 | Go/no-go meeting: votes, decision form with conditions, refusals shown with their codes and items | `[launch]/meeting/page.tsx` |
| 3.6 | Audit trail: every event row with seq, day, instant, actor, type, code and details | `[launch]/trail/page.tsx` |
| 3.7 | Templates and configuration: view the current versions; upload a whole JSON document (`uploadTemplate`, `saveLaunchConfig`) | `src/app/o/[org]/launches/settings/page.tsx` |
| 3.8 | e2e for the exit criteria; an automated accessibility check on every launch page at 390 px | `e2e/launch-*.spec.ts` |
| 3.9 | `PHASE-4-PLAN.md`, `NEXT.md`, `DECISIONS.md`; stop | docs |

Every page awaits `requireOrg` first (FR-06). Pages call the store; forms call the Phase 2 actions unchanged, so the
INV-01 to 04 harness keeps covering them.

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 3: the full lifecycle e2e; SL-02 in the slip simulator; status as words, 390 px, an
automated accessibility check with no violations (described as a check, not an audit); the app works with the assist
off; `PHASE-4-PLAN.md` written.

## Decisions for Shane (Phase 3)

1. **Accessibility check.** (a) Add `@axe-core/playwright` as a dev dependency (stackline D-056). (b) A hand-written check
   of a few rules. **Default (a)**; it needs his yes, because CLAUDE.md asks before a new dependency.
2. **Fixed test day for the e2e.** (a) The e2e passes the instant to the store through a test-only clock offset
   (`advanceClock`), as the template's tests do. (b) A pinned "as of" day in the org's `edge` document (stackline D-059).
   **Default (a)**: nothing pinned leaks into the product.
3. **Plan start on the create form.** (a) Keep D-044 (the creation day). (b) An optional field. **Default (a).**
4. **Assist switch.** (a) The assist draft shows only when the org's `assist` document exists and `AI_ENABLED` is not
   `0`; it is always the fake model or the template. (b) Always shown. **Default (a).**

## What may not run in a cloud session

`prisma generate` (HTTP 403, D-011), so the build, the integration tests and Playwright run in CI only. Record the
commands and errors in `NEXT.md`.

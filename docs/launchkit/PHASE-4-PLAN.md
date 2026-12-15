# launchkit Phase 4 plan: demo seed, e2e and closeout

Not started. Written at the Phase 3 gate on 2026-12-15. Phase 4 starts in its own session, after Shane has merged
Phase 2 (PR #3, touches migrations, so he merges it) and Phase 3 (PR #4, base `phase-2`), or said to build on
`phase-3`. Branch `phase-4` from `main` once both are merged, else from `phase-3`. One draft pull request.

Recommended model (D-014): Sonnet for the seed, the demo script and the README; Opus if the demo e2e or the closeout
note needs judgment about what was and was not verified.

## Start conditions

1. The Phase 3 gate holds on the base branch: CI green (`ci (off)` and `modules-removed`), Playwright including
   `launch-flow`, `launch-slip` and `launch-pages`; `launch:eval` 36 of 36; `launch:lint`, `fixtures:check` and
   `foundation:drift` clean.
2. `DECISIONS.md` has been read for rows added since this plan (D-056 to D-068 are Phase 3's). Shane's answers to the
   open questions below, if any, are recorded as rows first.
3. `npm run foundation:status` has been run; a newer template release is its own hand-port pull request first.

## Order of work

| Step | What | Files |
|---|---|---|
| 4.1 | `npm run seed:launch`: an idempotent seed that refuses a non-local database the way `scripts/seed-demo.ts` does. It writes the demo org's people, the built-in documents as version 1, and four launches by appending events through the store (never by writing derived values) | `scripts/launch/seed.ts`, `package.json` |
| 4.2 | The four launches, each derived by hand before it is seeded (dates, codes, readiness): one **ready**; one **at risk** (an overdue non-critical task); one with a **slipping critical task** (the schedule shows "launch must move"); one **in a go/no-go meeting with a refused decision** in its trail. The values go in a hand-derived fixture with a test, as Phase 1 did | `fixtures/demo/launches.json`, `tests/launch/demo-seed.test.ts` |
| 4.3 | `docs/DEMO.md`: a click-through of the four launches, every number in it printed by a named command | `docs/DEMO.md` |
| 4.4 | e2e: the demo script end to end on the seeded data (sign in through `/demo`) | `e2e/launch-demo.spec.ts` |
| 4.5 | README rewritten around the product, the scope-honesty block kept verbatim; every number in it printed by a named command | `README.md` |
| 4.6 | Closeout note: what was built, what was verified and how, what was not (the RLS enforce leg, screen-reader and keyboard walk-throughs, the transitive axe-core) | `docs/launchkit/CLOSEOUT.md` |
| 4.7 | `NEXT.md`, `DECISIONS.md`; stop | docs |

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 4:

1. `npm run seed:launch` is idempotent and refuses a cloud database, as the template's seed does.
2. The demo script works end to end on the seeded data in e2e.
3. Every number in the README and the demo script was printed by a command in the repository, named beside it.
4. Full gate green in CI.

## Decisions for Shane (Phase 4)

Defaults are in force; accepting them needs no reply.

1. **Where the demo lives.** (a) A new demo org, Quobble & Fenn, whose launch people are `isDemo` users on
   `example.com`, so `/demo` can sign in as the lead, an owner and the approver. (b) The template's first demo org with
   its three demo users, as stackline D-068 did. **Default (a)**: the PRD's names and roles fit it, and IMPLEMENTATION_PLAN
   names Quobble & Fenn. If `/demo` cannot offer more than its built-in users without a template edit, fall back to (b)
   and record why.
2. **The demo's "today".** (a) The seed pins a fixed day with the `edge` document's `as_of` (honoured in demo mode only,
   D-067), so the four launches read the same on any date. (b) Dates relative to the real today. **Default (a)**.
3. **The accessibility check's dependency** (carried from D-061). (a) Add `@axe-core/playwright` as a dev dependency.
   (b) Keep injecting the axe-core already installed. **Default (b)** until Shane says yes to (a); an unattended run adds
   no dependency.
4. **The pinned day outside the e2e.** (a) Keep it demo-only (D-067). (b) Remove `as_of` after Phase 4 and give the e2e
   its own way to fix the day. **Default (a)**.

## Open from Phase 3 (not blocking)

- The RLS enforce CI leg has never run (set the repository variable `RLS_ENFORCE=1` once).
- `viewerOf` replays the log once per candidate event on every page view; fine at this size, worth a look if a seeded
  launch's log grows long.
- The fake-model fixture `fixtures/fake-model/assist.json` is not in the golden manifest.
- Forms not yet scanned by axe: resume and meet-condition.

## What may not run in a cloud session

`prisma generate` (HTTP 403 from `binaries.prisma.sh`, D-011, D-052), so the build, the integration tests, the seed
against a database and Playwright run in CI only. Record the commands and errors in `NEXT.md`.

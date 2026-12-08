# launchkit Phase 2 plan: schema and persistence

Not started. Written at the Phase 1 gate. Phase 2 starts in its own session, after Shane has reviewed Phase 1 (PR #2)
or left the defaults standing. Branch `phase-2` from `main` once PR #1 and PR #2 are merged, or from `phase-1` if he
says so. One draft pull request. **It touches Prisma migrations, so Shane merges it (D-009).**

Recommended model (D-014): Opus. Use Fable if the RLS policies, the trigger and the export hooks turn out to interact.

## Start conditions

1. The Phase 1 gate holds on the base branch: `launch:eval` 36 of 36, `launch:lint` and `fixtures:check` clean, CI green.
2. `DECISIONS.md` has been read for rows added since this plan.
3. `npm run foundation:status` has been run; if a newer template release exists, its hand port is a separate pull request first.

## Order of work

| Step | What | Files |
|---|---|---|
| 2.1 | Schema: `Launch` (id, orgId, name, kind, templateKey, templateVersion, planStart, createdAt; **no** state, readiness, due, float or critical column), `LaunchEvent` (id, orgId, launchId, seq, on, at, actorUserId, type, payload Json, code, details Json; unique (launchId, seq)), `LaunchTemplateVersion` (orgId, key, version, document Json, sha256), `LaunchConfigVersion` (orgId, kind `readiness_rules`/`decision_policy`/`assist`, version, document, sha256), `LaunchPerson` (launchId, userId, role `lead`/`sponsor`/`approver`). Back-relations in `core.prisma` on lines ending `// app` | `prisma/schema/launchkit.prisma`, `prisma/schema/core.prisma` (marked lines only) |
| 2.2 | Migration with a trigger refusing UPDATE and DELETE on `LaunchEvent`; RLS policies (`npm run rls:policies`) | `prisma/migrations/*_launchkit_init/` |
| 2.3 | Structure test: no model has a column named like a derived value (`status`, `readiness`, `due`, `float`, `critical`, `slack`, `ready`); every org-owned table has `orgId`, a policy, an export entry, a harness row | `tests/launch/structure.test.ts`, `src/app/export-hooks.ts`, `tests/fixtures/app.ts` |
| 2.4 | Store: `appendEvent(ctx, launchId, type, payload)` takes "now" from `src/core/clock.ts`, turns it into a day at the edge with a fixed offset (a Phase 2 decision), assigns the next `seq` under a row lock on `Launch`, replays to get the code, and stores the row with its code. An accepted event also writes `audit()` in the same transaction | `src/app/o/[org]/launches/store.ts` |
| 2.5 | Reads: board, gates, schedule, slip, meeting, trail, all by replaying through the Phase 1 engines; nothing derived is read from a column | same |
| 2.6 | Server actions through `orgAction`, one per event type; `ref('launch')` ids; launch-role checks; a person named in a role must be an org member | `src/app/o/[org]/launches/actions.ts` |
| 2.7 | Integration tests: LC-01 and LC-02 through the store equal `launch:eval`'s output; trigger refuses UPDATE/DELETE; cross-org reads are `notFound()`; template upload is validated and audited with its SHA-256 | `tests/integration/launch-*.test.ts` |
| 2.8 | `PHASE-3-PLAN.md`, `NEXT.md`, `DECISIONS.md`; stop | docs |

## Exit criteria

As `IMPLEMENTATION_PLAN.md` Phase 2. In short: structure tests; trigger test; LC-01 and LC-02 equal through the store;
cross-org `notFound()`; foundation invariants green with the new actions; CI green including `prisma migrate deploy`.

## Decisions for Shane (Phase 2)

1. **Day at the edge.** (a) One fixed UTC offset per org, stored as data, turns an instant into the launch's day. (b)
   Always UTC. (c) A named time zone (needs zone data at the edge only). **Default (a)**, matching intake-sla D-018.
2. **Who creates a launch.** (a) Org `owner` or `admin` (`org.update`). (b) Any member. **Default (a)** (PRD section 13).
3. **Template editing.** (a) Upload a whole validated JSON document as a new version; a launch keeps the version it was
   created from. (b) An in-app editor. **Default (a)** for Phase 2; (b) is a Phase 3 question.
4. **Drop the billing tables** with a clone migration. (a) Leave them, as intake-sla did. (b) Drop now. **Default (a).**

## What may not run in a cloud session

`prisma generate` and `prisma migrate` need the engine download (HTTP 403 here, D-011), and there is no Postgres. The
store and integration tests run in CI only. Record the commands and errors in `NEXT.md`.

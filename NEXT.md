# NEXT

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

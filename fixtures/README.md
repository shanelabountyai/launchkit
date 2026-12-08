# Golden fixtures

`fixtures/golden/*.json` hold the 36 worked examples of `docs/launchkit/PRD.md`, transcribed by hand before any engine
code existed (Phase 1 step 1.2). Each case carries its PRD id, its inputs as the PRD states them, and only the values
the PRD states (`expect` is compared as a subset: every key present must match; arrays match exactly).
`snapshots.json` holds the launch snapshots S1, S2, S3 and PLAN that several cases name.

`MANIFEST.json` records each file's SHA-256. `npm run fixtures:check` fails if a file changed without the manifest.
**Expected values are frozen.** If an engine disagrees with a case, stop and write both derivations in `NEXT.md`
(CLAUDE.md non-negotiable 10). Every value is illustrative; none is a benchmark.

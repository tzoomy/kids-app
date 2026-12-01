# workshop-engine — progress

Branch `feat/workshop-engine-p1` (base `main` @ `fc03542`). Spec: `docs/specs/workshop-engine.md`. Plan: `docs/plans/engine-p1.md`.

## Status

P1 complete pending review/CI; tasks T0-T15 done. Next: T16 (verify, review, ready). A new session resumes from this file and the spec.

## Tasks (final commits, from `git log --oneline fc03542..HEAD`)

| Task | Content | Commit(s) |
| --- | --- | --- |
| T0 | Plan, progress, spec shell | 84f616e |
| T1 | Record L20 goldens at fc03542 | a27e0a0 |
| T2 | LevelDef zod schema and load checks | b42cb11 |
| T3 | Material table | b6607f3 |
| T4 | WorkshopWorld step contract | e36b0dc |
| T5 | Part factories, batch A (L20 kinds); dominoRow insertAt required | 3489198, 2e61bcb |
| T6 | L20 as the first LevelDef, golden-identical | 5bc961d |
| T7 | Data rules + generic simulate; L20 sim50 on the engine | 1fb0812 |
| T7b | Magnet-off inclusive-boundary rounding (QA 820x1180) | aa4b397 |
| T8 | Part factories, batch B (all remaining notes-sim factories) | d48bd13, cfb7e17, 12d930c, 80ca203, 4a1d7b0 |
| T9 | Trajectory, break-point resolvers, resolver isolation | fee4a9e, bf3535f |
| T10 | Shared hint ladder, generic next-needed, l20-fail-plan hook | b327b94 |
| T11 | VO registry and voice-chain player | dae62e2, addc39e |
| T12 | Art registry extensions (anchor, scale, aliases, library manifest) | 5b04756 |
| T13a | L20 scene on the shared engine (behaviour-preserving cutover); generic sockets; hooks + real-def cross-check test | 96fa161, 1bbcc3c, 13a13f5 |
| T13b | Generic `WorkshopScene`; `WorkshopL20Scene` is a thin subclass; [AC-10] static scene test | 7820130, b41c423 |
| T14 | Delete the L20-only modules; docs and authoring guide | d9bfe7a, b09b84c, 4391fe2, 23e60e7, e1e0031 |
| T15 | Gemini nits | eeacd1e |
| Review | Whole-branch review cleanup (this commit) | see `git log` |

Each task also has a `docs: engine P1 progress after Tn` commit (d2fc86b ... 022035a).

## Gotchas

- The golden JSON is FROZEN: never re-record it (`recordedAt` is `fc03542`). The same goes for `tests/unit/__golden__/workshop-l20.partsA.records.json`: `L20World` no longer exists, so fc03542 is the only source.
- Body-creation order and jitter-draw order are physics. A reordered `build` list is a different world; the golden proves the order.
- `dominoRow` takes a required `insertAt` (L20: `2`): the L20 row is `400, 540, <placed slots>, 710, 780, 860, 940`, not ascending x.
- Matter `setStatic` forces friction to 1, so `staticWood` friction 0.05 has no effect on static bodies (the L20 numbers depend on it; do not "fix" it).
- Pulley: the run-end limitation and a held balloon sinking are known and kept as in the notes sim.
- The lever bell / release-cord targets exist in the factory but no level uses them yet.
- Moustache, bruno and grandpere VO lines need `temp: true` on the registry line (placeholder voices; enforced by `voRegistry`). The registry `temp` is authoritative for the engine rules; the manifest entry's optional `temp` is for entries Gemini delivers.
- Voice rate comes only through `gameSpeechRate`; do not set a rate elsewhere.
- Nothing calls `parseLevelDef` at runtime. The registry cross-checks (hooks, VO keys, art ids) run only in `tests/unit/workshop-engine.schema.test.ts` (real-registry test); the golden test builds its deps from the def's own names.
- Art loader: the LIBRARY skip and the alias wiring are left to the first pack that ships library entries (`workshopLibraryAssets.json` is in the affected-e2e Workshop rule).
- The partsA records fixture (`__golden__/workshop-l20.partsA.records.json`) stands in for the deleted `L20World`; `workshop-engine.partsA.test.ts` reads it.
- Playwright suite load flakes: some tests (for example `workshop-l20` :566 and :643) fail under full-suite load and pass alone; rerun them singly before treating a failure as real.

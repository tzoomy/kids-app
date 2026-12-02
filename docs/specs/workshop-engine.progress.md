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
- `temp` is optional on registry lines and manifest entries (Maor 2026-12-01: character voices are final); `voRegistry` no longer requires it. New VO clips go in `src/content/workshopVoiceAssets.json` (`{}` today, AC-21).
- Voice rate comes only through `gameSpeechRate`; do not set a rate elsewhere.
- The partsA records fixture (`__golden__/workshop-l20.partsA.records.json`) stands in for the deleted `L20World`; `workshop-engine.partsA.test.ts` reads it.
- Playwright suite load flakes: some tests (for example `workshop-l20` :566 and :643) fail under full-suite load and pass alone; rerun them singly before treating a failure as real.

## P1.1 (review follow-up of PR #127, branch `feat/workshop-engine-p1b`)

Plan: `docs/plans/engine-p1b.md`. Commits (`git log --oneline c5d0e4f..HEAD`):

| Task | What | Commit |
|---|---|---|
| T1 | Magnet-off radius compared in CSS px (Grok #1) | f68dee7 |
| T2 | Load-time validation of every LEVELS entry, kinds without a factory dropped (#3) | 7587545, 8d96ea6 |
| T3 | `WorkshopWorld.destroy()`, bounded LRU trajectory cache, scene teardown (#4, #8) | 0b688be |
| T4 | A rules gap never wedges the scene: `evaluateRunSafe`, guarded run end (#9) | b151341 |
| T5 | Per-instance event ids for spring, pulley, tray (#6) | 18c567f |
| T6 | Pulley `busy()` keep-alive (#7) | eb55490 |
| T7 | Flip handle per part, flip tween, Bip variant (#5) | 0318074, 4f4eeae |
| T8 | `placement.mode: 'free'` honoured through the `resolveDrop` seam (#2) | b046c86, c25e004 |
| T9 | Loader skips library art by default and resolves aliases | 08bde75 |
| T10 | Part-factory restore through a helper | 4b0a1dc |
| Final review | Run-end/step-loop recovery through one `resetToBuild`, `freeAt` out of the resolver, docs | a1c22e9 |
| T11 | VO `temp` optional for every character (Maor, all voices final); `workshopVoiceAssets.json` (`{}`) wired into `allAssetsManifest()` | dc4fbfa |
| T12 | Tap Bip (wiggle + the level's Hebrew goal hint) replaces the ear button in the Workshop and the L1 build scene; hook field `rects.robot` (Maor, 2026-12-01) | b7eed17 |

Gotchas:
- Phaser scene wiring is pinned by static source scans (`workshop-engine.scene.test.ts`), because vitest cannot instantiate a scene. Convention: every scan is proven red by mutation (revert the wiring, run, see the failure, restore).
- `evaluateRunSafe` (live path: logs once, falls back to the LAST fail rule) versus strict `evaluateRun`: `simulate` passes `strictRules: true` so a def with a rules gap still throws in the sim and in def tests.
- Free mode: `Placement` is keyed by socket id, so the landing point lives in the scene's `freeAt` (written by the drop handler); carrying it into the world build is left to the first free pack.
- An unknown id in `loadEggAssets(ids)` throws (fail loud); a pack's `artIds()` should be validated against the manifest at import, like `def.art`.
- After `destroy()` of a running world `run.state` stays `running` (`step()` returns false); nothing reads it afterwards.

Known limitations:
- The ramp rotate handle (option A) is dropped: Maor chose free rotation (option B), a separate PR after P2.
- L1: a free-placed ramp can lie over Bip (his rect is not a keep-out); a press there lifts the ramp (the part wins, no hint), a press on Bip beside it plays the goal hint. `rects.robot` is still reported in the success phase where the tap is a no-op.
- `evaluateRunSafe` duplicates the `evaluateFail` loop; a shared helper would remove the drift risk.
- `GhostTarget.orientation` is treated as a variant name; the one-shot `flipHinted` pulse does not replay for a second flippable part.
- A run-time error in the step loop or at run end is recovered (logged, back to `build`); a throw in other scene callbacks (input handlers, delayed calls) is still unguarded.

## Engine P2 (L1 migration), branch `feat/workshop-engine-p2`

- Done: L1 golden frozen from `Machine` (AC-23, 76 rows, sha256 pinned); free pose + angle in a Placement entry (AC-24); run-end options `endOnGoal`/`bounds`/`endEvents` with the goal-first tie (AC-25); `start.buildBefore` and sensor `mode: 'distance'` (AC-26, needed for bit-exact Machine rows); L1 hooks `l1-fail-plan`/`l1-intro`/`l1-win-finale`/`l1-info` + VO keys (AC-27); `MysteryEggBuildScene` as a thin `WorkshopScene` subclass with the existing rotate handle ported (AC-28); `Machine` retired.
- L1-only seams in the base scene (additive, L20 unchanged): `startPhase`, `drawsSocketMarkers`, `cancelVoiceOnPlay`, `releaseDelayMs`, `onStep`, `markReady`, `growsHitTargets`, `onLevelWon` + `level-won` event (routing/progress stays with PR-H1).
- Left for later: PR-R free rotation (replaces the L1 e2e-only handle); the drag/drop block could move out of `MysteryEggBuildScene.ts` (about 800 lines).


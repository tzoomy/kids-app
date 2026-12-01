# Workshop engine P2 (L1 onto the WorkshopWorld engine) — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (implementers on **sonnet**) with superpowers:test-driven-development (red first, actually run the red). Steps use `- [ ]` checkboxes. Progress is kept in the **Progress log** at the end of this file (not in `CLAUDE.md`: PR-H1 edits it); update it in the same commit as each task.

**Goal:** migrate Workshop L1 (mission 1.1, `MysteryEggBuildScene`) onto the data-driven engine exactly as L20 was in #127, retire `Machine` for the workshop, and keep L1's behaviour identical.

**Architecture:** L1 becomes a `LevelDef` (`levels/l1.ts`) run by `WorkshopWorld`; `MysteryEggBuildScene` keeps its class name and scene key but becomes a thin subclass of `WorkshopScene` (same pattern as `WorkshopL20Scene`). L1-only behaviour (intro overlay, Bip press order, rotate handle, success panel, ladder, read hook) lives in the subclass and in registered hooks (`l1-fail-plan`, `l1-intro`, `l1-win-finale`, `l1-info`). The engine gets only **additive, default-off** seams (free pose + angle in a placement entry, run-end options), so L20 goldens stay byte-identical. Goldens are recorded from today's `Machine` first and the engine must reproduce them; they are never re-recorded.

**Tech stack:** TypeScript, Phaser 3.90 (bundled Matter, headless in tests), zod, Vitest, Playwright, `npm run check:ac`.

**Spec / design:** design `/workspace/workshop-v5-notes/engine/design.md` (§3.3, §12 P2, §17 as the L20 model); specs `docs/specs/workshop-engine.md` (new ACs added by the task that tests them, each with a changelog line), `docs/specs/workshop-free-placement.md`, `docs/specs/workshop-features.md`, `docs/specs/mystery-egg.md`; brief `/workspace/wt-engine-p2-notes/brief.md`. Base: `main` @ `4f50c43` (#128).

## Global Constraints

- English code, comments, commits, PR. Child-facing Hebrew feminine singular. Work only in `/workspace/wt-engine-p2`. Merge `main`, never rebase or force-push; never push to `main`; **do not merge the PR**.
- **Never re-record goldens.** `RECORD=1` is forbidden for L20 (`tests/unit/__golden__/workshop-l20.*.json`, L20 sim50 rows stay byte-identical). The L1 golden `tests/unit/__golden__/workshop-l1.machine.json` is recorded **once**, in Task 1, from `Machine`/`simulateRun`, before any migration commit; it must not appear in any later diff (`git diff 4f50c43..HEAD --stat -- tests/unit/__golden__/` shows it added once, never modified).
- L1 numbers are the **live** ones: `RAMP_SLOT = { x: 440, y: 430, w: 240, h: 140 }`, `LAUNCH_SPEED = 2` (vx, from the tilted `SHELF`), `PHYSICS_TIME_SCALE` 1.25. The notes' (460, 440) is stale.
- Hint ladder (`run.ts` `HINT_LADDER`, `ROBOT_TAP_LINE_ID`): 2nd failed run = `vo-he-robot-help-1`, no pointer; 3rd and later = `vo-he-robot-help-2` with the glowing-slot pointer, gone once the ramp is placed (back if lifted). Bip tap = wiggle + `sfx-robot-beep-2` + `vo-he-robot-help-1`, never a ladder step, no ear button.
- P1.1 press order (Grok review of #128): `onRobotPress` owns a press on Bip: a part under Bip is dragged and no hint plays; a bare tap, a second finger, or another phase plays the hint; `onPointerDown` bails when `over.length > 0`.
- Keep the Phaser scene key and exported class `MysteryEggBuildScene`; keep the e2e snapshot `scene: 'MysteryEggBuildScene'` and the `MysteryEggInfo` shape; add hook fields only additively. `workshop/engine/**`, `parts/**`, `levels/**`, `voice/**` import no Phaser.
- **Forbidden files (PR-H1 #129 edits them):** `src/main.ts`, `src/game/{createGame,previewRoute,homeRoutes,launchScenes,learningTime}.ts`, `src/anim/PreloadScene.ts`, `src/pwa.ts`, `src/pwa/**`, `src/ui/{hud,shell}.ts`, `src/styles/shell.css`, `src/worlds/**`, `MysteryEggScene.ts`, `homeDoor.ts`, `worlds.ts`, `progress.ts`, home-workshop docs/specs/tests/screenshots, hub art. Also avoid `CLAUDE.md`, `src/games/mysteryEgg/types.ts`, `assets.ts`, `tests/e2e/mystery-egg.journey.spec.ts`, `tests/e2e/helpers/journey.ts`. If one must change: stop, print `P2_BLOCKED`.
- Routing, world travel and profile progression stay as today (the scene still calls `recordMissionAndSave` and `goHub`); the scene only exposes one `onLevelWon` seam (a protected method plus a `level-won` scene event carrying `{ level: 1 }`) for H1.
- Test titles carry `[AC-xx]`; engine tests in `tests/unit/workshop-engine.*.test.ts`, L1 tests in `tests/unit/workshop-l1.*.test.ts`; a new e2e spec (none planned) goes in `GAME_RULES` of `scripts/affected-e2e.mjs`.
- **Local checks before EVERY push:** `npm test`; `npx tsc -p tsconfig.json --noEmit`; `npm run build`; `npm run check:ac`; `npx vitest run tests/unit/workshop-l20.sim50.test.ts tests/unit/workshop-engine.golden.test.ts` (unchanged); the L1 golden test; `npx playwright test tests/e2e/workshop-free-placement.spec.ts tests/e2e/workshop-features.spec.ts tests/e2e/workshop-l20.spec.ts tests/e2e/mystery-egg.journey.spec.ts --workers=2` after any `src`/`tests` change (`--workers=1` if it stalls). Before ready: the full Playwright suite.

## Review Focus

1. **Bip press order.** A part lying over Bip is dragged and he stays silent; a bare tap, a second finger and any non-build phase play the hint once (T6 test + e2e).
2. **Second Play after a failed run.** The ramp stays at its pose and angle, the ball is parked back on the shelf, a fresh world is built, the old one destroyed; the ladder still counts (T6).
3. **Rejected drop restores the model at once.** A re-grab or Play inside the shake sees the last legal pose, and the world's placement entry follows (`at`/`angle`), including after a rotate refusal (T2, T6).
4. **Rotated ramp equals `Machine`.** Pose + angle reach the world body identically to `Machine.placeRampAt` (golden rows at the snap angles, T1/T4).
5. **Leave mid-intro, mid-run, mid-success.** SHUTDOWN stops the intro voice sequencer, Continue timers, pointer listeners and the world; nothing fires after leaving (T6, T7).
6. **Free pose at a boundary.** A ramp released exactly at the slot snaps (`snapped: true`, slot glow off); one 1 px outside the magnet radius stays free; both build the same world body as the golden rows (T2/T4).

## File structure

```
tests/unit/__golden__/workshop-l1.machine.json       NEW (T1) frozen from Machine/simulateRun; never touched again
tests/unit/workshop-engine.l1-golden.test.ts                NEW (T1 Machine leg, T4 engine leg; Machine leg removed in T7)

engine/levelDef.ts        placementSchema entry gets optional at/angle; run gets optional endOnGoal/bounds/endEvents; hooks gets optional intro (T2, T3, T5)
engine/partTypes.ts       factory inst gets optional at/angle (T2)
engine/world.ts           passes at/angle; endOnGoal / bounds / endEvents handling, all default off (T2, T3)
parts/ramp.ts             angle rotation about the art centre (angle 0 = today's path) and at override (T2)
levels/l1.ts              NEW: the L1 LevelDef (T4)
levels/l1.hooks.ts        NEW: l1-fail-plan, l1-intro, l1-win-finale, l1-info (T5)
levels/index.ts           DEFS gains l1Def; imports ./l1.hooks (T4, T5)
voice/voRegistry.ts       additive L1 keys (T5)
WorkshopScene.ts          a few private -> protected, `level-won` event, optional intro phase (T6)
MysteryEggBuildScene.ts   thin subclass of WorkshopScene (T6); intro/rotate/success pieces split to workshop/l1*.ts if it stays > 600 lines
workshop/l1Views.ts, workshop/l1Success.ts, workshop/l1Rotate.ts   NEW only if needed to keep files focused (T6)
machine.ts                deleted in T7 (layout.ts stays: the L1 geometry source); sim helpers in tests move to simulateL1 (T7)
docs/specs/workshop-engine.md, workshop-free-placement.md, mystery-egg.md   ACs + changelog lines (per task); workshop-engine.progress.md (T8)
```

---

### Task 0: Plan, draft PR

**Files:** Create `docs/plans/engine-p2.md`.

- [ ] Commit this plan (`docs: engine P2 plan`), `git push -u origin feat/workshop-engine-p2`, `gh pr create --draft` (title `feat(workshop): migrate L1 onto the WorkshopWorld engine`; body: P2 scope, "goldens recorded from Machine first and not re-recorded", what is left to H1, test plan placeholder).

### Task 1: Record the L1 goldens from `Machine` (before any migration code)

**Files:** Create `tests/unit/workshop-engine.l1-golden.test.ts`, `tests/unit/__golden__/workshop-l1.machine.json`. Reads `machine.ts`, `layout.ts` (unchanged).

**Interfaces:**
- Produces: the golden: `{ rows: Array<{ name: string; opts: SimOptions; result: RunResult; steps: number; final: {x,y}; path: Array<{step, x, y}> }> }` where `path` samples the ball every 10 steps (rounded to 1e-3). Rows (names fixed, used by T4): `no-ramp`; `slot` (ramp at `RAMP_SLOT`) with ball offsets (0,0),(±2,±2); a pose grid x 380..520 and y 380..500 step 20 at angle 0 (the region around the intent band, 8 x 7 poses, both wins and fails); the slot at angles 15, 30, 45, 90 (`placeRampAt(pose, angle)`; check `workshop-features.rotation.test.ts` for the snap set in use); `timeScale` 1.0 and 1.4 at the slot; one at-rest and one out-of-bounds and one timeout row (find poses that produce each; assert in the test that all three reasons occur).

- [ ] **Red:** write `workshop-l1.golden.test.ts` (title `[AC-23] Machine reproduces the frozen L1 golden`; AC number: take the next free one in `workshop-engine.md`, add the AC + changelog line): loads the JSON, replays every row through `simulateRun`-style stepping on `Machine` with the real Matter lib (see `mystery-egg.physics.test.ts` for the headless import), compares result, steps, final (exact), path (exact). Run it: red (no file).
- [ ] **Record once:** with `RECORD=1 npx vitest run tests/unit/workshop-engine.l1-golden.test.ts` write the JSON (the record branch only exists in this task's commit; delete it in the same commit so no later `RECORD=1` path remains). Re-run without `RECORD`: green. Run it twice more to confirm determinism.
- [ ] Verify `git status` shows only the test + JSON + spec lines. Commit `test(workshop): freeze L1 goldens from Machine (P2 T1)`.

### Task 2: Engine seam A — free pose and angle reach the world

**Files:** Modify `engine/levelDef.ts` (`placementSchema`: entry `{ part, variant?, at?: {x,y}, angle?: number }`), `engine/partTypes.ts` (`inst: { id, params, variant?, at?, angle? }`), `engine/world.ts` (`addPart` passes `put.at` / `put.angle`), `parts/ramp.ts`; tests `tests/unit/workshop-engine.world.test.ts` (or a new `workshop-engine.freepose.test.ts`).

**Interfaces:**
- Produces: `Placement[socket] = { part: 'ramp', variant?: 'down-right'|'down-left', at?: Point, angle?: number /* degrees, clockwise, about the art centre */ }`. `rampFactory.build`: position = `inst.at ?? { x: params.x, y: params.y }` (jitter drawn on the resolved x, y exactly as today: x then y); when `inst.angle` is a non-zero number the polygon is rotated like `Machine.placeRampAt` (`x cos - y sin`, `x sin + y cos`), otherwise the code path is today's. Other factories ignore `at` / `angle`.

- [ ] **Red:** `[AC-24] a ramp placed with at/angle builds the same body as Machine.placeRampAt`: build a one-fixture def through `WorkshopWorld`, compare `ramp.vertices` with a `Machine` ramp at the same pose and at 30° (exact). Also `[AC-24] at/angle default to the params path (L20 world golden unchanged)` = run `workshop-engine.golden.test.ts`. Run: the first fails.
- [ ] **Green:** implement as above; `Placement` type consumers (`sockets.ts`, `hints.ts`, `rules.ts failMatches`) only read `part` / `variant`, so check by `tsc`.
- [ ] Verify: `npx vitest run tests/unit/workshop-engine tests/unit/workshop-l20` green, golden files unchanged. Commit `feat(workshop): placement entries carry a free pose and angle (P2 T2)`.

### Task 3: Engine seam B — L1 run-end options

**Files:** Modify `engine/levelDef.ts` (`run.endOnGoal` default `false`, `run.bounds?: {minX,maxX,maxY}`, `run.endEvents` default `false`), `engine/world.ts`; tests in `tests/unit/workshop-engine.world.test.ts`.

**Interfaces:**
- Semantics, all default off (L20 unchanged): with `endOnGoal` the run ends at the first goal emission (phase b) with `endStep = n`, and `finish()` runs; with `bounds` the run ends after phase d when any start-object body centre is outside (`x < minX || x > maxX || y > maxY`), `endStep = n` after the increment; with `endEvents` the world emits `run:out-of-bounds`, `run:at-rest` or `run:timeout` before `finish()` so `failReasons` can name them (`{ reason: 'out-of-bounds', if: 'run:out-of-bounds' }`). The order of the end checks mirrors `RunWatcher`: goal (checked at the next step's phase b, before the engine step), then bounds, then rest, then timeout.
- Rest note: `RunWatcher` counts rest from step 1 on `ball.speed < 0.08`; the def uses `restSpeed 0.08`, `restAngular` large (the watcher ignores spin), `restGraceSteps 0`, `restSteps 45`; T4's golden decides whether that matches exactly (a ball launched at vx 2 is never at rest in step 1).

- [ ] **Red:** `[AC-25]` tests on a synthetic one-ball def: ball drops through a sensor → `endOnGoal` ends at once with the goal event and `result: 'win'`; a ball falling past `bounds.maxY` ends with reason `out-of-bounds`; with all options off the same defs behave as before (events list has no `run:*`). Run: red.
- [ ] **Green:** implement; `engine/world.ts` keeps one `finish(reason?)` path. Run L20 sim50 + golden: unchanged.
- [ ] Commit `feat(workshop): world run-end options for single-goal levels (P2 T3)`.

### Task 4: The L1 def and golden equality (the core proof)

**Files:** Create `levels/l1.ts`; modify `levels/index.ts` (add `l1Def`, import `./l1.hooks` once T5 exists: until then pass no hooks), `voice/voRegistry.ts` only if a key the def names is missing; test `tests/unit/workshop-engine.l1-golden.test.ts` (add the engine leg), `tests/unit/workshop-engine.schema.test.ts` (real-def case).

**Interfaces:**
- Produces: `l1Def: LevelDef` (`id: 1`, `markerBand: 'early'`, `placement: { mode: 'free', sockets: [{ id: 'ramp-slot', type: 'free', at: RAMP_SLOT, accepts: ['ramp'], snapRadius: 150 }] }` unless T6 shows a free socket cannot keep the magnet target (then keep `type: 'ramp'` and let the subclass drive free drops through `resolveL1Drop`), `tray: [{ part: 'ramp', count: 1 }]`, `solutions: [{ 'ramp-slot': { part: 'ramp', at: RAMP_SLOT } }]`). `simulateL1(placement, opts)` in `tests/unit/helpers/l1Sim.ts`: runs the def through `WorkshopWorld` and returns `{ result, reason, steps, final, path }` in the golden's shape.
- Build order = `Machine` order: fixtures `SHELF` (`rect` with `angle: SHELF.angle`), `TABLE`, `RIGHT_WALL`, `FLOOR`, `PIT_WALL` (material `staticWood` = `STATIC`), the free `ramp` part (socket `ramp-slot`), `start: { part: ball at BALL (+ offset), velocity { x: LAUNCH_SPEED, y: 0 } }`, one sensor at `BELL` with `r: BELL.radius`, `minSpeed: 0`, `minAngular: 0`; `run: { settleSteps: 0, restSteps: 45, restSpeed: 0.08, restAngular: 1000, restGraceSteps: 0, timeoutSteps: RUN_TIMEOUT_STEPS, bounds: { minX: -100, maxX: 1380, maxY: 620 }, endOnGoal: true, endEvents: true }`; `goal: { id: 'goal:bell', when: 'bell:bell:*' }`, `winWhen: { all: ['goal:bell'] }`, `failReasons: [out-of-bounds, at-rest, timeout]`; `hints: { ladder: 'short-2', glowOrder: ['ramp-slot'] }`.
- Known risks to settle with the golden, in this order; **never edit the golden, change the def or add a default-off option**: (a) the ball body is created after the ramp in the world but before it in `Machine` (Composite order); (b) the engine's sensor test (`Collision.collides` against a 44 px circle) versus `RunWatcher`'s `bellDistance < 78` — if rows differ on the success step, add a default-off sensor option `mode: 'distance'` (`reach`) and use it; (c) ball material = `BALL_OPTS` (compare `MATERIALS.ball`).

- [ ] **Red:** add `[AC-23] the L1 def reproduces the frozen golden through WorkshopWorld` (every row: result/reason mapping `success→win`, `fail+reason→fail+reason`, steps, final, path exact). Run: red (`levels/l1` missing).
- [ ] **Green:** write `l1.ts` and `simulateL1`; iterate against the golden with the risk list above. Add the real-def validation case (`validateLevelDef` passes).
- [ ] Verify: golden test (both legs) green; L20 golden + sim50 unchanged; `npm run check:ac`. Commit `feat(workshop): L1 LevelDef reproduces the Machine golden (P2 T4)`.

### Task 5: L1 hooks and VO keys

**Files:** Create `levels/l1.hooks.ts`, `tests/unit/workshop-l1.hooks.test.ts`; modify `engine/levelDef.ts` (`hooks.intro` optional), `engine/hooks/sceneHooks.ts` (types), `voice/voRegistry.ts` (additive keys), `levels/index.ts`.

**Interfaces:**
- `l1FailPlan: FailPlanHook<L1FailInput, L1FailPlan>`: wraps `recordRun`/`HINT_LADDER` (do not duplicate the ladder): for `failedRuns` 1..6, `hint` is `null`, then `{ lineId: 'vo-he-robot-help-1', glow: null }` at 2, then `{ lineId: 'vo-he-robot-help-2', glow: 'ramp-slot' }` from 3; `rung` 0/1/2; `ghost`, `bip`, `trajectory` always off; `voices: []` (the scene plays the hint through its own `showHint` path, see T6); near-miss (`isNearMiss`) is a scene call with `vo-fr-presque`.
- `l1Intro`: `{ story: 'vo-fr-story', request: 'vo-fr-instruction' }` consumed by the existing `IntroVoice` (`introVoice.ts` stays as is: it is already pure). `l1WinFinale: WinFinaleHook & { cheerLine: 'vo-fr-cat-croissants', bravoLine: 'vo-fr-success', panelAtMs: 2200, bellSfxMs: 600 }` (timings from today's `onSuccess`). `l1Info = { scene: 'MysteryEggBuildScene', level: 1, missionId: '1.1', partTargets: { ball: 'partBall', ramp: 'partRamp', bell: 'partBell' } }`.

- [ ] **Red:** `[AC-26]` ladder parity table: for failed runs 1..6 the hook's hint equals `recordRun(...).hint` (line, step, pointer→glow); `[AC-26]` the three hook ids resolve through `lookup` and `LEVELS[1].hooks` names them; unknown-hook load error still throws.
- [ ] **Green:** implement, register with the `lookup(...) === undefined` guard as L20 does; add the VO keys the def names (`l1-goal` and `hint-glow-slot` exist: map new ones to `vo-fr-story`, `vo-fr-instruction`, `vo-fr-cat-croissants`, `vo-fr-success`, `vo-fr-presque` manifest ids; tiny, additive). Do not touch `assets.ts`.
- [ ] Commit `feat(workshop): L1 hooks and VO keys (P2 T5)`.

### Task 6: Cut the scene over (`MysteryEggBuildScene extends WorkshopScene`)

**Files:** Modify `WorkshopScene.ts` (make the few members L1 needs `protected`: `onRobotPress`, `worldPoint`, `partIdAt`, drop/finish pieces; add `level-won` event emit in `onWin`; allow `phase: 'intro'` start via an overridable `startPhase()`; all L20 behaviour unchanged), `MysteryEggBuildScene.ts` (rewrite as the thin subclass), new `l1Views.ts` / `l1Success.ts` / `l1Rotate.ts` as needed; tests `tests/unit/workshop-l1.scene.test.ts` (source-level and pure parts), existing L1 e2e unchanged.

Do this as four commits, each green on the L1 e2e subset before the next:
- [ ] **6a seams + red:** add `[AC-27]` unit checks that `WorkshopScene` exposes the seams (a fake-scene test like `workshop-engine.scene.test.ts`) and that `MysteryEggBuildScene` no longer imports `./machine` (source scan, red now). Implement the seams. L20 e2e and `workshop-l20.shutdown.test.ts` stay green.
- [ ] **6b board + play:** the subclass draws the L1 board from `layout.ts` (as `drawBoard` does today), tray = ball (decoy), ramp, bell (decoy) with today's `PART_HOME`/scales/art ids; drops go through `resolveL1Drop` (override `resolveDrop`: decoys `wrong-part`, ramp magnet/legality/overlap) and write `placement['ramp-slot'] = { part: 'ramp', at, angle }`; `onPlay` builds the world (`WorkshopWorld(matter, l1Def, placement)`), the ball view follows `world.handle('ball').bodies.ball`; failed run: ball view eased back, parts stay, `showHint` per the hook, near-miss `vo-fr-presque` (min bell distance tracked each frame in `syncViews`, `isNearMiss`). Success path unchanged until 6c. Run `workshop-free-placement.spec.ts` + L1 journey.
- [ ] **6c intro + success + Bip:** intro overlay, bunny and `IntroVoice` wiring through `l1-intro`; success through `l1-win-finale` (cat wake, croissants, confetti, heart panel, Continue); `onLevelWon()` seam = today's `recordMissionAndSave` + `level-won` event, Continue still `goHub`; Bip: `onRobotPress` with `robotPressAction`, `onPointerDown` bails on `over.length > 0` (port today's code, do not re-derive). Tests: keep `workshop-engine.robotTap.test.ts` green and add `[AC-22]` cases for the three press kinds in a pure helper if the existing file does not cover them.
- [ ] **6d rotate handle + read hook:** port `syncRotateHandle`, `tryRotateRamp`, `seedRampAngles` (the e2e fixture seeds `game.registry 'seedRampAngles'`), the rotation updating `placement['ramp-slot'].angle`; `getMysteryEggInfo()` assembled from generic state with the identical `MysteryEggInfo` shape (`slotFilled`/`snapped` = the ramp sits at the magnet slot). Run `workshop-features.spec.ts`, `workshop-free-placement.spec.ts`, `mystery-egg.journey.spec.ts`.
- Each commit message `refactor(workshop): … (P2 T6x)`; after 6d run the full local checks.

### Task 7: Retire `Machine` for the workshop

**Files:** Delete `machine.ts`; modify `tests/unit/mystery-egg.physics.test.ts`, `workshop-free-placement.sim.test.ts`, `workshop-features.sim.test.ts`, `workshop-features.rotation.test.ts`, `workshop-features.speed.test.ts`, `mystery-egg.physicsConfig.test.ts`, `workshop/l20Hud.ts` (type-only imports of `machine` → their real home); `tests/unit/workshop-engine.l1-golden.test.ts` (remove the Machine leg only; the JSON is untouched).

- [ ] **Red:** `[AC-23]` source scan: no file under `src/` imports `./machine`. Run: red.
- [ ] **Green:** point every test at `simulateL1`/the engine (same assertions, same numbers; if an assertion moves, that is a regression, stop and diagnose); delete `machine.ts`; keep `RUN_WATCHER_CONFIG` only if still imported, otherwise fold the constants into `l1.ts`; `run.ts` stays (ladder, near-miss).
- [ ] Verify: `npm test`, tsc, build, check:ac, golden git-diff rule (JSON unchanged since T1). Commit `refactor(workshop): retire Machine (P2 T7)`.

### Task 8: Docs, progress, spec changelog

**Files:** `docs/specs/workshop-engine.md` (P2 ACs + changelog), `docs/specs/workshop-free-placement.md` and `docs/specs/mystery-egg.md` (changelog: L1 now runs on the engine; no behaviour change), `docs/specs/workshop-engine.progress.md`, `docs/workshop-level-authoring.md` (free pose, run-end options).

- [ ] Write the lines; `npm run check:ac`; commit `docs: engine P2 spec + progress`.

### Task 9: Verification before completion

- [ ] Run, read and record the output of: `npm test`, `npx tsc -p tsconfig.json --noEmit`, `npm run build`, `npm run check:ac`, L20 sim50 + golden, L1 golden, full Playwright `--workers=2` (isolate failures with `--workers=1`; rerun once with `gh run rerun --failed` on CI). `git diff 4f50c43..HEAD -- tests/unit/__golden__/` shows only the L1 golden added. `git diff 4f50c43..HEAD --stat` touches no forbidden file.

### Task 10: Whole-diff review, fixes, PR

- [ ] Dispatch a code-review subagent (superpowers:requesting-code-review; opus high only if the diff is subtle) on `main..HEAD`. Fix valid findings (TDD, one commit each), record them in the PR body. Merge `main` in if it moved (never rebase). Watch CI (waits under 10 min). `gh pr ready` only when CI is green on the final head. Print `P2_DONE`. Do not merge.

---

## Progress log

- 2026-12-01 20:55 Asia/Jerusalem: plan written from design §3.3/§12/§17, the live L1 scene, `Machine`, `layout.ts`, `run.ts`, and the P1 L20 migration. Branch `feat/workshop-engine-p2` @ `4f50c43`. T0 next.
- 2026-12-01 21:05: T1 done (`4b22495`): L1 golden frozen from Machine, 76 rows (29+3 success, out-of-bounds/at-rest/timeout all present, rotated rows incl. 3 winning at 15°). Test file is `tests/unit/workshop-engine.l1-golden.test.ts` (check:ac maps by basename prefix); AC-23. Never re-record. T2 next.
- 2026-12-01 21:30: T2 (`86104b0`: ramp `at`/`angle`, AC-24), T3 (`0a77e73`: run-end options endOnGoal/bounds/endEvents, goal-first tie, AC-25), T4 (`81be17d`: `levels/l1.ts` reproduces all 76 golden rows exactly through WorkshopWorld; needed two default-off options: `start.buildBefore` (ball built before the ramp like Machine) and sensor `mode:'distance'` (+`reach`), AC-26). Golden untouched. Parked minors: derive def numbers from RUN_WATCHER_CONFIG/BOARD; it.each per row; document buildBefore vs settle. T5 next.
- 2026-12-01 23:00: T6 (`dca5d17` cutover; `22246e8` review fix: markReady/armReadyFlag, L1 keeps old hit sizes via growsHitTargets, cat cue; `1b6baab` rotate handle ported, existing behaviour only), T7 (`cc2e295` Machine retired; golden sha256 pinned), T8 docs. Next: T9 full verification, T10 whole-diff review.

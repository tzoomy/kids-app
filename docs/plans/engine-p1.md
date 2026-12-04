# Workshop engine P1 (engine + L20 migration) — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans, task by task, with superpowers:test-driven-development (red first, actually run the red). Steps use `- [ ]` checkboxes. Progress is mirrored in the **Progress (engine P1)** section of `CLAUDE.md` and in `docs/specs/workshop-engine.progress.md`; update both after every task, then commit and push.

**Goal:** replace the L20-only world, scene and voice code with a shared, def-driven Workshop engine. L20 becomes its first `LevelDef`, with identical physics (proved by goldens recorded at `fc03542` before anything moves) and unchanged e2e. All notes-sim part factories are ported, but only L20 is playable.

**Architecture:** a Phaser-free `WorkshopWorld` builds bodies from an ordered `LevelDef.build` list through a part library and runs the §4.1 step contract of the design. A generic `WorkshopScene` reads the def; `WorkshopL20Scene` stays a thin subclass (same scene key, routes and read hook). A VO registry plus a promoted voice-chain player and additive art-registry fields layer over the existing manifests.

**Tech stack:** TypeScript, Phaser 3.90 (bundled Matter, `phaser/src/physics/matter-js/CustomMain.js` headless in tests), zod, Vitest, Playwright, `npm run check:ac`.

**Spec:** design `/workspace/workshop-v5-notes/engine/design.md` (§4 architecture, §5.1 L20 def, §6 physics and parts, §8 art, §9 VO, §10 harness, §17 original plan); art/VO contract `/workspace/workshop-v5-notes/engine/assets-contract.md`; the engine spec written in Task 0, `docs/specs/workshop-engine.md`. Existing ACs that must stay green: `docs/specs/workshop-l20.md`, `workshop-free-placement.md`, `workshop-features.md`.

**Base:** `main` @ `fc03542` (#126 merged). This plan updates design §17 (written against `34d2490`) for what #126 shipped, listed here once:

| #126 shipped | Effect on the §17 plan |
|---|---|
| `settings.snapMagnet` (default ON), `settings.gameSpeed` slow/normal/fast | Setting names are known: no `TBD(P0)`. They are read by the **scene** from storage, never stored in a `LevelDef`: drop the design's `settings` passthrough from the schema. |
| Speed = playback rate: `SPEED_STEP_RATE` 0.75 / 1 / 1.5 in `gameSpeed.ts`; `PHYSICS_TIME_SCALE` stays 1.25; accumulator in the scene (`frameAccumulate`, `maxStepsPerFrame`) | The world never sees the speed. `timeScale` stays a world option for sweeps only. `timeoutSteps` is in steps, so no scaling. The generic scene must keep the accumulator. |
| `physicsConfig.ts` `lookAheadPx` / `scriptedTimerSteps` / `applyPhysicsConfig` already take an explicit `timeScale` | Design Task 3's physicsConfig refactor is **done**; Task 3 here is the material table only. |
| `VOICE_RATE_BY_SPEED` + `gameSpeechRate(speed)` in `speech.ts` (slow 1.0, normal 1.2, fast 1.2; confirmed 2026-11-30) | No `SPEECH_RATE_BY_SPEED`, no pending wording. The chain player takes its rate from `gameSpeechRate`. No second table. |
| Rotate / flip handle (`rotateHandleView.ts`, `freePlacement/rotation.ts`, `rotateLayout.ts`), L20 flip handle, magnet-off exact placement (`L20_EXACT_CSS` in `l20Sockets.ts`) | `WorkshopScene` must keep: the L20 flip handle, `snapMagnet` radii, the speed accumulator and `getMysteryEggInfo()` fields added by #126. `tray.flip: 'tap'` in the def drives the handle. |
| `WorkshopL20Scene.ts` is now 1,513 lines (was 1,426); `l20World.ts` has a `timeScale` option | Task 13 is the biggest task; the fallback split is at the end of this file. |

## Global Constraints

- English code, docs and PR text; child-facing Hebrew feminine singular. Work only in `/workspace/wt-engine-p1`. Merge, never rebase or force-push; never push to `main`; do not merge the PR.
- Physics: `PHYSICS_TIME_SCALE = 1.25`; resolver pin around every `Engine.update`; step `1000/60`. Body factories copy **density** (design §6.2), never a computed mass. Body-creation order and jitter-draw order are the L20 order (design §4.1, §5.1): an empty socket creates no body and draws no jitter.
- `workshop/engine/**`, `workshop/parts/**`, `workshop/voice/**`, `workshop/levels/**` import no Phaser.
- Scene key `'WorkshopL20Scene'`, `getMysteryEggInfo()` shape, `PREVIEW_LEVELS` and every existing e2e scenario stay unchanged. Existing L20 ids (art, VO, events, run reasons) are not renamed. The pinned manifests keep their exact id sets.
- VO: the registry maps logical key → manifest id per language; a character's voice is swappable by changing the slot or re-recording the key with **no code change**. Every new registry line or manifest entry with character `moustache`, `bruno` or `grandpere` sets `temp: true`. EN slots are `{ status: 'requested' }`, never blocking.
- Voice rate: `gameSpeechRate(speed)` only. Game speed stays a playback rate.
- Test titles carry `[AC-xx]`; engine tests live in `tests/unit/workshop-engine.*.test.ts`; moved L20 tests keep their `workshop-l20.*` names and assertions (imports only). Add any new e2e spec to `GAME_RULES` in `scripts/affected-e2e.mjs`.
- **Local checks before every push:** `npm test`, `npx tsc -p tsconfig.json --noEmit`, `npm run build`, `npm run check:ac`, L20 sim50 (`npx vitest run tests/unit/workshop-l20.sim50.test.ts`), and `npx playwright test <affected specs> --workers=2` (a docs-only push may skip e2e).

## Review Focus

1. **Jitter draw order across empty sockets.** With `no ramp` / `no scissors` the later parts must draw the same jitter as `L20World`. Pinned by the seeded goldens (Tasks 1, 6).
2. **Trajectory preview during a live run.** A second world stepped mid-run must not change the live run (global resolver constants). Pinned by `[AC-09]` (Task 9).
3. **Bad defs and placements.** An unknown socket, part, hook, VO key or art id throws at load; a placement naming an undeclared socket is rejected by `simulate`, not mid-step (Tasks 2, 7).
4. **Second Play, scene leave, speed.** A fresh world per Play; the voice epoch is cancelled on leave; input listeners removed; the speed accumulator and flip handle survive the cutover (Task 13 + existing e2e).
5. **Rule globs.** `bell:coco:dom*` must not match `bell:coco:lever`; a bell records only its first hit; `<=` accepts the same step (Task 7).
6. **Magnet-off and flip on the generic scene.** L20 exact placement and the flip handle behave as in `workshop-features` e2e (Task 13, unchanged e2e).

## File structure

```
src/games/mysteryEgg/workshop/
  engine/levelDef.ts          zod LevelDef + types + load checks
  engine/materials.ts         design §6.2 table as frozen constants
  engine/world.ts             WorkshopWorld (build, settle, release, step phases, rest/timeout, collision dispatch)
  engine/rules.ts             matchEvent, goal emission, winWhen, failReasons
  engine/simulate.ts          simulate(M, def, placement, opts)
  engine/trajectory.ts        from l20Trajectory.ts
  engine/breakPoint.ts        from l20BreakPoint.ts (resolver registry)
  engine/hints.ts             rungFor, nextNeeded
  engine/hooks/registry.ts    hook id -> module
  engine/placement/sockets.ts generic of l20Sockets.ts
  parts/{ramp,ball,dominoRow,seesaw,heavyBall,rope,lever,bell}.ts        batch A
  parts/{basket,zone,spring,balloon,catapult,plank,book,pulley,tippingTray}.ts   batch B
  parts/index.ts              kind -> factory
  levels/l20.ts, levels/l20.hooks.ts, levels/index.ts
  voice/voiceChain.ts, voice/voRegistry.ts
  WorkshopScene.ts (generic), WorkshopL20Scene.ts (thin subclass, key kept)
src/content/workshopLibraryAssets.json   new: {}
tests/unit/__golden__/workshop-l20.world.json   recorded at fc03542
tests/unit/workshop-engine.{golden,schema,materials,world,partsA,partsB,rules,isolation,voice,art,scene}.test.ts
docs/specs/workshop-engine.md (+ .progress.md), docs/workshop-level-authoring.md
deleted at the end: l20World.ts, l20Level.ts, l20Trajectory.ts, l20BreakPoint.ts, l20Sockets.ts, l20Voice.ts
```

---

### Task 0: Plan, progress, spec shell, draft PR

**Files:** Create `docs/plans/engine-p1.md` (this file), `docs/specs/workshop-engine.md` (template; `Status: approved` by Maor's design approval; `Pass in progress: 1`; summary, hooks `getMysteryEggInfo` unchanged, changelog; the AC table starts with the rows of the tasks as they land), `docs/specs/workshop-engine.progress.md`. Modify `CLAUDE.md` (add **Progress (engine P1)**).

- [ ] Write the plan, the progress section and the spec shell (AC rows are added by the task that tests them, in the same commit as its first red test, so `check:ac` is green on every push). Commit `docs: engine P1 plan + progress`.
- [ ] After Task 1's commit exists: `git push -u origin feat/workshop-engine-p1` and `gh pr create --draft` (title `feat(workshop): engine P1 — shared world, scene, VO and art registries; L20 migrated (draft)`).

### Task 1: Record L20 goldens at `fc03542` (before any refactor)

**Files:** Create `tests/unit/workshop-engine.golden.test.ts`, `tests/unit/__golden__/workshop-l20.world.json`, spec rows `[AC-03]`, `[AC-04]`.

**Interfaces — Produces** `golden.world: Array<{ name: string; config: L20Config; seed: number | null; jitter: number; run: { result; reason; endStep }; events: { id: string; step: number }[]; samples?: Array<{ step: number; bodies: Record<string, [number, number, number]> }> }>`, `golden.sim50: Array<{ name: string; wins: number; reasons: Record<string, number>; times: number[] }>`, `golden.trajectory: Array<{ name: string; points: TrajectoryPoint[] }>` (the unchanged `trajectoryFor` of today, 0.1 px).

- [ ] Recorder inside the test, gated by `RECORD=1`, using today's `L20World`, `simulateL20` and `trajectoryFor` directly. **no-jitter** rows with `samples` (every 5 steps, every non-static body label → `[x, y, angle]` rounded to 0.01): the 2 solutions, the 8 wrong rows of `workshop-l20.sim50.test.ts`, the empty board. **seeded** rows (events and run only): seeds 1–5, jitter 2, for both solutions, `no ramp` and `no scissors`. **sim50**: seeds 1–50, jitter 2, for all 10 sim50 rows (wins, reasons, win times in steps). **trajectory**: the two solutions and two wrong rows.
- [ ] `RECORD=1 npx vitest run tests/unit/workshop-engine.golden.test.ts`. Expected: the JSON is written; the solution rows `win` with `goal:morning` near step 370; record `git rev-parse HEAD` (`fc03542`) in the JSON header.
- [ ] Add `[AC-03] L20World still equals the fc03542 golden` (events and run exact, positions ≤ 0.01) and `[AC-04] sim50 rows equal the fc03542 golden` and `[AC-11] trajectory equals the golden within 0.1 px`. Run without `RECORD`: PASS. Commit `test(workshop-engine): record L20 goldens at fc03542`.

### Task 2: LevelDef schema and load checks

**Files:** Create `engine/levelDef.ts`, `engine/hooks/registry.ts`; test `workshop-engine.schema.test.ts` (`[AC-01]`).

**Interfaces — Produces** `levelDef`, `LevelDef`, `Placement` (socketId → `{ part, variant? }`), `partKind`, `materialId` (design §4.2 verbatim **except** no `settings` field), `parseLevelDef(input: unknown, deps: { hooks: ReadonlySet<string>; voKeys: ReadonlySet<string>; artIds: ReadonlySet<string> }): LevelDef`, `matchEvent(pattern: string, id: string): boolean`.

- [ ] Red: `[AC-01]` rejects a build entry whose socket is undeclared; an unknown hook id; an unknown VO key and an unknown art id; an unknown `markerBand` (e.g. `'expert'`), while a band that disagrees with the L1-L12 / L13-L30 default is accepted (`id` 20 with `'early'`, `id` 1 with `'advanced'`); a solution that puts a part a socket does not accept. Each with a minimal literal. Run: FAIL (module missing).
- [ ] Implement the schema with `superRefine` cross-checks. Run: PASS. Commit.

### Task 3: Material table

**Files:** Create `engine/materials.ts`; test `workshop-engine.materials.test.ts` (`[AC-02]`). (`physicsConfig.ts` already takes `timeScale`; no change.)

**Interfaces — Produces** `MATERIALS: Readonly<Record<MaterialId, BodyOpts>>`, `BALL_KINDS = { std: { r: 34, density: 0.002 }, light: { r: 22, density: 0.002 }, heavy: { r: 40, density: 0.001815 } }`, `BALLOON_DEFAULTS = { r: 30, density: 0.0005, frictionAir: 0.05, friction: 0.01, restitution: 0.2, lift: 0.9 }`, `SPRING = { e: 0.95, halfWidth: 34, cooldown: 8, base: { w: 60, h: 40 } }`, `ROPE_STIFFNESS = 0.9`, `BELL = { r: 44, minSpeed: 0.2, minAngular: 0.01 }`.

- [ ] Red: `[AC-02] material table equals lib4/core values`, asserting each design §6.2 number literally (e.g. `MATERIALS.domino` → `{ friction: 0.3, frictionStatic: 0.5, restitution: 0.05, density: 0.002 }`). Run FAIL; implement; run with `mystery-egg.physicsConfig.test.ts`: PASS. Commit.

### Task 4: WorkshopWorld core

**Files:** Create `engine/world.ts`, `parts/index.ts`, `parts/bell.ts`, `parts/ball.ts`; test `workshop-engine.world.test.ts`.

**Interfaces — Produces** `class WorkshopWorld { constructor(M: WorkshopMatter, def: LevelDef, placement: Placement, opts?: { seed?: number; jitter?: number; timeScale?: number }); readonly events: WorldEvent[]; readonly run: WorldRun; handle(id: string): PartHandle; release(): void; step(): boolean }`, `WorldEvent = { id: string; step: number }`, `WorldRun = { state: 'idle'|'running'|'ended'; result: 'win'|'fail'|null; reason: string|null; endStep: number|null }`, `WorkshopMatter` (= `L20Matter` renamed; the L20 name stays as an alias until Task 14), `PartFactory<P>` / `PartHandle` (design §6.4).

- [ ] Red (tiny test def: floor, chute x 640, ball at (640, 115), one bell): `[AC-10] a second world is built fresh and gives identical events`; the ball rings the bell (`bell:bell:std`); settle steps emit nothing; the run ends after `restSteps` past `restGraceSteps`, or at `timeoutSteps`. Run FAIL.
- [ ] Implement design §4.1 exactly (phases a–g, one `collisionStart` listener dispatching in def order). Run PASS. Commit.

### Task 5: Part factories, batch A (L20 kinds)

**Files:** Create `parts/{ramp,dominoRow,seesaw,heavyBall,rope,lever}.ts` (`parts/lever.ts` wraps `workshop/lever.ts`); test `workshop-engine.partsA.test.ts` (`[AC-02]`).

**Interfaces — Produces** lever params `{ pivot, post?, cord: { polyline, handle, target: { kind:'snip'; bySocket } | { kind:'bell'; id } | { kind:'release'; bySocket } } }` (emits `lever:tripped`, then `snip:<suffix>`); rope params `{ anchor, body, length, jitterAnchor }`; dominoRow params `{ fixed: number[]; slots: number[]; tableTop: number; insertAt: number }` (L20: `insertAt: 2`; creation order is `[...fixed.slice(0, insertAt), ...placedSlotsAscending, ...fixed.slice(insertAt)]`, NOT ascending x) (placed slots from `placement['slot-<x>']`).

- [ ] Red: per factory, body options and geometry equal `L20World`'s (ramp `down-left` mirrors; dominoes ascending x, label `dom<x>`; seesaw rest angle `asin(68/160)`; rope A anchor draws jitter, rope B does not; lever geometry equals `leverGeometry({ x: 1125, y: 548 })`). Run FAIL; implement; PASS. Commit.

### Task 6: L20 def + golden equality (the core proof)

**Files:** Create `levels/l20.ts` (design §5.1 verbatim; numbers imported from `l20Level.ts` until Task 14), `levels/index.ts`; modify the golden test (`[AC-03]`).

- [ ] Red: `[AC-03] WorkshopWorld(l20) equals the fc03542 golden` (`placementFrom(config: L20Config): Placement` maps `R1`, `slot-<x>`, `string-A|B`): every no-jitter row (events and run exact, samples ≤ 0.01) and the seeded rows. Run FAIL (def incomplete). Diff the **first** differing step (events first, then samples).
- [ ] Complete the def and the minimal rules (`rules.ts`, finished in Task 7) until every row passes, seeded rows included. Commit.

### Task 7: Rules, simulate, sim50 on the engine

**Files:** Create `engine/rules.ts`, `engine/simulate.ts`; modify `workshop-l20.sim50.test.ts` (the call only); test `workshop-engine.rules.test.ts` (`[AC-06]`).

**Interfaces — Produces** `firstStep(events, pattern): number | null`, `evaluateWin(rule, events): boolean`, `evaluateFail(rules, events, placement): string`, `simulate(M, def, placement, opts): { run: WorldRun; events: WorldEvent[] }` (throws `Error('unknown socket <id>')` for a placement key not in `def.placement.sockets`).

- [ ] Red: `bell:coco:dom*` matches `bell:coco:dom940`, not `bell:coco:lever`; `<=` passes on equal steps and `<` fails; fail rules are first-match; `goal:morning` is not emitted when `snip:*` comes after the morning hit; `simulate` rejects `{ 'slot-999': … }`. FAIL; implement.
- [ ] Point `workshop-l20.sim50.test.ts` at `simulate(Matter, l20, placementFrom(config), { seed, jitter: 2 })` keeping titles and expectations; add `[AC-04] sim50 rows equal the golden on the engine`. Run both files: PASS with identical printed rows. Commit.

### Task 7b: Magnet-off inclusive-boundary rounding (L20; QA 2026-12-01)

**Files:** Modify `src/games/mysteryEgg/workshop/l20Sockets.ts` (`resolveL20Drop`; Task 13/14 carries the fix into `engine/placement/sockets.ts`); test `tests/unit/workshop-features.magnet.test.ts` (`[AC-04]` of `workshop-features`).

**Why:** with the magnet OFF a release at exactly 24 CSS px is rejected on 820x1180 (scale 0.5762: exact = 41.65 board px) because `d > exact` compares floats at an inclusive boundary. Evidence: `/workspace/qa-reports/2026-12-01-pr126/l20-rerun-magnet-off-820/`. Mention it in the PR body.

- [ ] Red: `[AC-04] magnet off: a release at exactly 24 CSS px is accepted at scales 0.5762, 1 and 0.6406, and 28 CSS px is rejected`: for each scale, `exactBoard = exactRadiusBoard(scale)`, drop at `d = 24 / scale` board px from a socket centre (`resolveL20Drop(..., { magnet: false, exactBoard })`) → `accepted`; at `28 / scale` → `too-far`. Run FAIL on 0.5762.
- [ ] Fix: tolerate rounding at the inclusive boundary (`d > exact + EXACT_EPSILON_BOARD`, 0.5 board px, magnet-off branch only; the magnet-on radii are unchanged). Existing `exactRadiusBoard` expectations unchanged. Run the magnet tests: PASS. Commit.

### Task 8: Part factories, batch B (all remaining notes-sim factories)

**Also in this task:** the lever `bell` and `release` cord targets (they throw "not implemented" after Task 5) are implemented here with tests (needed by L13/L15).

**Files:** Create `parts/{basket,zone,spring,balloon,catapult,plank,book,pulley,tippingTray}.ts` (`plank.ts`: `plankAt`, `plankFoot`, `plankHinge`; `tippingTray.ts` includes the peg); test `workshop-engine.partsB.test.ts` (`[AC-05]`). Port lib4 `/workspace/kids-app/design/v4-sim/lib4.cjs` + `sim/core.cjs` + `sim/levels.cjs` line by line.

- [ ] Red, one small def each: spring tilt 0 rebounds `|vy| ≈ 0.95·|vy_in|` (±2%) using `lookAheadPx(vy, ts)`; balloon free-rise net acceleration ≈ `lift·g` over 10 steps and `held` pins for 60 steps; pulley lift steps `= round(atwood(dots)/ts·60)` for heavy and none for light/std; peg collides only with the tray; basket emits `basket:<id>:<label>` for a ball, nothing for a domino; catapult `cupX = px + b − 8 − cupW/2`; plank foot/hinge/at centre and angle equal core.cjs for (deg 75, lean R); book options equal §6.2. FAIL; implement; PASS. Commit.

### Task 9: Trajectory, break-point, resolver isolation

**Files:** Create `engine/trajectory.ts`, `engine/breakPoint.ts` (moved code, generic over `def.start.part.id` and resolvers); `l20Trajectory.ts` and `l20BreakPoint.ts` become re-exports until Task 14; test `workshop-engine.isolation.test.ts` (`[AC-09]`).

**Interfaces — Produces** `trajectoryFor(M, def, placement): readonly TrajectoryPoint[]` (cache key = def id + canonical placement JSON), `dotsAlong`, `trajectoryInfoOf` (unchanged), `chooseBreakPoint(def, { reason, events, placement }): BreakPoint | null`, resolver `'ramp-then-domino-row'`.

- [ ] Red: `[AC-09]` run a live world 100 steps, build and run `trajectoryFor` for another placement, finish the live run, compare its events with an uninterrupted run. FAIL; implement. Run `workshop-l20.trajectory.test.ts` plus `[AC-11]` golden trajectory (≤ 0.1 px): PASS. Commit.

### Task 10: Hints — shared ladder, generic next-needed

**Files:** Create `engine/hints.ts`, `levels/l20.hooks.ts` (`l20-fail-plan` = today's `planFailure`); existing `workshop-l20.hints.test.ts`, `workshop-l20.rungs.test.ts` (imports only).

**Interfaces — Produces** `rungFor(failedRuns: number): number`, `RUNG_TRAJECTORY = 4`, `RUNG_GHOST = 5`, `RUNG_BIP = 6`, `nextNeeded(def, placement): { socketId: string; part: string; variant?: string } | null` (walk `hints.glowOrder`; for a group choose the solution with the largest overlap, ties by def order; return its first missing slot).

- [ ] Red: re-point the hint tests at `nextNeeded(l20, placementFrom(cfg))` (empty board → R1 down-right; then string-A; then a slot completing {460,620} or {500,620}; done → null). FAIL; implement. If an existing expectation cannot be met generically, register `l20-next-needed` (today's code) as a hook and note it in the progress file. Run hint, rung and voice tests: PASS. Commit.

### Task 11: VO registry and voice-chain player

**Files:** Create `voice/voiceChain.ts` (`playChain`, `VoiceEpoch` moved verbatim; stall timeout stays in the provider), `voice/voRegistry.ts`; modify `assets.ts` (`lang` adds `'en'`; optional `temp?: boolean`); `l20Voice.ts` becomes a re-export; test `workshop-engine.voice.test.ts` (`[AC-07]`).

**Interfaces — Produces** `voLine` (design §9.1 plus `temp?: boolean`, refined: character in `moustache | bruno | grandpere` ⇒ `temp: true`), `createVoiceChainPlayer(deps: { registry: VoRegistry; speak: (assetId: string, rate: number) => Promise<unknown>; stopAll(): void; rate(): number }): { play(keys: readonly string[]): Promise<void>; onEar(earKey: string): Promise<void>; cancel(): void }`. The scene passes `rate: () => gameSpeechRate(speed)`.

- [ ] Red: `[AC-07]` every delivered slot resolves to a `vo` manifest entry of the same lang; an `en` slot `{ status: 'requested' }` passes and an `en` slot naming a missing asset fails; a `moustache` line without `temp: true` is rejected; swapping a slot's `assetId` in a fixture registry plays the other clip with no code change; `play(['l20-story','l20-goal'])` speaks `vo-fr-ws-l20-story` then `vo-he-ws-l20-goal` at `gameSpeechRate('normal')` (1.2) and at 1.0 for slow; `onEar` after the first clip ends requests only the ear line; an epoch bump stops the chain. FAIL; implement (registry lines for every L20 and shared line of design §9.2, EN `requested`). Run with the existing `workshop-l20.voice*.test.ts` and `mystery-egg.speechRate.test.ts`: PASS. Commit.

### Task 12: Art registry extensions

**Files:** Modify `assets.ts` (optional `anchor`, `scale`, `aliases`; `parseLibraryManifest` with the design §8.3 id regex; alias resolution; every `bg-*` id is 1×); create `src/content/workshopLibraryAssets.json` = `{}`; test `workshop-engine.art.test.ts` (`[AC-08]`). No media branch is merged.

- [ ] Red: `bg-moustache-sky` passes and `moustache-bg` fails the regex; an alias equal to an existing id throws; an alias resolves to its entry; the four pinned manifests keep their exact id sets; `isOneXArt('bg-bruno-back')`. FAIL; implement; run `*assets*` and `*manifest*` tests: PASS. Commit.

### Task 13: Generic `WorkshopScene` + thin `WorkshopL20Scene`

**Files:** Create `WorkshopScene.ts` (moved from `WorkshopL20Scene.ts`; L20 constants become def reads; the world is `WorkshopWorld`; voice from `createVoiceChainPlayer`; placement from `engine/placement/sockets.ts`; keeps the speed accumulator, `snapMagnet` radii, flip handle, read hook). Rewrite `WorkshopL20Scene.ts` as `class WorkshopL20Scene extends WorkshopScene` with key `'WorkshopL20Scene'`, the `l20-info` read-hook adapter and the `l20-win-finale` hook. Modify `workshop-l20.shutdown.test.ts` (source path only). Test `workshop-engine.scene.test.ts`.

- [ ] Red: `[AC-10]` static test: `WorkshopScene.ts` cancels the voice player on SHUTDOWN, builds `new WorkshopWorld` inside the Play handler, every `this.input.on` has an `off`. FAIL; cut over.
- [ ] Run `npm test`, then `npx playwright test tests/e2e/workshop-l20.spec.ts tests/e2e/preview-route.spec.ts tests/e2e/workshop-features.spec.ts tests/e2e/workshop-free-placement.spec.ts --workers=2`: all green with **no edit** to those e2e files (except Task 15's baseURL nit). Commit.

### Task 13 split (ruling, 2026-12-01)

`WorkshopL20Scene.ts` is 1,513 lines of which the world, sockets, hints, voice and run flow are generic and the drawing (board, machine, town, sleepers, cord, finale) is L20 art. Task 13 therefore lands in two reviewed steps; the Fallback section below applies to 13b only.

- **Task 13a — engine cutover inside the scene (key, class and file unchanged).** The scene stops using `L20World`, `l20Trajectory`, `l20BreakPoint`, `l20Sockets`, `l20Hints`' ladder and `l20Voice` directly: it builds `WorkshopWorld(l20Def, placementFrom(config))` per Play (reads bodies through part handles), uses `engine/trajectory`, `engine/breakPoint`, `engine/hints`, the `l20-fail-plan` hook, `createVoiceChainPlayer` / id-based `playChain`, and a new generic `engine/placement/sockets.ts` (`resolveSocketDrop`, carrying Task 7b's `EXACT_EPSILON_BOARD`). Existing e2e unchanged and green; the old L20-only modules are no longer imported by the scene (deleted in Task 14).
- **Task 13b — generic `WorkshopScene` base + thin `WorkshopL20Scene`.** The def-driven machinery (input, tray, sockets, markers, Play loop with the speed accumulator, hints, voice, win/fail flow, flip handle, shutdown) moves to `WorkshopScene.ts`; `WorkshopL20Scene` keeps only the L20 drawing and finale/info through template methods. `[AC-10]` static scene test, `workshop-l20.shutdown.test.ts` path update.

### Task 14: Delete the L20-only modules, docs, final local run

**Files:** Delete `l20World.ts`, `l20Trajectory.ts`, `l20BreakPoint.ts`, `l20Sockets.ts`, `l20Voice.ts`, `l20Level.ts` (numbers inlined into `levels/l20.ts`); fix imports; golden test drops the `L20World` reference row (the JSON stays the proof; the `[AC-03]/[AC-04]/[AC-11]` tests now run on the engine only). Create `docs/workshop-level-authoring.md` (design §15). Update the engine spec changelog and add a one-line "built on the engine" changelog to `workshop-l20.md`.

- [ ] Delete, then `npx tsc -p tsconfig.json --noEmit`: no errors. `npm test`, `npm run build`, `npm run check:ac`: green. The full local list. Commit.

### Task 15: Gemini nits

**Files:** `tests/e2e/workshop-features.spec.ts` (lines ~178, 209, 394), `src/main.ts` (~247).

- [ ] Replace the three `browser.newContext({ …, baseURL: 'http://localhost:4173/kids-app/' })` with the Playwright-configured `baseURL` (a `baseURL` test fixture argument; `playwright.config.ts` has `use.baseURL`). Run `npx playwright test tests/e2e/workshop-features.spec.ts --workers=2`.
- [ ] `src/main.ts` redirect-preload branch: read the code path first. If the `startScene` re-set is redundant, remove it; if the preload's init reads `registry.startScene` at a later boot stage, keep it and add the comment saying why. Cover with the existing `workshop-features.launch.test.ts` / AC-16 e2e. Commit.

### Task 16: Verify, review, ready

- [ ] Before this task (end of Task 15): run the **full local Playwright e2e** (`npx playwright test --workers=2`), not only the affected specs; read the failures.
- [ ] PR body gets a **Deviations from design.md** section: dominoRow `insertAt` (L20 order is not ascending x), `staticWood` friction (Matter `setStatic` forces 1), no `settings` field in `LevelDef`, physicsConfig refactor already shipped, goldens at `fc03542`, plus the Task 7b QA fix.
- [ ] superpowers:verification-before-completion: run every command of the local list and read the output; record the golden comparison (sim50 rows and trajectories) for the PR body.
- [ ] superpowers:requesting-code-review: a code-review subagent on the whole diff vs `fc03542`; fix valid findings test-first; list them in the PR body.
- [ ] Watch CI (waits under 10 minutes). If e2e fails once, `gh run rerun --failed` once, then investigate. `gh pr ready` only when everything is done and CI is green. Do not merge.

---

## Fallback if Task 13 runs long

Land Tasks 0–12 and 15 with the L20 scene still on `l20World` re-implemented behind `WorkshopWorld` (the world, goldens, registries and docs are the value); move the generic scene cutover into a follow-up (design approach C, P1b). Record the split in the progress section and the PR.

## Self-review (done)

- **Coverage:** every design §10.4 AC has a task (AC-01 T2, AC-02 T3/T5, AC-03 T1/T6, AC-04 T1/T7, AC-05 T8, AC-06 T7, AC-07 T11, AC-08 T12, AC-09 T9, AC-10 T4/T13; AC-11 trajectory golden T1/T9). Brief items: goldens at `fc03542` (T1), `temp: true` (T11), additive art fields (T12), voice table reuse (T11), nits (T15), review and CI (T16).
- **Names:** `WorkshopWorld`, `simulate`, `placementFrom`, `matchEvent`, `nextNeeded`, `createVoiceChainPlayer`, `parseLevelDef` are used consistently.
- **Deviation from the design (recorded):** no `settings` field in `LevelDef` (settings come from storage); `lookAheadPx` / `scriptedTimerSteps` refactor already shipped; goldens at `fc03542`; goldens also pin sim50 rows and `trajectoryFor`.

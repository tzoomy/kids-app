# Workshop engine P1.1 (review follow-up) — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (implementers on **sonnet**) with superpowers:test-driven-development (red first, actually run the red). Steps use `- [ ]` checkboxes. Progress is mirrored in the **Progress (engine P1.1)** section of `CLAUDE.md`; update it after every task, in the same commit, then push (after the local checks below).

**Goal:** close every item of the Grok review of PR #127 (9 should-fix items + nits) and Gemini's loader/alias follow-up, so the engine is safe to base L1–L19 on. No L20 behaviour change.

**Architecture:** same engine as P1 (`WorkshopWorld`, def-driven `WorkshopScene`, part library, registries). Changes are local fixes plus three seams: a CSS-space magnet-off comparison, a drop-resolver seam in the scene (`sockets` | `free`), and a `PartHandle.busy()` keep-alive in the world's rest check.

**Tech stack:** TypeScript, Phaser 3.90 (bundled Matter, headless in tests), zod, Vitest, Playwright, `npm run check:ac`.

**Sources of truth:** Grok review `/workspace/grok-reviews/pr127.md`; design `/workspace/workshop-v5-notes/engine/design.md`; art/VO contract `/workspace/workshop-v5-notes/engine/assets-contract.md`; engine spec `docs/specs/workshop-engine.md` (new ACs AC-12… are added by the task that tests them, with a changelog line); `docs/specs/workshop-features.md` (magnet AC-04 stays the home of the magnet tests).

**Base:** `main` @ `c5d0e4f` (#127 merged). L20 goldens were recorded at `fc03542`.

## Global Constraints

- English code, docs, PR. Child-facing Hebrew feminine singular. Work only in `/workspace/wt-engine-p1b`. Merge `main`, never rebase or force-push; never push to `main`; **do not merge the PR**.
- **Never re-record goldens** (`RECORD=1` forbidden). `tests/unit/__golden__/workshop-l20.world.json` and `workshop-l20.partsA.records.json` and L20 sim50 rows stay byte-identical. Body-creation order and jitter-draw order are physics.
- `workshop/engine/**`, `parts/**`, `voice/**`, `levels/**` import no Phaser.
- Existing L20 ids (art, VO, events, run reasons), scene key `'WorkshopL20Scene'`, `getMysteryEggInfo()` shape and every existing e2e scenario stay unchanged. New e2e hooks: none planned; adding one is a minor spec change (spec + changelog).
- Test titles carry `[AC-xx]`; engine tests in `tests/unit/workshop-engine.*.test.ts`. Any new e2e spec goes in `GAME_RULES` of `scripts/affected-e2e.mjs`.
- Implementers run on **sonnet**; opus only for the final reviewer if needed.
- **Local checks before EVERY push:** `npm test`; `npx tsc -p tsconfig.json --noEmit`; `npm run build`; `npm run check:ac`; L20 sim50 `npx vitest run tests/unit/workshop-l20.sim50.test.ts` (rows identical); `npx vitest run tests/unit/workshop-engine.golden.test.ts`; `npx playwright test tests/e2e/workshop-l20.spec.ts tests/e2e/workshop-features.spec.ts tests/e2e/workshop-free-placement.spec.ts --workers=2` after any `src`/`tests` change. A docs-only push may skip e2e. Before marking ready: the full Playwright suite with `--workers=2`.

## Review Focus

1. **Magnet-off at real scales.** The accept/reject boundary is tested through a real `getWorldPoint`-shaped integer-CSS round trip at scales 0.5762 / 1 / 0.6406, not an identity (T1).
2. **A def that typechecks but cannot run.** Every `LEVELS` entry fails at import for an unknown kind/factory, bad params, unknown hook/VO/art id (T2).
3. **Two instances of one part kind.** Two springs / pulleys / trays emit distinct events and win/fail rules can name each (T5).
4. **Second Play and scene leave.** Old world's `collisionStart` listener is gone, the trajectory cache is bounded and cleared on SHUTDOWN, and `scene.input` listeners are off (T3).
5. **A rules gap on the live path.** A def whose fail rules do not cover the end state never wedges the scene; the run end still surfaces (T4).
6. **A pulley whose ball settles first.** `pulley:lift` still fires when the ball rests in the bucket before the scripted lift ends (T6).
7. **Flip with two flippable parts and with `boardScaleX`.** The handle follows the part under the pointer; the tween lands on the board scale; Bip's placement carries the hint's variant (T7).

## File structure (touched)

```
engine/placement/sockets.ts      magnet-off CSS-space compare (T1); doc of the free seam (T8)
engine/placement/free.ts         new: free-mode drop adapter (T8)
engine/levelDef.ts               partKind trim (T2); event-safe ids for spring/pulley/tray (T5)
engine/loadDef.ts                new: validateLevelDef(def) = parseLevelDef + factory + params checks (T2)
levels/index.ts                  validates every LEVELS entry at module load (T2)
engine/world.ts                  destroy() (T3); finish() safe on a rules gap (T4); busy() in the rest check (T6)
engine/rules.ts                  non-throwing evaluateRunSafe for the live path (T4)
engine/partTypes.ts              PartHandle.busy?() (T6)
engine/trajectory.ts             LRU cap (T3)
parts/{spring,pulley,tippingTray}.ts   per-instance event ids (T5); pulley busy() (T6)
WorkshopScene.ts                 destroy world on replay + SHUTDOWN (T3); run-end surfacing (T4); flip handle per part, flip tween, bipPlace variant (T7); drop resolver seam (T8)
levels/l20.hooks.ts              ramp orientation mapping (T7)
eggAssetLoader.ts, assets.ts     library skip + alias wiring (T9)
tests/unit/helpers/partFactoryGuard.ts   new (T10)
```

---

### Task 0: Plan, progress, draft PR

**Files:** Create `docs/plans/engine-p1b.md`. Modify `CLAUDE.md` (replace **Progress (engine P1)** with **Progress (engine P1.1)**).

- [ ] Write this plan and the new CLAUDE.md section (branch, base SHA, tasks with done / in progress / not started, last verified command, next step, gotchas). Delete the old section.
- [ ] Commit `docs: engine P1.1 plan + progress`; `git push -u origin feat/workshop-engine-p1b`; `gh pr create --draft` (title `fix(workshop): engine P1.1 — review follow-up for #127`).

### Task 1: Magnet-off radius in CSS space (Grok #1)

**Files:** Modify `engine/placement/sockets.ts`, `WorkshopScene.ts` (call site), `tests/unit/workshop-features.magnet.test.ts`.

**Interfaces:**
- Produces: `resolveSocketDrop(..., opts: { magnet?: boolean; cssPerWorld?: number })` replaces `exactBoard`. Magnet-off accepts when `d * scale <= L20_EXACT_CSS + EXACT_EPSILON_CSS`; `EXACT_EPSILON_CSS = 1e-4`; scale falls back to 0.8; the 12-board-px floor of `exactRadiusBoard` is kept (`d <= EXACT_MIN_BOARD` is also accepted). `EXACT_EPSILON_BOARD` is removed. Keep `exactRadiusBoard` only if still used.

- [ ] **Red:** in `workshop-features.magnet.test.ts` replace the identity `viaCss` with a helper that does the scene's round trip: board point → integer CSS px `Math.round(board * s)` offset by a camera origin → back via `/ s` (the shape of `getWorldPoint`), and assert (scales 0.5762, 1, 0.6406): a point at 24 CSS px + 1e-5 CSS px (board distance `(24 + 1e-5) / s`) is accepted; 24.5 CSS px is `too-far`; 24.01 CSS px is `too-far`; with epsilon 0 the QA case (`41.65220409580007` vs `41.652204095800066`) would fail, so keep that case too. Retitle `[AC-04]` as today. Run it: the 24.01 and 24.5 CSS cases must go red against the 0.5 board-px epsilon at scale 1 (0.5 CSS px) — if 24.5 passes today, assert it explicitly at scale 1.
- [ ] **Green:** implement the CSS-space comparison; pass `cssPerWorld: this.touchScale` from the scene; update every other caller/test of `exactBoard`.
- [ ] Verify: `npx vitest run tests/unit/workshop-features.magnet.test.ts tests/unit/workshop-l20.sockets.test.ts`, then the full local checks. Commit `fix(workshop): magnet-off radius compared in CSS px (review #1)`.

### Task 2: Load-time def validation, kinds, goal-order doc (Grok #3, nit)

**Files:** Create `engine/loadDef.ts`. Modify `engine/levelDef.ts`, `levels/index.ts`, `levels/l20.ts` (comment), `parts/lever.ts` comment if needed, `docs/workshop-level-authoring.md`, tests `tests/unit/workshop-engine.schema.test.ts`.

**Interfaces:**
- Produces: `validateLevelDef(def: LevelDef, deps?: LevelDefDeps): LevelDef` — runs `parseLevelDef` with the real registries (hooks, VO keys, art ids; the same deps the real-def test builds today), then for every `build` part and `start.part`: `partFactory(kind)` must exist and `factory.params.parse(params)` must succeed, else throws naming `LevelDef <id>` and the part id. `levels/index.ts` builds `LEVELS` through it at module load.
- `partKind` loses `'domino'` and `'bell'` (no factory; `dominoRow` and `def.sensors` are the real paths). Check no def, test or doc names them.

- [ ] **Red:** schema tests: (a) a def whose part `kind` has no factory (use `setPartFactory(kind, undefined)` via the T10 helper, or a temporary kind) throws at `validateLevelDef`; (b) a def with params failing the factory's zod (e.g. `dominoRow` without `insertAt`) throws naming the part; (c) `partKind.options` contains neither `domino` nor `bell`; (d) importing `levels/index` yields validated defs (spy: `validateLevelDef` called once per entry — use `vi.resetModules` + `vi.doMock`); (e) every `partKind` option has a factory except none (a registry-completeness check, so a kind can never ship without one). Run: red.
- [ ] **Green:** implement `loadDef.ts`, trim `partKind`, wire `levels/index.ts`. Watch for import cycles (`levelDef.ts` must not import `parts`; `loadDef.ts` may).
- [ ] Document the goal-order contract (nit): in `levelDef.ts` on `sensors`, and in `docs/workshop-level-authoring.md`: "a goal sensor's `requires` are evaluated against events already emitted, in sensor order: list a required bell BEFORE the goal sensor (L20 lists coco before morning)". Add a world test pinning it: reordering the two sensors in a test def changes the goal emission (documents the load-bearing order).
- [ ] Verify (golden test included) and commit `fix(workshop): validate every LEVELS entry at load; drop kinds without a factory (review #3)`.

### Task 3: World teardown, bounded trajectory cache, shutdown tests (Grok #4, #8, nit)

**Files:** Modify `engine/world.ts`, `engine/trajectory.ts`, `WorkshopScene.ts`. Tests: `tests/unit/workshop-engine.world.test.ts`, `tests/unit/workshop-engine.isolation.test.ts` (or `trajectory` tests), `tests/unit/workshop-engine.scene.test.ts`, `tests/unit/workshop-l20.shutdown.test.ts`.

**Interfaces:**
- Produces: `WorkshopWorld.destroy(): void` — idempotent; `Events.off(engine, 'collisionStart', listener)` (keep the listener in a field), `Composite.clear(engine.world, false)`, `Engine.clear(engine)`; after it `step()` returns false and does nothing. `MAX_TRAJECTORY_CACHE = 64` in `trajectory.ts`, LRU eviction (a hit moves the entry to the newest slot); `trajectoryFor` destroys its preview world when done.

- [ ] **Red (world):** after `destroy()` a body-pair collision no longer reaches a part's `onCollision` (spy factory via the T10 helper), `Events` listener count for `collisionStart` is 0, a second `destroy()` is a no-op, `step()` after destroy returns false. **Red (cache):** 70 distinct placements keep the cache at ≤ 64; the least-recently-used key is the one evicted (hit key 0 after filling, then add more: key 0 survives); `clearTrajectoryCache()` empties it. **Red (scene, static source scan like the existing shutdown tests, but over the whole workshop folder):** the SHUTDOWN handler calls `clearTrajectoryCache()`, `this.world?.destroy()` and `flipHandle.destroy()`; `onPlay` calls `this.world?.destroy()` before `this.world = new WorkshopWorld`; `onFail` and `create()` destroy the old world too. The scan must also accept `scene.input.on/off` pairs (the `rotateHandleView` path), not only `this.input`, and must pair `on`/`off` per file+object (no cross-file pairing of a subclass `on` with a base `off`). Run: red.
- [ ] **Green:** implement; call `destroy()` wherever `this.world` is nulled or replaced (create, onPlay, onFail's delayed reset, SHUTDOWN).
- [ ] Verify (golden + sim50 + e2e `workshop-l20`), commit `fix(workshop): world teardown, bounded trajectory cache (review #4, #8)`.

### Task 4: A rules gap never wedges the scene (Grok #9)

**Files:** Modify `engine/rules.ts`, `engine/world.ts`, `WorkshopScene.ts`. Tests: `workshop-engine.rules.test.ts`, `workshop-engine.world.test.ts`, `workshop-engine.scene.test.ts`.

**Interfaces:**
- Produces: `evaluateRunSafe(def, events, placement, onGap?: (message: string) => void): { result: 'win' | 'fail'; reason: string }` — on a fail-rule gap it calls `onGap`, logs `console.error` once, and returns `{ result: 'fail', reason: def.failReasons[def.failReasons.length - 1].reason }`. `evaluateRun`/`evaluateFail` keep throwing (the sim and def tests want the throw). `WorkshopWorld.finish()` uses the safe variant, so `run.state === 'ended'` always comes with a result; `simulate` keeps the strict one.
- Scene: `update()` surfaces `ended` even if state flips mid-loop (check `run.state === 'ended'` after the step loop, not only in the early-return guard), and `onRunEnd` never throws (wrapped: on error it still sets phase to `build` and re-enables Play).

- [ ] **Red:** (a) `evaluateRunSafe` on a def with no unconditional last rule and a non-matching state returns the last rule's reason and calls `onGap`; (b) a `WorkshopWorld` for such a def ends with `result: 'fail'` and no throw; (c) `simulate` of the same def still throws; (d) scene test (source scan or fake-scene unit): `update` handles `ended` after the loop. Run: red.
- [ ] **Green:** implement. Verify, commit `fix(workshop): fail-rule gap logs and falls back on the live path (review #9)`.

### Task 5: Per-instance event ids (Grok #6)

**Files:** Modify `parts/spring.ts`, `parts/pulley.ts`, `parts/tippingTray.ts`, `engine/levelDef.ts`, `tests/unit/workshop-engine.partsB.test.ts`, `docs/workshop-level-authoring.md`.

**Interfaces:**
- Produces: two-segment event ids that the event-pattern regex and the last-segment glob support: `spring` → `bounce:<inst.id>`, `pulley` → `lift:<inst.id>`, `tippingTray` → `tipped:<inst.id>`. Each takes an optional `params.event` string that overrides the full id (so a level can name it). L20 uses none of the three, so no L20 event changes.
- A part `id` used by these three kinds must match `/^[A-Za-z0-9-]+$/` (the event-pattern segment charset); enforce in `parseLevelDef` for those kinds only (L20's ids are unaffected).

- [ ] **Red:** update the partsB tests that assert `'bounce'`, `'pulley:lift'`, `'tray:tipped'` to the new ids, and add: two springs in one world emit `bounce:a` and `bounce:b` separately; a `winWhen` naming `bounce:a` is not satisfied by spring b; `params.event` overrides; an instance id with `_` or `.` on these kinds fails `parseLevelDef`. The tipping tray reads the pulley's `liftedAt` through `handle()`, not through the event id — assert that still works. Run: red.
- [ ] **Green:** implement; update the authoring guide's event table. Verify; commit `fix(workshop): per-instance event ids for spring, pulley, tray (review #6)`.

### Task 6: Pulley busy keep-alive (Grok #7)

**Files:** Modify `engine/partTypes.ts`, `engine/world.ts`, `parts/pulley.ts`, `tests/unit/workshop-engine.partsB.test.ts`, `tests/unit/workshop-engine.world.test.ts`.

**Interfaces:**
- Produces: `PartHandle.busy?(): boolean`. World phase (e): the bodies count as moving, and the rest counter resets to 0, while any handle's `busy()` is true. Pulley `busy()` is true from the catch (`startStep !== null`) until the lift event fired or no lift is possible (`liftedAt !== null` or `liftSteps === null` after the catch). Run end by timeout still applies.

- [ ] **Red:** (a) world test with a stub part whose `busy()` returns true for 200 steps: the run does not end by rest until it returns false; (b) pulley test: a heavy ball that settles in the bucket well before `hit + liftSteps` (build a def with a bucket that holds the ball at rest; assert today the run ends first and `lift` is missing, i.e. the red) now emits the lift event, at the same step as the sim formula `hit + round(T/TS*60)`; (c) a light ball (no lift) does not hold the run open. Run: red.
- [ ] **Green:** implement. Remove the "LIMITATION" paragraph in `pulley.ts` and replace with the keep-alive description. Goldens unaffected (L20 has no pulley, no `busy`). Verify; commit `fix(workshop): busy() keep-alive so a settled ball does not end a pulley run (review #7)`.

### Task 7: Flip handle per part, flip tween, Bip variant, ramp orientation (Grok #5, nit)

**Files:** Modify `WorkshopScene.ts`, `levels/l20.hooks.ts`. Tests: `workshop-engine.scene.test.ts` (+ a pure helper test), `workshop-l20.hints.test.ts` (orientation), e2e `workshop-features.spec.ts` unchanged.

**Interfaces:**
- Produces (pure, in `engine/placement/sockets.ts` or a new `engine/placement/facing.ts`): `facingOf(def: { boardScaleX?: number }, flipped: boolean): number` = fixed `boardScaleX` else `flipped ? -1 : 1`; the scene's `boardScaleX(part)` delegates to it.
- Scene: the flip handle is bound to the placed flippable part under the pointer (pointer-down on a placed `flip: 'tap'` part selects it as the handle's owner; the existing single-part behaviour is the same when only one exists); `flipPlaced` tweens `scaleX` to `facingOf(...)` after toggling; `bipPlace` sets `part.flipped = (next.variant === variants[1])` instead of forcing `false`, then `place()` uses the facing.
- `l20.hooks.ts` `toL20`: orientation `'down-left'` passes through for `variant === 'down-left'`, `'down-right'` for `'down-right'`, anything else `'upright'`.

- [ ] **Red:** (a) `facingOf` cases: fixed -1 ignores flip; flipped → -1; unflipped → 1; (b) a part with `boardScaleX: -1` and `flip: 'tap'` toggles `flipped` and the tween target is `-1` both ways (fake-scene unit with a recording `tweens.add`); (c) two flippable parts: the handle layout follows the pointed part (unit over the selection function); (d) `bipPlace` with `variant: 'down-left'` ends with `flipped === true` and facing -1; (e) `toL20` orientation for `down-left` and `undefined`. Run: red.
- [ ] **Green:** implement. Run `workshop-features.spec.ts` (flip e2e) — must pass unedited. Commit `fix(workshop): flip handle per part, tween to board facing, Bip variant (review #5)`.

### Task 8: Honour `placement.mode: 'free'` (Grok #2)

**Files:** Create `engine/placement/free.ts`. Modify `WorkshopScene.ts`, `engine/levelDef.ts` (doc), tests `workshop-engine.scene.test.ts`, new `workshop-engine.free.test.ts`.

**Interfaces:**
- Produces: `resolveDrop` seam in the scene: `protected resolveDrop(part, at, occupied): SocketDrop` — mode `'sockets'` → `resolveSocketDrop` (unchanged call); mode `'free'` → `resolveFreeDropForDef` from `engine/placement/free.ts`, an adapter over `freePlacement/magnet.ts resolveFreeDrop` and `freePlacement/legality.ts` (bounds, fixtures, bells, keep-outs, other parts) that returns the same `SocketDrop` union (`accepted` with the landing `x,y`, or `too-far` / `occupied` for an illegal spot). In `free` mode the scene never calls `resolveSocketDrop`.
- **Scope decision (flag it in the PR):** `Placement` is keyed by socket id, so a free position cannot enter the world yet. P1.1 delivers the seam, the adapter and the guarantee that `sockets` logic is not used for `free`; each free part is registered as a `free`-type socket (`type: 'free'` defs, one per tray part count) so `Placement` still works for the first free-mode pack (`socket.at` = landing point). The L20-as-free (PR-B) pack owns anything more. Read `freePlacement/magnet.ts` and `l1Board.ts` first and adapt, do not reinvent.

- [ ] **Red:** (a) with a def whose `placement.mode = 'free'` the scene's drop path never calls `resolveSocketDrop` (spy via `vi.mock`) and does call the free resolver; (b) the adapter returns accepted inside `BOUNDS` on an empty spot and rejects an overlap with a fixture / another part / a bell keep-out; (c) `mode: 'sockets'` still calls `resolveSocketDrop` with the same arguments as before (L20 unchanged). Run: red.
- [ ] **Green:** implement. Verify; commit `feat(workshop): scene honours placement.mode free through a resolver seam (review #2)`.

### Task 9: Loader library skip and alias wiring (Gemini)

**Files:** Modify `eggAssetLoader.ts`, `assets.ts`, `workshop/WorkshopScene.ts` (art id resolution), tests `workshop-engine.art.test.ts` (+ a loader unit test).

**Interfaces:**
- Produces: `loadEggAssets(scene, base, done, ids?)` skips every id of `workshopLibraryManifest()` in the default (no `ids`) queue, like `SHELL`/`WORKSHOP` (a library id loads only when listed in `ids`). `ids` may hold aliases: each is resolved with `resolveAssetId` and loaded under the **canonical** texture key; the scene resolves def art ids through `resolveAssetId` before `textures.exists`/`add.image`, so an alias and its canonical id share one texture. `assetUrl(alias)` equals `assetUrl(canonical)`.

- [ ] **Red:** with an injected library manifest (a fixture `{ 'prop-test': { kind:'art', path:..., aliases: ['prop-test-alias'] } }` via `vi.mock` of `workshopLibraryManifest`) assert: the default queue omits `prop-test`; `ids: ['prop-test-alias']` queues exactly one load keyed by the canonical id; an unknown alias throws a clear error; the real (empty) library changes nothing (queue for the real manifest is identical before and after). Run: red.
- [ ] **Green:** implement. Verify (art tests, `workshop-l20` e2e); commit `feat(workshop): loader skips library art by default and resolves aliases`.

### Task 10: `setPartFactory` restore guard (nit)

**Files:** Create `tests/unit/helpers/partFactoryGuard.ts`. Modify every test using `setPartFactory`. New `tests/unit/workshop-engine.partFactoryGuard.test.ts`.

**Interfaces:**
- Produces: `usePartFactory(kind, factory | undefined): void` — calls `setPartFactory`, stores the returned restore, and registers `afterEach` once to run every pending restore (reverse order). Raw `setPartFactory(` calls are forbidden in tests outside the helper and its own test.
- Also: `snapshotPartFactories()`/`expectPartFactoriesRestored()` — the guard test asserts `PART_FACTORIES` equals its pre-test snapshot after a test used the helper.

- [ ] **Red:** guard test (a) after a test body that used `usePartFactory`, the next test sees the original factory; (b) a source scan fails on a raw `setPartFactory(` in `tests/**` other than the helper. Run: red (the scan fails on the existing raw calls).
- [ ] **Green:** migrate existing tests to the helper; commit `test(workshop): enforce part-factory restore through a helper (review nit)`.
- Order note: T2 and T3 tests need this helper; if T10 is not done yet, they use `setPartFactory` with an explicit `try/finally` restore and T10 migrates them.

### Task 11 (OPTIONAL, NOT STARTED, do not implement): ramp rotate handle — option A

Gated on a later message from Maor saying he picked A. **Do not start it.** Sketch for the day: a round rotate handle of 48+ CSS px on every ramp that toggles between the two facings with a rotation tween (not a scale flip), replacing the L20 flip handle; no new physics states (a ramp still has exactly its two variants); `workshop-features` e2e flip journey updated to the new handle; `data-testid`/hook changes listed in the spec first.

### Task 12: Verify, review, PR

- [ ] Delete the **Progress (engine P1.1)** section from `CLAUDE.md` at the end, before marking ready; put the durable notes in `docs/specs/workshop-engine.progress.md` (append a P1.1 section: tasks, commits, gotchas).
- [ ] superpowers:verification-before-completion: run the full local gate (unit, tsc, build, check:ac, sim50, goldens, full Playwright `--workers=2`) and read the output.
- [ ] superpowers:requesting-code-review: a review subagent on the whole diff vs `c5d0e4f`; fix valid findings test-first; list them in the PR body.
- [ ] PR body (English): what changed per Grok item, how to test, tests run, deviations (T8 scope), open questions for Maor (ramp option A/B). `gh pr ready` only when CI is green on the head SHA (wait < 10 min per check; on one e2e failure `gh run rerun --failed` once, then investigate). Do not merge.

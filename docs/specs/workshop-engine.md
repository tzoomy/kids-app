# `workshop-engine` — shared Workshop engine (P1: world, scene, VO and art registries; L20 migrated)

Status: **approved** (Maor approved the design `workshop-v5-notes/engine/design.md` and the plan `docs/plans/engine-p1.md`, 2026-12-01).
Pass in progress: **1** (read by `npm run check:ac`).

## Summary

An engineering spec with no new child-facing behaviour. Adding a Workshop level becomes one level-def file plus art and VO keys: a Phaser-free `WorkshopWorld` (shared Matter config, material table, part library ported from the notes sim), a zod `LevelDef`, a generic `WorkshopScene`, a shared VO registry with a voice-chain player, and additive art-registry fields. L20 is the only playable level and is migrated onto it with **no behaviour change**, proved by goldens recorded at `fc03542` before any refactor. `WorkshopL20Scene` stays a thin subclass (same scene key, routes, read hook).

## Learning goals

- **Age 2:** none (the Workshop is the age-5 track's world).
- **Age 5:** unchanged from `workshop-l20`.

## World and why

- **World:** the Workshop. **Why:** so L2–L19 and the bonus levels are data, not 20 copies of world, scene and voice code (design §1).

## Mechanic

Unchanged from `docs/specs/workshop-l20.md`; its ACs must stay green. The engine contract is the design's §4.1 step contract and §6 physics layer: construction in def order, jitter drawn only for entries that exist, settle, release, per-step phases, rest and timeout, win and fail rules from the def.

Out of scope: any new playable level, L1 migration (P2), new parent UI, new child-facing copy, recorded EN voice.

## Difficulty curve and leisure

Unchanged (`workshop-l20.md`).

## Player journey from the map

Unchanged. Handles used: `getBuildingHit('workshop')` hooks and the L20 `data-testid`s of `workshop-l20.md`; the read hook `getMysteryEggInfo()` keeps its shape. **No new hook or handle** is added by this spec.

## Acceptance criteria

Rows are added by the task that writes the test (`docs/plans/engine-p1.md`); every row below has a non-skipped `[AC-xx]` test in `tests/unit/workshop-engine.*.test.ts`.

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | `levelDef` accepts a valid def and rejects an unknown socket in `build`, an unknown hook id, an unknown VO key, an unknown art id, a `markerBand` that differs from `markers.ts`, and a solution that uses a socket with a part it does not accept | 1 | unit | @single-orientation | (none) |
| AC-02 | The material table and the part factories construct bodies with the exact lib4/core parameters (density, never a computed mass), as listed in the design's material table | 1 | unit | @single-orientation | (none) |
| AC-03 | `WorkshopWorld(l20Def, placementFrom(config))` equals the L20 golden recorded at fc03542 (by the former `L20World`): events and run exact, positions within 0.01 px, for every official placement without jitter and for seeded runs 1–5 | 1 | unit | @single-orientation | none |
| AC-04 | The L20 sim50 table (seeds 1–50, jitter 2, ten rows) equals the fc03542 golden row by row from the engine's `simulate(Matter, l20Def, placementFrom(config))` (wins, reasons and per-seed win steps) | 1 | unit | @single-orientation | none |
| AC-05 | Batch-B factories behave as in the notes sim: spring reflects with e 0.95 and look-ahead v·TS; balloon net upward acceleration = lift·g, and `held` pins it on a support (in mid-air the sim's `setPosition(b, b.position)` is a no-op, so it sinks ~g·dt² = 0.43 px/step); pulley time = atwood/TS·60, none for mB ≤ mL; peg collides only with the tray; basket counts balls only | 1 | unit | @single-orientation | none |
| AC-06 | Win and fail rules: glob patterns match only the last segment; order constraints use first-occurrence steps with `<` and `<=`; the first matching fail reason wins; the goal event is emitted only when its `requires` already happened; `simulate` rejects a placement naming an undeclared socket | 1 | unit | @single-orientation | none |
| AC-07 | VO registry: every delivered slot resolves to a `vo` manifest entry of the same lang; EN `requested` is allowed; moustache/bruno/grandpere lines must be `temp: true`; a slot swap changes the clip without code changes; `play()` resolves keys, uses the speed's voice rate, and stops on an epoch bump | 1 | unit | @single-orientation | none |
| AC-08 | Art registry: library ids match the vocabulary regex; aliases resolve and never collide; the pinned manifests keep their exact id sets; every `bg-*` id is 1x | 1 | unit | @single-orientation | none |
| AC-09 | A trajectory preview world built and stepped during a live run does not change the live run's events (the global resolver pin is restored) | 1 | unit | @single-orientation | none |
| AC-10 | A WorkshopWorld is built fresh per Play (two worlds from the same def and placement give identical events); the generic `WorkshopScene` builds it in the Play handler (never in `create`), cancels the voice player on SHUTDOWN and removes every input listener it registers | 1 | unit | @single-orientation | none |
| AC-11 | The L20 ball trajectory from the engine's `trajectoryFor(Matter, l20Def, placementFrom(config))` equals the fc03542 golden within 0.1 px | 1 | unit | @single-orientation | none |
| AC-12 | Every `LEVELS` entry is validated at module load (`validateLevelDef`, `engine/loadDef.ts`): an unknown kind or factory, factory params, hook, VO key or art id fails at import; `partKind` has no kind without a factory; the sensors-order contract (`goal.requires` sees only events already emitted, in sensor order) is pinned by a world test | 1 | unit | @single-orientation | none |
| AC-13 | A `WorkshopWorld` is torn down when it is dropped: `destroy()` is idempotent, takes the `collisionStart` listener off the engine and clears its bodies and pair state, and `step()` / `release()` do nothing afterwards; `trajectoryFor` destroys its preview world and keeps at most `MAX_TRAJECTORY_CACHE` (64) paths, evicting the least recently used (a hit refreshes its key); the generic `WorkshopScene` destroys the old world at `create`, Play and the failure reset, and its SHUTDOWN destroys the world, clears the trajectory cache and destroys the flip handle; every `input.on` of the workshop code (`this.input` and the `scene.input` views) has an `input.off` in the same file | 1 | unit | @single-orientation | none |
| AC-14 | A rules gap on the live path never wedges the scene: `evaluateRunSafe` (`engine/rules.ts`) logs one `console.error`, calls the optional `onGap` and falls back to the LAST `failReasons` rule when no fail rule matches; `WorkshopWorld.finish()` uses it, so `run.state === 'ended'` always comes with a result; `simulate` (option `strictRules`) and `evaluateRun` stay strict and throw; the scene's `update()` hands an `ended` world to `onRunEnd` even when the step loop ended it, and `onRunEnd` never throws (on error it logs, destroys the world and returns to `build` with Play enabled). L20's last fail rule is unconditional, so L20 results and the goldens are unchanged | 1 | unit | @single-orientation | none |
| AC-15 | Per-instance event ids: `spring` emits `bounce:<instance id>`, `pulley` `lift:<instance id>`, `tippingTray` `tipped:<instance id>` (two springs in one world do not share an event, and a `winWhen` naming `bounce:a` is not met by spring `b`); each takes an optional `params.event` (a valid literal event id) that replaces the whole id; `parseLevelDef` (so `validateLevelDef` too) rejects a build or start part of those kinds whose id is not `[A-Za-z0-9-]+`; the tray still reads the pulley's `liftedAt` through its handle, not through the event id. L20 uses none of the three kinds | 1 | unit | @single-orientation | none |
| AC-16 | Pulley keep-alive: `PartHandle.busy?()` holds a run open. While any handle's `busy()` is true the world's rest check (phase e) counts the world as moving and resets its rest counter; `timeoutSteps` still ends the run. The pulley is busy from the catch until its `lift:<id>` event fired, or for good when no lift is possible (`liftSteps === null`); so a ball that settles in the bucket before `hit + round(T/TS*60)` no longer ends the run before the lift event, and a light ball does not hold the run open. L20 has no busy part, so its results and the goldens are unchanged | 1 | unit | @single-orientation | none |
| AC-17 | Flip per part (Grok review #5): `facingOf(def, flipped)` (`engine/placement/facing.ts`) is a part's board facing, its fixed `boardScaleX` when it has one (the flip is ignored) else -1 flipped / 1 unflipped; the scene's `boardScaleX` and the flip tween (`flipPlaced`, `scaleX` -> `facingOf` after toggling) use it, so a fixed-facing flip-tap part never mirrors; the one flip handle follows the placed flippable part last pointed at or placed (`pickFlipPart`, else the first placed one; one flippable part: unchanged); Bip's placement sets `flipped` from the plan's orientation (`flippedFor`, the inverse of `variantOf`: `variants[1]` = flipped) and the ghost view mirrors the same way; L20's `toL20` passes `down-left` through as the ghost orientation (`down-right` / `down-left`, else `upright`). No new hook or handle | 1 | unit | @single-orientation | none |
| AC-18 | `placement.mode` is honoured through one scene seam (Grok review #2): `resolveDrop` calls `resolveSocketDrop` with today's arguments in `'sockets'` mode (L20 unchanged) and `resolveFreeDropForDef` (`engine/placement/free.ts`, over `freePlacement/legality.ts`) in `'free'` mode, which never calls the socket resolver. The free resolver returns the `SocketDrop` union: the first unoccupied `type: 'free'` socket that accepts the part, landing exactly at the drop (kept per socket in the scene's `freeAt`); `wrong-part` when no free socket accepts the kind, `occupied` when all are taken, `too-far` for any illegal spot (bounds, fixture, bell keep-out, keep-out zone, another placed part). `parseLevelDef` rejects a `free` def in which some tray part kind is accepted by no `type: 'free'` socket (the def id and part named); `sockets` mode is unchecked. Scope limit: the Placement-to-world path for free positions (and a slot magnet) belongs to the first free-mode level pack. Verified by: the pure adapter and load-check unit tests; the scene wiring by a static source scan with mutation proof (vitest cannot instantiate a Phaser scene), and runtime behaviour of the unchanged `sockets` mode end to end by the existing L20 e2e. No new hook or handle | 1 | unit | @single-orientation | none |

Batch-B event names packs can match (AC-05, AC-15): `bounce:<id>` (spring), `lift:<id>` (pulley), `tipped:<id>` (tippingTray), where `<id>` is the part instance id (each also takes an optional `params.event` that replaces the whole id), `release:<suffix>` (lever release target), `bell:<id>` (lever bell target: 2 segments, so `bell:ship` does not match `bell:ship:*`), `basket:<id>:<label>`, `zone:<id>:<label>`.

## Changelog

- 2026-12-01: created for P1 (engine + L20 migration). ACs are added with their tests; goldens recorded at `fc03542`.
- 2026-12-01: AC-03 text: WorkshopWorld built from the L20 LevelDef now passes the golden comparison too (Task 6). Event patterns allow capitals after the first segment (`snip:B`).
- 2026-12-01: AC-06 added (rules + `simulate`); AC-04 text extended to the engine's sim50 (Task 7).
- 2026-12-01: AC-05 added (batch-B part factories, Task 8); AC-05 `held` wording made sim-faithful and the batch-B event list added (Task 8 review).
- 2026-12-01: AC-07 added (shared VO registry, `temp` voices, voice-chain player, Task 11). Rate comes from `VOICE_RATE_BY_SPEED` / `gameSpeechRate` in `speech.ts` (design §9.4's table is superseded). The L20 def's `vo.failByReason` is `{}`: the `l20-fail-plan` hook decides failure lines.
- 2026-12-01: AC-08 added (art registry: optional `anchor`/`scale`/`aliases`, `workshopLibraryAssets.json` with the design 8.3 id regex, alias collision check at merge, `isOneXArt` makes every `bg-*` id 1x, Task 12).
- 2026-12-01: Task 13a: `WorkshopL20Scene` runs on the engine (WorkshopWorld per Play, engine trajectory / break point, the `l20-fail-plan` hook with ramp variants, the voice-chain player for the intro and ear lines). New generic `engine/placement/sockets.ts` (`resolveSocketDrop` with per-socket `snapRadius`, Task 7b `EXACT_EPSILON_BOARD`); `levels/l20.ts` gains `configFromPlacement`. No AC change; behaviour unchanged (existing e2e unedited).
- 2026-12-01: Task 13b: generic `WorkshopScene.ts` (sockets, tray from `def.tray`, Play / step loop, fail flow through `hooks.failPlan`, hint ladder, voice, flip handle, HUD, read-hook plumbing); `WorkshopL20Scene` is a thin subclass (same key, same `getWorkshopL20Info()` shape). `levels/l20.hooks.ts` registers `l20-win-finale` and `l20-info`; the real L20 def passes `parseLevelDef` against the hook registry, the VO registry and the art manifest. AC-10 text: the scene half (static test in `workshop-engine.scene.test.ts`). The shutdown and speed tests read `WorkshopScene.ts` (path only).
- 2026-12-01: Task 14: the L20-only modules are deleted (`l20World`, `l20Trajectory`, `l20BreakPoint`, `l20Sockets`, `l20Voice`, `l20Hints`); `l20Level.ts` moved to `levels/l20.constants.ts`, `l20Touch.ts` to `engine/placement/touch.ts`. AC-03/04/11 text: the old-code halves are gone, the engine tests compare with the unchanged fc03542 golden (the JSON is never re-recorded). `WorkshopL20Info.run`/`events` use the engine's `WorldRun`/`WorldEvent` (same JSON). Authoring guide: `docs/workshop-level-authoring.md`. Every AC-01..AC-11 has a test.
- 2026-12-01: P1.1: AC-12 added (load-time validation of every LEVELS entry, `partKind` loses `domino` and `bell`, sensors-order contract documented and pinned; Grok review #3 and the goal-order nit).
- 2026-12-01: P1.1: AC-13 added (`WorkshopWorld.destroy()`, bounded LRU trajectory cache, scene teardown at create / Play / failure reset / SHUTDOWN, workshop-wide per-file input listener pairing; Grok review #4, #8 and the shutdown-test nit).
- 2026-12-01: P1.1: AC-14 added (`evaluateRunSafe` fallback to the last fail rule on the live path, `WorldOptions.strictRules` for the sim, scene `update`/`onRunEnd` always leave a playable state; Grok review #9).
- 2026-12-01: P1.1: AC-15 added (per-instance event ids `bounce:<id>` / `lift:<id>` / `tipped:<id>` with a `params.event` override, instance-id charset check in `parseLevelDef` for those kinds; Grok review #6). Replaces the fixed `bounce`, `pulley:lift`, `tray:tipped`.
- 2026-12-01: P1.1: AC-16 added (`PartHandle.busy?()` keep-alive in the world's rest check; the pulley is busy from the catch until the lift event; Grok review #7). Replaces the pulley-vs-run-end limitation.
- 2026-12-01: P1.1: AC-17 added (`facingOf` / `pickFlipPart` in `engine/placement/facing.ts`, `flippedFor` in `sockets.ts`; the flip handle follows the pointed placed part, the flip tween goes to the board facing, Bip and the ghost honour the plan's orientation, `toL20` passes `down-left`; Grok review #5 and the ramp-orientation nit).
- 2026-12-01: P1.1: AC-18 added (scene `resolveDrop` seam, `engine/placement/free.ts` adapter over the free-placement legality; `sockets` mode unchanged, `free` mode never calls `resolveSocketDrop`; Grok review #2). Placement-to-world for free positions is left to the first free-mode pack.
- 2026-12-01: P1.1: AC-18 follow-up: `parseLevelDef` cross-check that a `free` def has a `free` socket accepting every tray part kind (review of Task 8).

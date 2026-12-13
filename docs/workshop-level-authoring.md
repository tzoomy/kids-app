# Workshop level authoring

How to add a Workshop (Mystery Egg) level on the shared engine. Spec: [`docs/specs/workshop-engine.md`](specs/workshop-engine.md).
Reference levels: L2-L4 (`src/content/workshop-levels/l02.json`-`l04.json`). All paths below are under `src/games/mysteryEgg/workshop/` unless they start with `src/`, `tests/` or `docs/`.

## 1. The level config

- Every Workshop level is a JSON level config, `src/content/workshop-levels/l<NN>.json` (NN = the level id, two digits), in the parsed `LevelDef` shape (zod, `engine/levelDef.ts`). Nothing else registers it: `levels/index.ts` globs the folder, parses and validates every config at load (`validateLevelDef`, below) and checks that the file number matches `id`. The level is then a progression level (`workshopLevels.ts`), a `?level=N` / `#/workshop/N` preview (`src/game/previewRoute.ts`) and a scene, `WorkshopL<n>Scene`: one `WorkshopLevelScene` instance per config, added by `createGame`.
- **Level ids 1-30** (`levelDef.id` is zod `min(1).max(30)`).
- **Markers come from the config.** `markerBand` (`early` | `advanced`) is the source of truth: `early` shows the slot / socket markers from the first frame, `advanced` only from the 2nd failed attempt (the parent switch shows them everywhere). Authoring rule: `early` for L1-L12, `advanced` for L13-L30 (`freePlacement/markers.ts` `markerBandForLevel(n)`, a default only). `advanced` is only for `placement.mode: 'free'` levels: in `sockets` mode a part can rest only on a socket, so hidden markers leave the child nothing to find and every drop springs back to the tray (unit-tested; L13 had this until 2026-12-09). A config that departs from the rule is not rejected.
- Load checks of `levels/index.ts` on top of `validateLevelDef`: the file number equals `id`, no two configs share an id, `hooks.failPlan` is set (the schema keeps it optional for engine test defs), and `decor.scene` parses (`levelSceneConfig`), so a bad config fails at import, not at boot.
- Scene-only settings live in `decor.scene` (zod `levelScene.ts`): the sleeper (`who` from `SLEEPERS`, position, scale; the level's speaking character is whoever the config names), the tray (one `TrayPartDef` view per tray part: art, home, size, `startFlipped`), the start object's art (`START_ARTS`), the release sound (`RELEASE_SFX`), the optional reward prop flown to Bip on a win (L3: `prop-whisk`), the board poses of placed parts (L4: the plank at 90°, the decoy ramp at the sim pose) and `placeholder: true` for a level whose real design is still to come (L1 until the Band 1 doc).
- **Extending the scene lists** (`levelScene.ts`): a new sleeper is one `SLEEPERS` entry plus its art (`char-<who>-asleep|stir|awake`, `bg-<who>-fg`) and VO lines; it must be in the VO registry's cast (`voice/voRegistry.ts` `character`; tsc fails otherwise). A new start object is one `START_ARTS` entry plus its scale row in `WorkshopLevelScene.ts` `START_VIEW_SCALE` (tsc enforces the row). A new release sound is one `RELEASE_SFX` entry (an id `playEggSfx` plays).
- Art comes from the art manifest only (image-model art: existing library art or a WebP slot Gemini fills); never code-drawn shapes. `validateLevelDef` rejects an art id that is not in the manifest.
- After the last level the hub opens the end screen (`WorkshopFinishedScene`); adding `l05.json` moves it one level later with no code change.
- The historic L20 def (`tests/unit/fixtures/workshop-l20/`) is an engine test fixture now, not a level: the engine goldens, rules and hint tests still run on its geometry.
- Level-specific code (fail plan, win cinematic, read-hook adapter) goes in `levels/lXX.hooks.ts`, which registers its hook ids (`engine/hooks/registry.ts` `register(id, module)`). A scene subclass must import its hooks module: the `WorkshopScene` constructor throws when a hook named by the def is not registered.
- `parseLevelDef(def, { hooks, voKeys, artIds })` runs the load cross-checks on top of the schema:
  - every `build` part `socket` is declared in `placement.sockets`;
  - every `hooks.*` id (`failPlan`, `onWin`, `info`, `nextNeeded`) is registered;
  - every VO key in `vo.intro / help / ear / win / failByReason` is in the VO registry;
  - every art id in `art.bg / art.extras` is in the art manifest;
  - every `solutions` / `wrongRows` placement names declared sockets with a part they accept.
  `levels/index.ts` builds `LEVELS` through `validateLevelDef(def)` (`engine/loadDef.ts`) at module load, with the real registries. On top of the list above it checks that every `build` part and `start.part` has a registered factory (`parts/index.ts`) and that the factory's zod accepts its `params`; any failure throws at import, naming `LevelDef <id>` and the part id. If the level names new hook ids, import its hooks module in `levels/index.ts` before the configs are loaded so the ids are registered. A new `l<NN>.json` is picked up by the glob automatically (no `DEFS` edit); importing `levels/index.ts` validates every entry (AC-12). `partKind` lists only kinds that have a factory (the dominoes are `dominoRow`, the bells are `def.sensors`).
- **Sensor order is a contract.** `def.sensors` are evaluated in list order each step, and `goal.requires` is checked against the events already emitted at that moment. List a required bell BEFORE the goal sensor (L20 lists `coco` before `morning`): with the order swapped, a goal whose requirement rings on the same step is not emitted (pinned by the world test in `tests/unit/workshop-engine.world.test.ts`).

## 2. Build list: order is physics

- Copy geometry from the notes sim `sim/levels.cjs` `X.LXX` **in sim creation order**. Jitter draws, `Composite` order and the per-step observer order all follow `build`, so a reordered list is a different world. Live overrides (e.g. L1's slot at (440, 430), L20's fixed domino 710 instead of 700) win over the notes and must be cited in a comment.
- The L20 lesson: design §5.1 said the domino row is built in ascending x. The live world builds `400, 540, <placed slots ascending>, 710, 780, 860, 940`. `dominoRow` therefore takes a required `insertAt` (L20: `2`); with the wrong value every jittered golden row drifts.
- Jitter (`opts.jitter`, default `run.jitterDefault`) draws one value per jittered field, in build order, only for parts that exist: an empty socket draws nothing. Fixtures are never jittered. Inside a part the draw order is fixed by its factory (ramp: x then y; rope: anchor x only when `jitterAnchor`).
- Fixtures: `box`, `floor`, `chute`, `seg`, `rect` (static, `staticWood`).

## 3. Part kinds

Reuse a kind; a new behaviour goes into `parts/` with a parity test against the notes sim, never into the def. Params are the zod schema at the top of each factory:

| Kind | File | Notes |
| --- | --- | --- |
| `ramp` | `parts/ramp.ts` | socketed; variant `down-right` / `down-left` (mirrored) |
| `ball` | `parts/ball.ts` | the start object (`def.start`), built at release |
| `dominoRow` | `parts/dominoRow.ts` | `fixed`, `slots`, `tableTop`, required `insertAt`; emits `domino:<x>:fallen` |
| `seesaw` | `parts/seesaw.ts` | compound body pinned at the pivot; optional `hitEvent` |
| `heavyBall` | `parts/heavyBall.ts` | density from `mass`; optional `landEvent` |
| `rope` | `parts/rope.ts` | anchor to a named body; `jitterAnchor` |
| `lever` | `parts/lever.ts` | shared lever + cord; targets `snip` / `bell` / `release` |
| bell sensors | `parts/bell.ts` | not a part kind: `def.sensors`, armed at release; `bell:<id>:<label>` (list order matters, see §1) |
| batch B | `parts/{basket,zone,spring,balloon,catapult,plank,book,pulley,tippingTray}.ts` | notes-sim ports with no live level yet; event names in the engine spec (AC-05) |
| per-instance events | `spring`, `pulley`, `tippingTray` | emit `bounce:<id>`, `lift:<id>`, `tipped:<id>` (`<id>` = the part's instance id, which must match `[A-Za-z0-9-]+` for these kinds); `params.event` replaces the whole id; the tray follows the pulley through its handle, not the event (AC-15) |

Event-id gotchas for per-instance events: a glob in `winWhen` / `goal` matches every instance (`bounce:*` hits `bounce:a` and `bounce:b`), and `bounce:a*` is a PREFIX glob that also hits `bounce:a2`; give instances ids that are not prefixes of each other when a rule must tell them apart. Two parts that share a `params.event` emit the same id and collide silently (the bell-style "first occurrence" rules then see one event); `parseLevelDef` does not check this, so keep `params.event` unique per level.

Materials come from `engine/materials.ts` (density, never a computed mass).

## 4. Rules, solutions and the sim50

- `goal`, `winWhen` (`all` + `order` with `<` / `<=` on first occurrences) and `failReasons` (first match wins) are data, evaluated by `engine/rules.ts`. Event patterns allow a trailing `*` on the last segment only (`bell:coco:dom*`).
- `solutions` and `wrongRows` come from the notes results (`results-v5.1.1-ts125.txt`). Run them headless with `simulate(Matter, def, placement, { seed, jitter: 2 })` (`engine/simulate.ts`): every solution 50/50 and every wrong row 0/50 at seeds 1–50, as in `tests/unit/workshop-l20.sim50.test.ts`. `tests/unit/workshop-features.sim.test.ts` shows the same check at each game speed. Set `timeBudget` from the p95.
- Goldens: once a level is live, record a golden of its world (events, run, sampled positions) and its trajectory, and compare the engine with it on every change. L20's golden (`tests/unit/__golden__/workshop-l20.world.json`, recorded at `fc03542`) is frozen: never re-record it and never loosen its tolerances (0.01 px positions, 0.1 px trajectory).

## 5. Art

- List every art id in `art.bg` / `art.extras`. Use existing ids from the pinned manifests, or library ids from `src/content/workshopLibraryAssets.json` (80 art ids since art `000a5d0`; the L2-L4 pack uses the moustache / bruno backgrounds, sleepers and props). Library ids must match the vocabulary (`bg-<world>-<sky|back|mid|fg|light-dawn|light-day>`, `char-<who>-<pose>`, `prop-*`, `sfx-ws-*`, `vo-<he|fr|en>-*`; `assets.ts` `parseLibraryManifest`).
- Optional entry fields: `anchor`, `scale`, `aliases` (an alias never equals an existing id). Every `bg-*` id is 1x (`isOneXArt`). Placeholders are allowed.

## 6. Voice

- **French-first (Maor, 2026-12-05):** kid-facing Workshop lines are French. Each level has `vo.help` with two French help lines, then the Hebrew `ear` line on the 3rd help tap. The look line is `vo-fr-robot-regarde`. The bravo is French.
- Add the level's lines to `voice/voRegistry.ts` under logical keys; reuse shared lines first. Each slot names a `vo` manifest asset of the same language; EN slots are `{ status: 'requested' }` until recorded.
- `temp` is optional on a registry line and on a manifest entry; nothing requires it (character voices are final). New `vo-*` clips go in `src/content/workshopVoiceAssets.json` (107 clips since VO `cc03df5`; ids `vo-<he|fr|en>-*`, kind `vo`; `assets.ts` `parseWorkshopVoiceManifest`), merged after the library by `allAssetsManifest()`; a duplicate id throws.
- The def names keys only (`vo.intro`, `vo.help`, `vo.ear`, `vo.win`, `vo.failByReason`). The scene plays them with `createVoiceChainPlayer` (`voice/voiceChain.ts`): each clip starts when the previous one ends, at `gameSpeechRate(speed)` (`src/games/mysteryEgg/speech.ts`: 1.0 slow, 1.2 normal and fast). Never pass a literal rate.

## 7. Hints

- `hints.ladder` picks the fail plan, and `hooks.failPlan` must name the matching hook (`levels/index.ts` throws at load otherwise; the generic scene builds that hook's input in `WorkshopLevelScene.failInput`):
  - `short-2` + `pack-fail-plan` (Bands 1-2, `levels/pack.hooks.ts`): 1st failure the hint line, 2nd+ glow + ghost of the next needed part (see §11).
  - `full-6` + `full6-fail-plan` (Bands 3-5, `levels/full6.hooks.ts`): rungs follow the failed-run count (`engine/hints.ts` `rungFor`): 1 the reason's lines (`vo.failByReason[reason]`), else the hint line (`vo.ear`); 2 the hint line; 3 the next needed socket glows (`vo-fr-robot-regarde` + Bip's breathe once); 4 + the dotted trajectory (`RUNG_TRAJECTORY`, a beep, no line); 5 + a ghost of the next needed part (`RUNG_GHOST`, `vo-fr-robot-regarde`); 6 Bip places ONE part, the next needed (`RUNG_BIP`, `vo-fr-robot-aide`). **Bip never places the last part**: when placing it would leave nothing wrong or missing, or Bip already placed one in this visit, rung 6 stays on the ghost + glow, so the child always finishes. The break-point marker shows after every failed run when `hints.breakPoint` names a resolver (as in L20).

  ```json
  "hints": { "ladder": "full-6", "glowOrder": ["R1", "P1"], "breakPoint": { "resolver": "<a BREAK_RESOLVERS id>", "params": {} } },
  "hooks": { "failPlan": "full6-fail-plan" },
  "vo": { "help": ["<fr help 1>", "<fr help 2>"], "ear": "<hebrew hint key, 3rd help tap>", "failByReason": { "no-goal": ["<optional reason hint key>"] } }
  ```

- `hints.glowOrder`: socket ids or socket types (a group, e.g. `strip`), in the order the chain needs them, walked by `nextNeeded`. **Next needed** = the first entry that is not yet correctly filled (part and variant of a solution), computed from the parts of THIS failure, so on a multi-part level the glow / ghost / Bip move to the second socket once the first part sits right, and back to the first if it is moved away or turned. A part whose facing is fixed (tray `flip` other than `tap`) is only chosen when it already faces right. List **every** socket the solution fills: "the last part" is judged against glowOrder, so a socket missing from it is invisible to the ladder. An entry no solution fills is skipped (it no longer throws), but at least one entry must have a solution. A level whose next part cannot be derived this way registers a `nextNeeded` hook.
- `hints.breakPoint`: a resolver from `engine/breakPoint.ts` `BREAK_RESOLVERS` with params. Today only `ramp-then-domino-row` (the old L20 machine) exists; a Band 3-5 level that wants the marker adds a resolver for its own chain. Without `breakPoint` there is no marker.
- No level-specific lines in the ladder: every line comes from the config's VO keys or the shared lines above.

## 8. Tests and e2e

- Spec ACs go in `docs/specs/workshop-<pack>.md` with `[AC-xx]` test titles; keep `npm run check:ac` green.
- E2e (`docs/PROCESS.md` §4): enter from the map with `getBuildingHit(<id>)` and real taps, never `goToScreen`. Hooks only seed or read state. One parametrized solution path per level (boot, place, Play, win); add extra e2e only for a new cinematic. Use a speech spy for voice.

## 9. Known limitations (P1)

- **Pulley vs run end (fixed, AC-16):** a part may expose `busy()`; the world treats it as motion for the rest check, and the pulley is busy from the catch until its `lift:<id>` event. `timeoutSteps` still ends a busy run. The sim's `simulate` runs the same world, so it agrees; a pack with a new timer-style part should add `busy()` the same way.
- **Held balloon in mid-air:** `held` pins a balloon only on a support. In mid-air the sim's `setPosition(b, b.position)` is a no-op, so it sinks about 0.43 px per step.
- **`staticWood` friction:** Matter's `Body.setStatic` forces friction 1 on every static body, so the table's 0.05 never applies. L20 is certified with this behaviour; do not "fix" it in one level.
- **Art loader (AC-19):** a pack adds its files and entries to `src/content/workshopLibraryAssets.json`, then lists the ids (aliases allowed) in `def.art` and in its scene's `artIds()`. `loadEggAssets` skips every library id by default and loads one only when it is in `ids`; an alias loads once under its canonical key and `eggArt` / the sprite helpers resolve the key, so alias and id share one texture. An unknown id in `ids` throws.
- **`placement.mode: 'free'` (AC-18, partial):** the scene's `resolveDrop` seam honours the mode. `'sockets'` is `resolveSocketDrop` (L20, unchanged); `'free'` is `resolveFreeDropForDef` (`engine/placement/free.ts`), which checks bounds, fixtures, bell keep-outs, `freeKeepOuts()` zones and the other placed parts, and never calls the socket resolver. Declare one `type: 'free'` socket per tray part copy (`parseLevelDef` rejects a free def where a tray part kind has no accepting free socket); a legal drop takes the first free one and its landing point is kept in the scene's `freeAt` map (socket id -> x,y); an illegal spot returns the part (`too-far`). `syncPlacement` writes the landing as the Placement entry's `at` (AC-29; `angle` through the protected `placedAngle(part)` hook, none by default), so the world builds the part at the dropped pose; a `free` socket draws no marker. **Magnet (L2-L4 pack):** the def's typed (non-`free`) sockets are hint slots: they draw their markers, and the scene passes `{ radiusBoard: magnetRadiusBoard(touchScale), magnet: snapMagnet }` so a release within the radius snaps to the nearest accepting, free, legal slot and is registered under that slot's id (L1 has only a `free` socket, so it never snaps). Static parts (unsocketed baskets, fixed ramps) count as obstacles in free legality (`staticPartsPlaced`). A pack owns its `freeKeepOuts()` (start object, mechanism envelopes) and, when parts can turn, `placedAngle`.

- **Free rotation (AC-31, default off):** in a `placement.mode: 'free'` level a tray item may add `"rotation": { "snapAngles": [designed, ...others] }` (degrees, clockwise, absolute; the first is the angle the part arrives with, so put the designed angle first). The child turns the placed part with the rotate handle; the angle reaches the physics (`ramp`, `plankAt`, `plankFoot`, `spring`). Keep spring snap angles within about ±30° (the spring base stays axis-aligned, so larger tilts do not match the art). A part the child lifts and puts down again keeps its angle, also when it goes back to the tray; only a part Bip places starts at the arrival (designed) angle. A free socket needs no build entry of its own: the part counts as the same-kind socketed entry (typed socket), at the free pose, for the build, the fail rules, hints and Bip.
- **Shipped modes (PR #237):** every level is `placement.mode: 'free'`. **L1-L13** use the far-drop shape (engine AC-36): the magnet stays on (`placement.magnet` absent), the typed sockets are the hint slots, there is one unnamed `type: 'free'` socket per tray copy, no `rotation`, and ramps are flip-only; a drop near its own hint slot snaps (AC-39), a legal far drop stays where it was dropped. **L14-L30** set `placement.magnet: false` (no slot snap), one free socket per tray copy and `rotation: { snapAngles, free: true }` on every part (the first angle is the arrival angle; ramps use `[0]` and keep their tap flip). Every level must stay solvable at the default (arrival) angle. L30 carries `at`/`angle` poses in `solutions[0]`; on L27-L29 the free sleeper stands right of the pulley post (x about 310, the post does not move).

## 10. P2 additions (single-goal levels such as L1)

- **Free pose.** A Placement entry may carry `at: {x, y}` and `angle` (degrees, clockwise about the art centre; with `variant: 'down-left'` the polygon is mirrored first, then rotated). Today only the `ramp` factory reads them.
- **Run end.** `run.endOnGoal` ends the run at the goal event (the goal is checked right after each engine step, before bounds/rest/timeout, like the old `RunWatcher`); `run.bounds` ends it when a start-object body leaves the box; `run.endEvents` emits `run:out-of-bounds` / `run:at-rest` / `run:timeout` so `failReasons` can name them. All default off.
- **Start object order.** `start.buildBefore: '<partId>'` builds the start object before that build entry (L1: the ball before the ramp, as the old `Machine` did). A sensor with `mode: 'distance'` and `reach` compares centres and creates no Matter body.
- **Hooks.** A def may also name `hooks.intro`. The scene seams for a level with its own intro/success live in `WorkshopScene` (`startPhase`, `markReady`, `growsHitTargets`, `placedAngle`). **Win and progression are a base seam:** the generic `onWin` calls `onLevelWon()`, which records the win through the pure `applyLevelWin` (`workshop/levelWin.ts`: the optional mission and the Workshop resume level are computed in memory with `advanceAfterWin(progress, def.id)` and saved ONCE, only when something changed) and emits `level-won` with `{ level: def.id }`; a new level gets progression for free. A level that also earns a mission overrides only `missionId()` (L1: `'1.1'`); one that replaces `onWin` calls `this.onLevelWon()` itself and never saves progress on its own.

## 11. Pack additions (L2-L4, `docs/specs/workshop-l2-l4.md`)

- **One scene for every level.** `WorkshopLevelScene` (`workshop/WorkshopLevelScene.ts`) draws any level from its config: library background layers, fixtures drawn from `def.build` (so the board always matches the physics), unsocketed baskets / fixed ramps with their prop art, the sleeper, the bell and the start object; the level-specific bits come from `decor.scene`. Tray views and board poses are derived from the configs in `workshop/packLayout.ts`.
- **Progression.** Available levels = every level config (L1-L4 today). A win of the resume level advances it; a win of the last level marks the Workshop finished (`workshopLevel` = last + 1) and the hub opens the end screen. No per-level save code: the base `onWin` → `onLevelWon` → `advanceAfterWin` does it.
- **Engine seams.** Any event matching `goal.when` (a basket observer, not only a bell) emits `goal.id` right after it, and `run.endOnGoal` ends the run on that step. `partInst.socketPart` builds a socketed entry only when the Placement puts that tray part there (L4 P1: plank or ramp). `ramp` takes `flip: true` for a fixed ↙ ramp (L3 ramp B). `plankFoot` stands by default (`deg: 90`); the angle handle is PR-R.
- **Scene seams.** `TrayPartDef.startFlipped` (a part that waits ↙ in the tray when it is first created; a return to the tray keeps its current flip); `boardPose(def, socketId, at)` (where a placed part sits and its angle: the L4 plank at 90°, the decoy ramp at the sim pose); `notePlacedPose` keeps Bip's placement pose in free mode.
- **Short hint ladder.** `pack-fail-plan` (`levels/pack.hooks.ts`): French-first help (Maor, 2026-12-05): each level has `vo.help` with **two French lines** (1st and 2nd help/failure), then the Hebrew `ear` line on the **3rd** tap. The look line is `vo-fr-robot-regarde` (glow + ghost of the next needed part, §7). The bravo is French. Never a trajectory or a Bip placement in this ladder. The scene feeds it `packFailInputFor(def, base)` on every failure. With one glowOrder entry (L1-L4) that is the solution socket; when it already sits right the glow names it anyway and the scene drops it at once.
- **Run settings and sim50.** Each config's `run` block mirrors lib4 `run()` (rest 0.05 / 0.005 for 60 steps after 60, no settle, no default jitter, end on goal); set `timeoutSteps` per level. `tests/unit/helpers/packSim50.ts` runs a 50-row table; `budgetOf(p95)` gives `timeBudget.maxSec`.
- **Free sweep.** `tests/unit/workshop-l2-l4.free-sweep.test.ts`: a 30 px grid of legal cells, both facings. Lesson learned: the mirrored ramp polygon has a short down-right lip at its top, so a ↙ ramp a little left of a chute can still send the ball right; guard the slot, report the rest.

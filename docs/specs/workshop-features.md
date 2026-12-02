# `workshop-features` — Workshop parent switches (snap magnet, game speed), part rotation, launch nits

Status: **approved** (the team lead's brief of 2026-11-30 carries Maor's requests: a magnet switch, a game-speed setting, a rotate affordance; the numeric choices and the questions below are listed as open decisions).
Pass in progress: **1** (read by `npm run check:ac`).

Builds on `docs/specs/workshop-free-placement.md` (PR #123/#125, the free-placement engine and the L1 wiring) and `docs/specs/workshop-l20.md` (the L20 scene). Design sources outside the repo: `workshop-levels-20-v5.md` (§1.2a plank angles, §1.2b timeScale, §8 free placement) and the simulator `sim/` (`results-v5.1-ts100/ts120/ts125/ts130`, `sim/bell-times-v5.1.md`).

## Summary

Four additions, all engine-level so the future levels L2–L19 inherit them:

1. **Snap magnet switch** (parent area, default ON): with it OFF a released part never snaps; it stays exactly where it was released (still subject to the board bounds, overlap, keep-outs, `landOnSurface` and settle-at-place). Attached parts stay socket-based.
2. **Game speed** (parent area): slow / normal / fast, default normal. It changes how many fixed physics steps run per real second; it never changes the physics, so every level stays winnable at every speed.
3. **Part rotation**: a big, visible rotate handle on the selected rotatable part that steps through that level's snap angles; hidden where the angle is fixed. Rotation re-runs the legality check with the rotated shape.
4. **#125 follow-ups from the Gemini review**: a hash launch during the first boot's preload ends on the requested scene, and a map-hash launch keeps the selected profile.

## Learning goals

- **Age 2:** none (the Workshop is the age-5 track's world).
- **Age 5:** the same as `workshop-free-placement`: spatial reasoning and fine motor control. The parent switches only tune precision and pace to the child; the magnet-off mode is for a child who wants to place parts exactly, the slow speed for a child who needs more time to follow the chain, the fast speed for one who finds it too slow.

## World and why

- **World:** the Workshop (L1 and L20 are wired; L2–L19 do not exist yet).
- **Why:** Maor asked for the magnet and speed controls and could not find how to rotate a part.

## Mechanic

### 1. Snap magnet (`settings.snapMagnet`)

- `settings.snapMagnet` (boolean, default `true`, per device). Stored like `alwaysShowMarkers`: schema field, normalised on load (**only an explicit `false` turns it off**; a missing or malformed value reads as ON, the safe default), legacy migration default `true`, the parent area toggle (`data-testid="parent-snap-magnet"`, label « קסם הצמדה: חלק שמשחררים ליד המקום הנכון נצמד אליו »; a parent-addressed label, the child never sees it).
- `resolveFreeDrop(…, opts)` gains `magnet?: boolean` (default `true`). With `magnet: false` a legal drop is `free` at the exact release point even right on a slot centre, and an illegal one is a `return` with its reason; `snap` is never returned. The settings are read once when the level scene starts.
- **L1** (free placement): magnet off = the ramp stays where it is released if legal; it can still be placed exactly in the slot by hand (the slot is just a place; the "snapped" flag of the read hook then reads `false`, the pose equals the slot).
- **L20** (socket-based; there is no free pose in its physics world and free placement is PR-B): the L20 world has only the socket poses, so a part cannot "stay put" off a socket. Magnet off therefore means **exact placement only**: a part is accepted by a socket when it is released within `L20_EXACT_CSS` = 24 CSS px (converted with the live board scale, never below 12 board px) of the socket centre, and the nearest socket still decides; otherwise it springs back to the tray (`too-far`). Magnet on keeps the current generous radii (ramp 150, strip 60, string 110, at least half the 48 CSS px hit). **Open decision for the owner:** this is the honest L20 reading; the alternative (wire L20 to free placement with free poses, sim the whole surface) is PR-B.

### 2. Game speed (`settings.gameSpeed`)

- `settings.gameSpeed` ∈ `'slow' | 'normal' | 'fast'`, default `'normal'`; a malformed value reads as `normal`. Parent area: a three-way choice (`data-testid="parent-game-speed"` group, radios `parent-game-speed-slow|normal|fast`; labels « איטי », « רגיל », « מהיר » with a turtle / walking / rabbit emoji placeholder, a clear group label « מהירות המשחק »).
- **Mechanism: the playback rate, not the engine `timeScale`.** The scenes already step the physics at a fixed 1/60 s with an accumulator. The speed multiplies the real time that is fed to the accumulator: `SPEED_STEP_RATE = { slow: 0.75, normal: 1, fast: 1.5 }`. The engine `timeScale` stays the certified 1.25 and the number of steps of every run is identical, so the outcome of every placement (win or fail) is **bit-for-bit the same at every speed**; only the wall-clock changes. The speed is read when the level scene starts (`create()`), never mid-run.
- **Why not `timeScale`** (the brief's suggestion, slow 1.0 / fast 1.5): measured on the app's own headless worlds (50 jittered runs per row; the sweep test pins the finding):

  | timeScale | L1 ramp in slot | L20 {460,620}+A | L20 {500,620}+A | L20 wrong rows | notes' sim |
  |---|---|---|---|---|---|
  | 1.0 | 50/50 (median 4.23 s) | 50/50 (8.48 s) | 50/50 (8.70 s) | 0/50 | all levels pass (two pre-existing CHECK rows) |
  | **1.25** | 50/50 (3.47 s) | 50/50 (6.17 s) | 50/50 (6.25 s) | 0/50 | **certified** |
  | 1.4 | 50/50 | **49/50** | 50/50 | 0/50 | — |
  | 1.5 | 50/50 | **49/50** | 50/50 | 0/50 | — |
  | 1.6 | 50/50 | **47/50** | 48/50 | 0/50 | — |
  | 1.3 | — | — | — | — | the notes' sim loses **L8** (19/20) and **L17** (18/20) |

  So a faster `timeScale` breaks L20's first valid set (and L8/L17 in the notes) and the only safe fastest value is 1.25 = normal. Changing only the playback rate keeps the certified physics, so no level can lose its win, now or in L2–L19, and no per-level ceiling table is needed. `MIN_CATCH_FLOOR` (20 px at 1.25) therefore stays valid at every speed (a step never moves further); the L20 16 s run timeout is in steps, so its real-time length scales automatically (21.3 s at slow, 10.7 s at fast), and the same holds for the L1 10 s timeout. The headless worlds (`WorkshopWorld`, and `simulateL1` for L1) and the live ones are the same code at every speed.
- **Real-time cost of the rate:** at 1.5 the scene runs up to 9 steps per frame on a slow frame (the per-frame cap scales with the rate, `ceil(6 x rate)`), the frame-time clamp (100 ms) is unchanged.
- **Voice** (`VOICE_RATE_BY_SPEED` in `speech.ts`, ONE table, confirmed by the team lead 2026-11-30): the in-game voice rate stays today's 1.2 at normal and fast and is 1.0 at slow; slide voice-over stays 1.0 at every speed. The table is the only place that links the speed to the voice (the voice provider and `gameSpeed.ts` never mention each other), so the decision is a one-line change. Cosmetic tweens (the bell, the friends, the egg flight) run in real time at every speed; only the stepped chain is faster or slower.
- **Per-speed results** (`tests/unit/workshop-features.sim.test.ts`, the scene's own accumulator at 60 fps; real seconds = steps / (60 x rate)); outcomes and step counts are identical at the three speeds:

  | World | Speed (rate) | Result | Bell median / p95 (s) |
  |---|---|---|---|
  | L1 ramp in slot (50 jittered runs; empty board 0/25) | slow (0.75) | 50/50 | 4.63 / 4.75 |
  | | normal (1) | 50/50 | 3.47 / 3.55 |
  | | fast (1.5) | 50/50 | 2.32 / 2.38 |
  | L20 {460,620} + A (50 runs, 8 wrong rows 0/10 per speed, 0/50 at normal) | slow | 50/50 | 8.22 / 8.44 |
  | | normal | 50/50 | 6.17 / 6.33 |
  | | fast | 50/50 | 4.11 / 4.22 |
  | L20 {500,620} + A | slow | 50/50 | 8.33 / 8.73 |
  | | normal | 50/50 | 6.25 / 6.55 |
  | | fast | 50/50 | 4.17 / 4.37 |

### 3. Part rotation

- **What exists today (investigation, 2026-11-30):** no rotate handle and no plank handle exist in the app. The `grep` of `rotate|handle|angle|plank` over `src/games/mysteryEgg` and `docs/specs` finds only (a) the L20 **ramp flip**: a tap on the placed ramp mirrors it down-right <-> down-left (`flipRamp`, spec `workshop-l20` Mechanic; no visible cue at all), (b) tween angles for cosmetics, (c) the shared lever plank (a physics fixture, not placed by the child), and (d) the L1 ramp, whose body is the convex wedge `RAMP_POLY`, unrotated (`Machine.placeRampAt` has no angle). The "plank handle" (a round handle on the plank; tap = next 15 degree step, drag = nearest step; 12 states 0 to 90 degrees leaning up-right or up-left) exists only in the design notes (§1.2a, discovered in L4; per-level sets in §1.2a "Per-level snap sets") and in their sketches; no level that uses it (L4, L8, L17, L18, L19) is built.
- **Data shape** (`rotation.ts`, Phaser-free): a part declares `snapAngles: readonly number[]` (degrees, clockwise positive in board coordinates, the first entry is the arrival angle). Fewer than 2 entries means **fixed**. `nextAngle(angles, current, dir = 1)` steps to the next entry and wraps at the end (`dir = -1` steps back); a current angle that is not in the list steps to the nearest entry first (never skipping). A level's table is plain data (`levelRotation(levelId, partKind)`), so a future level adds a row.
- **L1:** the ramp's spec fixes the angle (the sim sweep of AC-10 of `workshop-free-placement` covers the unrotated wedge only; the winning region at another angle is not simmed): `snapAngles: [0]`, **the handle is hidden**.
- **L20:** the ramp has no angle set; it has two **orientations** (down-right, down-left) that the child toggles by tapping the placed ramp. That is the only "rotation" the level has. The flip is existing gameplay, so it is kept as is and gets the same handle, in flip mode (an icon only, one tap = the existing flip, 48 CSS px disc and a 72 CSS px hit, fully on screen): the existing tap on the ramp itself still works. The scissors, the dominoes and the sockets have no angles: no handle. **Open decision for the owner:** whether L20's ramp should also offer angles (it would need a new sim of the whole chain; not added: it would change the level's solution space).
- **Known constraint (code review):** the handle sits at the top-right corner of the part's box, clamped only to the board; it is not checked against other tap targets (Play, the robot). It only shows for the e2e fixture today; a level that enables rotation must keep its rotatable parts' corners clear of them or add that check.
- **Hide, not locked:** a part whose angle is fixed shows NO handle. A locked cue invites taps that do nothing, and a 5-year-old reads a greyed icon as "broken".
- **The handle** (`workshop/rotateHandleView.ts` view, `freePlacement/rotateLayout.ts` pure layout): shown on the **selected** part, i.e. the placed rotatable part (in L1 the ramp is the only freely placed part, so selection = "the ramp is on the board and not held"; a future level with several rotatable parts selects the last one touched). It is hidden while the part is held, in the tray, during a run and for fixed parts. It is a round button at the top-right corner of the part's box: a white disc with a green ring and a code-drawn circular arrow (rotate) or two-way arrow (flip), with a drawn disc of **48 CSS px** and an invisible hit area of at least **72 CSS px on the shortest side**, fully on screen, computed from the live board scale (`cssPerBoard`, like the grab pads) and re-applied whenever the pose, angle, phase or scale changes (a resize or device rotation). The first time it appears in a visit it pulses 3 times (the one-time hint; a recorded voice hint is Pass 2). It is drawn on the canvas, so there is no DOM `aria-label`; the hook exposes its rectangle (`rotate.handle`: `{x, y, width, height}` page px), angle, angle list, `hintShown`, `pulses` (completed hint pulses, 3 after the first appearance) and `artInUse` (Gemini's texture is drawn; false = the code-drawn fallback); in L20 `flipHandle` is `{ visible, rect, artInUse }`.
- **L20 flip handle** (round 3): it sits on the top-right corner of the ramp sprite's own art size (the part's `artW x artH`, `centredBox` on the socket: not a fixed 240 x 140, not the container's own size (that is the enlarged hit area) and not the live bounds, which collapse while the flip tween passes through scale 0). A press on it that moves past the tap threshold (8 board px, the part drag's own, `classifyGesture`) is a DRAG: the gesture is handed to the normal part drag and lifts the ramp; only a tap flips.
- **Leaving the canvas** during a rotate drag keeps the last LEGAL snap angle the drag reached (`createDragAngleTracker`; the start angle when none was), never the start angle by default.
- **Tap** = next snap angle (wrap-around). A tap that is refused (illegal there) does not trap the child: the next tap moves on from the refused angle to the entry after it (so with angles 0/90/180 and 90 blocked, two taps reach 180), and a successful turn or a re-placed part clears the refusal. **Drag the handle** = the nearest snap angle to the pointer's angle about the part centre (committed on release; the preview rotates live).
- **Free-placement rules after a rotation** (`rotateTo(partPose, angle, ctx)`): the rotated shape (`rotatePolygon` about the part's pose, circle unchanged) goes through `checkPlacement` with the part removed from its own obstacles. Legal: the new angle is committed **synchronously** (model first, the tween is cosmetic; drop-time restore semantics of AC-15 of `workshop-free-placement`). Illegal (overlap, bounds, keep-out, `landOnSurface`): the angle does not change, the existing rejected-drop cue (halo, puff, shake, `sfx-ws-nope`) plays at the part and it stays at the previous angle. A placed part that stands on a surface re-runs `landOnSurface` with the rotated footprint.
- **Test fixture:** neither L1 nor L20 allows angles, so the feature is proven by unit tests and by a **seed hook**: under `?e2e=1`, `window.__testHooks__.seedRotatableRamp(angles)` (called before the Build scene starts, or while it is in `build`) gives the L1 ramp that `snapAngles` list; the hook only seeds a level config (it performs no game action). The physics of the seeded fixture is not certified (an e2e checks placement and the angle, not a win).

### 4. #125 follow-ups

- **(a) First-boot race:** a hash launch that arrives while the first boot is still preloading is HANDED TO the preload (`launchPlan` in `src/game/launchScenes.ts`: `redirect-preload` while the preload gate is idle or armed): `pickProfile` sets the preload's next scene and returns, so the preload starts the requested scene when its art is loaded and never the map. Once the preload finished (or there is none) the scene is started directly after `LAUNCH_STOP_SCENES` are stopped. The preload is deliberately NOT stopped: its art manifest is large (309 SVG textures queued in the e2e) and a stopped loader dropped 192 of them (measured: `missing 192`), leaving the launched game and the map on fallback art for the whole session. The race window is the first boot: the profile tap creates the game and the launch arrives before PreloadScene has finished (reproduced by the e2e: both scenes were active before the fix). The preload gate (`src/anim/preloadGate.ts`) reports `idle | armed | started | cancelled` through the read-only hook `getPreloadInfo()` (`{ gate, queued, missing }`).
- **(b) Profile kept:** a hash launch from the map with profile-b selected keeps profile-b (`launchProfileId`).

## Difficulty curve

Not adaptive. No change to the hint ladder.

## Leisure

No leisure earning.

## Player journey from the map

Parent area (tap, then the real multiplication gate): settings -> « קסם הצמדה » toggle, « מהירות המשחק » three-way choice -> save. Then profile (age 5) -> egg -> map -> Workshop -> L1 (or `#/workshop/20` for L20) -> drag, Play. Magnet off: a drop near the slot stays put. Rotation: the e2e fixture level only.

- `data-testid`s (DOM, parent area): `parent-snap-magnet`, `parent-game-speed`, `parent-game-speed-slow`, `parent-game-speed-normal`, `parent-game-speed-fast`.
- Hooks under `?e2e=1`: `getMysteryEggInfo()` gains read-only fields `snapMagnet` and `speed` (`{ gameSpeed, stepRate, timeScale }`, the engine's timeScale included; both scenes), and `rotate` (`{ visible, angle, angles, handle: page rect | null, hintShown }`, L1) and, in L20, `flipHandle` (`{ visible, rect }`). New seed hook `seedRotatableRamp(angles)` (config only). Since 2026-12-02 every in-level Workshop info (L1, L2–L4, L20) also has a read-only `drawnRects.backBtn` (page rect of the drawn home disc; `rects.backBtn` stays the hit). L20 info also gains a read-only `profileId` (locks in that a hash launch keeps the selected profile). Existing: `getBuildingHit`, `getSpokenLines`, `getActiveScenes`. The parent e2e runs WITHOUT `?e2e=1` and reads `localStorage`.

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | `resolveFreeDrop` with `magnet: false` never returns `snap`: a legal drop on or near a slot is `free` at the exact release point; overlap, bounds, keep-out and a non-accepting slot behave as before; the default (`magnet` omitted or true) is unchanged | 1 | unit | @single-orientation | |
| AC-02 | `settings.snapMagnet`: default true, persists, only an explicit false turns it off, malformed values read as true, legacy migration default true, the toggle in the parent area (`parent-snap-magnet`) behind the real gate saves it (e2e without `?e2e=1`) | 1 | unit, e2e | @single-orientation | |
| AC-03 | L1 e2e with real drags: a release about 40 CSS px from the slot snaps with the magnet on; with it off (seeded through the parent switch) the ramp stays exactly where it was released; a release exactly on the slot centre with the magnet off is placed there and Play wins | 1 | e2e | @single-orientation | `getMysteryEggInfo`, `getBuildingHit` |
| AC-04 | L20: `resolveL20Drop` with the magnet off accepts a socket only within `L20_EXACT_CSS` of its centre (24 CSS px, converted with the live scale, at least 12 board px), otherwise `too-far`; magnet on is unchanged (unit). e2e: a ramp dropped about 60 CSS px from R1 snaps with the magnet on and springs back to the tray with it off; dropped on R1 it is placed with it off | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` |
| AC-05 | `settings.gameSpeed`: default `normal`, persists, malformed reads `normal`, legacy migration default; the three-way choice sits in the parent area (`parent-game-speed-*`), one option is checked, saving persists the choice (e2e without `?e2e=1`) | 1 | unit, e2e | @single-orientation | |
| AC-06 | Speed model: `SPEED_STEP_RATE` is slow 0.75 / normal 1 / fast 1.5, the engine `timeScale` stays 1.25 at every speed, `frameAccumulate` adds the clamped frame time times the rate to the accumulator (frame clamp 100 ms) and `maxStepsPerFrame` caps the fixed steps per frame at `ceil(6 x rate)`; a malformed speed reads `normal`; the L20 and L1 timeouts are in steps (real length = steps / (60 x rate)) | 1 | unit | @single-orientation | |
| AC-07 | L1 sim at every speed: the ramp in the slot wins 25 of 25 jittered runs and an empty board fails 0 wins at slow, normal and fast; the results (steps, outcome) are identical across the speeds and the median/p95 bell times in real seconds are recorded in the spec | 1 | unit | @single-orientation | |
| AC-08 | L20 sim50 at every speed: both valid sets win 50/50 at each speed, every wrong row wins 0 of 10 runs per speed (0 of 50 at normal in the official `workshop-l20.sim50`), identical outcomes and step counts at the three speeds; the real-time bell time (median/p95, steps / (60 x rate)) is recorded; the live scene and the headless world share the same engine `timeScale` (1.25) | 1 | unit | @single-orientation | |
| AC-09 | Evidence for the design: at `timeScale` 1.5 the L20 valid set {460,620}+A no longer wins 50/50 (so a faster engine is not an option), at 1.0 it does; and the voice rate follows the speed through the single `VOICE_RATE_BY_SPEED` table (slow 1.0, normal 1.2, fast 1.2, confirmed by the team lead 2026-11-30; slides 1.0), the voice provider never reads the speed | 1 | unit | @single-orientation | |
| AC-10 | e2e: the scene reads the speed at level start: with `gameSpeed: fast` seeded through the parent area the L1 and L20 scenes report `stepRate` 1.5 and `timeScale` 1.25; a Play at slow takes more real time than at fast (steps per second from the hook), and the outcome (win with the ramp in the slot) is the same | 1 | e2e | @single-orientation | `getMysteryEggInfo` |
| AC-11 | Rotation data and stepping: `nextAngle` steps, wraps, steps back, snaps an off-list angle to the nearest entry first; `isRotatable` is false for fewer than 2 angles; `levelRotation` gives L1's ramp `[0]` (fixed) and L20's ramp the flip pair; a malformed list is fixed | 1 | unit | @single-orientation | |
| AC-12 | Legality after rotation: `rotateTo` runs `checkPlacement` with the rotated polygon (the part excluded from its own obstacles): a rotation that overlaps a fixture, leaves the bounds, hits a keep-out or overlaps another part is rejected with its reason and the angle is unchanged; a legal one commits at once; a standing part re-lands with the rotated footprint | 1 | unit | @single-orientation | |
| AC-13 | Handle layout: the handle's invisible hit side is at least 72 CSS px at every supported viewport (1280x800, 1180x820, 820x1180, 768x1024, 800x1280) from the live scale and is re-applied on resize; the drawn disc stays 48 CSS px; it sits at the part's top-right corner; the hit is clamped fully inside the board; hidden (no layout) for a fixed part or a part in the tray | 1 | unit | @single-orientation | |
| AC-14 | e2e with the seeded rotatable ramp (real taps): the handle is hidden in a plain L1 (fixed ramp) and in the tray; after placing the seeded ramp it shows (hit at least 72 CSS px, fully on screen; drawn disc about 48 CSS px); a tap steps to the next angle (and wraps); a drag of the handle snaps to the nearest angle; a rotation that would overlap the shelf is rejected, the angle stays, the rejected-drop cue plays; the first selection pulses the hint: exactly 3 pulses (read from the hook), and no second hint when the handle comes back | 1 | e2e | both | `getMysteryEggInfo`, `seedRotatableRamp` |
| AC-15 | L20: the placed ramp shows the flip handle (hit at least 72 CSS px and fully on screen, both orientations; drawn disc about 48 CSS px); a tap on it flips down-right <-> down-left like a tap on the ramp; the handle is not shown on the scissors, the dominoes or the ramp in the tray | 1 | e2e | both | `getMysteryEggInfo` |
| AC-16 | First-boot race: a hash launch during preload is handed to the preload and ends on the requested scene with the whole art manifest loaded (unit: `launchPlan`, the launch scene list without `PreloadScene`, the gate states; e2e: tap a profile and launch `#/workshop/20` at once, wait on `getPreloadInfo` until the gate is `started`, `queued > 0` and `missing 0`, land on L20 with no map scene and no map pins) | 1 | unit, e2e | @single-orientation | `getActiveScenes`, `getPreloadInfo`, `getMysteryEggInfo` |
| AC-17 | From the map with profile-b selected, a hash launch keeps profile-b (`launchProfileId`) | 1 | e2e | @single-orientation | `getActiveScenes`, `getMysteryEggInfo` (`profileId`) |
| AC-18 | Device check, **Maor, on the tablet after merge**: the magnet feel on and off, the three speeds, finding and using the rotate handle (fixture build), the 72 CSS px in-level control hits | 1 | device | both | |
| AC-19 | In-level control hit rule (lead follow-up 2026-12-02 on the post-merge QA of 8f5c120): every in-level control (home, Play, Bip, rotate/flip handles, Continue) has an invisible hit of at least 72 CSS px that is fully on screen at every supported viewport (1280×800, 1180×820, 820×1180, 768×1024, 800×1280), from the live workshop board scale (`workshopBoardScale` / `hudHomePlacement` / `minControlHitWorld`, re-applied on resize). The home disc stays 58 CSS px; handle discs stay 48 CSS px; Play and Bip keep their drawn size. The home hit is clamped into the 1280×800 board so it cannot run off the letterboxed canvas (at 768×1024 the unclamped 72.5 CSS px hit previously left only 67.2 CSS px on screen). The home-screen chrome kit (96 CSS px, `docs/specs/home-h2.md`) is separate and unchanged | 1 | unit | @single-orientation | |
| AC-20 | e2e (real taps): in L20 (`?level=20`) and in L1 (reached through the map) the read hook's `rects.backBtn` (the hit) is at least 72 CSS px and `drawnRects.backBtn` (the drawn disc) 56–60 CSS px, on one centre and fully on screen; a tap in the hit's corner, outside the drawn disc, leaves the level. On L20, the same 72 CSS px fully-on-screen rule is asserted for Play, Bip and (once placed) the flip handle at 1280×800 and 768×1024 | 1 | e2e | both | `getMysteryEggInfo` (`rects.backBtn`, `drawnRects.backBtn`, `rects.playBtn`, `rects.robot`, `flipHandle`) |
| AC-21 | Part names on pickup (lead scope add 2026-12-02, after #141 put the 32 part-name clips on main): when the child picks a part up (the generic scene's `onPartDown`, L1's `startDrag`; not Bip's placement), its name plays from the manifest's existing `vo-<lang>-part-<kind>` clips (no new lines, no wording change; `workshop/voice/partName.ts`): the language follows the profile's setting (`en` → en, `fr` → fr, `both` → en and fr alternating per spoken name), a missing clip falls back to the other learning language, then Hebrew; a part with no clip says nothing. It goes through the single AudioManager queue (`playQueued`: it never cuts or overlaps a line; it waits for the current one and is dropped by an interrupt; the part-name queue itself is cleared on Play, on a win and on scene shutdown, and a queued name is not started if that interrupt has already happened); a repeated pickup of the same part within `PART_NAME_DEBOUNCE_MS` (2.5 s) says nothing, and no second name is queued while one is pending; the setting is read at each pickup | 1 | unit, e2e | @single-orientation | `getSpokenLines` |

## Art, animation, and audio

Gemini's icons (branch `media/workshop-feature-icons`, merged) are wired; each keeps its placeholder as a fallback:

| Id | File | Display | Wired in | Fallback if the file is missing or fails |
|---|---|---|---|---|
| `ui-rotate-handle` | `public/art/mystery-egg/ui-rotate-handle.webp` (manifest `src/content/workshopFeatureIcons.json`, merged into `allAssetsManifest()`) | 96x96 art drawn at 92% of the 48+ CSS px handle square | `workshop/rotateHandleView.ts` (L1 fixture handle), loaded by the Build scene's default art list | the code-drawn disc with a circular arrow |
| `ui-flip-handle` | `public/art/mystery-egg/ui-flip-handle.webp` (same manifest; added to `l20ArtIds()`) | same | `workshop/rotateHandleView.ts` (L20 ramp flip handle) | the code-drawn disc with a two-way arrow |
| `speed-slow`, `speed-normal`, `speed-fast` | `public/art/ui/speed-*.webp`, 192 px files | 96 CSS px (`<img width/height 96>`, crisp at 2x) | `src/ui/parent.ts` (parent speed choice), by PATH: `art/ui/` is outside the asset manifest's path rule | emoji 🐢 🚶 🐇 (the `<img>` is replaced in place on `error`, same test id) |
| `magnet` | `public/art/ui/magnet.webp`, 192 px | 64 CSS px | `src/ui/parent.ts` (magnet toggle), by path | emoji 🧲 |

The L20 50-key pin (`workshopAssets.json`) and the free-placement 4-key pin still hold: the two handle ids live in their own file `workshopFeatureIcons.json`. The hook reports `rotate.artInUse` and `flipHandle.artInUse` (false = the code-drawn fallback). No new audio and no new voice line. Pass 2 may add a recorded one-time hint for the rotate handle.

## Out of scope

Rotation in L1 and L20 gameplay (angles, a new sim), free-pose placement in L20 (PR-B), levels L2–L19, recorded voice and final art.

## Open decisions for the owner

- **Decided by the team lead (2026-11-30):** the voice rate by speed (`VOICE_RATE_BY_SPEED`: 1.2 at normal and fast, 1.0 at slow); kept in one table so it stays a one-line change.
- **Open decision for the owner:** fast = 1.5x and slow = 0.75x of the playback rate (the engine `timeScale` stays 1.25). Other values are one constant (`SPEED_STEP_RATE`).
- **Open decision for the owner:** L20 with the magnet off accepts a socket only within 24 CSS px of its centre. (Free poses in L20 are PR-B.)
- **Open decision for the owner:** should L20's ramp offer angles in addition to the flip (needs a new sim; not added).
- **Open decision for the owner:** the rotate handle's art and the hint wording; the handle is hidden (not locked) on fixed parts.

## Changelog

- `2026-11-30` — created from the PR-D brief (magnet switch, game speed, part rotation, #125 follow-ups); the speed mechanism is the playback rate instead of the engine `timeScale` because the measured sweep shows `timeScale` above 1.25 loses L20 (and L8/L17 in the notes) — substantive, covered by the team lead's brief; Status stays approved
- `2026-11-30` — resume (brief2): the voice rate now follows the speed through one table (`VOICE_RATE_BY_SPEED`, confirmed by the team lead 2026-11-30) instead of being independent of it; per-speed result table filled in; `workshop-features` e2e mapping — AC-09 changed in meaning, requested by the team lead; Status stays approved
- `2026-11-30` — resume (brief2): rotation shipped (L1 fixture handle + L20 flip handle), launch race fixed (PreloadScene stopped and its gate cancelled), profile-b lock-in test; the L20 info gains a read-only `profileId` — minor (a hook addition)
- `2026-11-30` — code review fixes: a refused tap no longer traps the child on one angle (next tap moves on); the handle forgets a pointer that left the canvas; spec text aligned with the code (nested `speed` hook, `frameAccumulate`/`maxStepsPerFrame`, the magnet label, `profileId`); the handle-vs-other-targets limit and the preload-loads-nothing note recorded — minor
- `2026-11-30` — the team lead confirmed the voice rates (slow 1.0, normal and fast 1.2); the open-decision wording removed everywhere, the single `VOICE_RATE_BY_SPEED` table kept — minor (a recorded decision)
- `2026-11-30` — round 3 (Grok review of PR #126): the flip handle hands a drag to the part (only a tap flips); leaving the canvas mid rotate drag keeps the last legal snap angle; AC-16 reworked: the earlier fix (stop the PreloadScene) was measured to drop 192 of 309 art textures, so a launch during the first boot is now handed to the preload (`launchPlan`, `getPreloadInfo` hook with `queued`/`missing`); the earlier note that the preload loads nothing was wrong and is removed — AC-16 changed in meaning, requested by the team lead's review; Status stays approved
- `2026-11-30` — round 3 (Grok): AC-08 wording matches the sim counts (0/10 per speed, 0/50 at normal); AC-10 L1 presses Play and measures fast vs slow in wall clock; AC-14 asserts exactly 3 hint pulses from the hook; the L20 flip handle follows the ramp sprite's size — minor
- `2026-11-30` — round 3 addition: Gemini's icons merged (`media/workshop-feature-icons`) and wired (handles through the asset manifest, parent icons by path), each with its placeholder fallback; hook fields `rotate.artInUse` and `flipHandle.artInUse` — minor (media delivery and a hook addition)
- `2026-11-30` — round 3 code review: the flip handle box uses the ramp's art size (`centredBox`), the preload's registry `startScene` is read once, hook list completed (`rotate.pulses`, `artInUse`) — minor
- `2026-12-01` — L20 magnet-off exact radius is inclusive of rounding: the comparison adds an `EXACT_EPSILON_BOARD` of 0.5 board px, so a release at exactly 24 CSS px is accepted (QA 820x1180, scale 0.5762); the magnet-on radii are unchanged — minor
- `2026-12-01` — P1.1 (review #1 of PR #127): the magnet-off disk is compared in CSS space, `d * scale <= 24 + 1e-4` (`EXACT_EPSILON_CSS`), with the 12 board px floor kept; this replaces the 0.5 board px `EXACT_EPSILON_BOARD`, which widened the disk by up to 0.5 CSS px; AC-04 text unchanged (the disk is still 24 CSS px, inclusive) — minor
- `2026-12-02` — in-level HUD size (lead decision on Maor's tablet note; branch `fix/workshop-finale-vo-hud`): the Workshop in-level home/exit button draws a 58 CSS px disc with an invisible hit of at least 72 CSS px at every viewport (was 96 board px for both, 88.5 CSS px at 1180×820); AC-19 and AC-20 added; the flip handle (48 CSS px) and the home-screen chrome kit (96 CSS px, `home-h2.md`, PR #134) are unchanged — minor (a hook addition: read-only `drawnRects.backBtn`)
- `2026-12-02` — part names on pickup (lead scope add after #141, same branch): AC-21 added; picking a part up says its name (`vo-<lang>-part-<kind>`, the #141 / cc03df5 clips) in the profile's language setting through the single voice queue, with a 2.5 s debounce per part — minor (behaviour on existing clips, no new line, no new handle)
- `2026-12-02` — in-level control hits and part-name queue (lead follow-up on the post-merge QA of 8f5c120): every in-level control has a >= 72 CSS px hit fully on screen (home clamped into the board so it no longer runs off at 768×1024; Play and Bip hits grown; rotate/flip handle hits raised to 72 CSS px, discs stay 48). A queued part-name is dropped on Play, win and shutdown and is not started after that interrupt. AC-13, AC-14, AC-15, AC-18, AC-19, AC-20 and AC-21 updated.

# game-shell — progress

Spec: `docs/specs/game-shell.md` (draft, Pass 1 in progress). Branch `feat/mystery-egg-shell` (not pushed). Asset contract: Gemini's `game-shell/plan.md` section (d), adopted 2026-11-26 as `src/content/gameShellAssets.json` (37 ids, merged with `mysteryEggAssets.json`), listed in `docs/specs/mystery-egg-assets.md` ("Game shell assets"); the media files arrive with Gemini's PR.

## Done (all automated ACs have tests)

- AC-02, AC-04, AC-06, AC-09, AC-12, AC-13, AC-14, AC-15, AC-17 (unit): `worlds.ts`, `walk.ts`, `slides.ts`, `progress.ts`, `assets.ts` (+ `tests/unit/game-shell.*.test.ts`).
- AC-01, AC-03, AC-05, AC-07, AC-08, AC-10, AC-11, AC-16 (e2e): `tests/e2e/game-shell.journey.spec.ts` (landscape only); `tests/e2e/mystery-egg.journey.spec.ts` now enters through `world-workshop` and skips the first-visit slides.
- AC-18: device check by Maor (touch, walk, slides, rotation, audible voice once Gemini's files land, visuals).

## Code map

- `MysteryEggScene.ts` = the world map (phases `hub` (loading or a piece flying), `intro`, `map`, `walking`, `entry`, `picker` (the Workshop level picker, `workshop/levelPicker*.ts`, 2026-12-14)); `slideView.ts` = the slide overlay (skip button is drawn code UI); `slides.ts` also holds `SlideVoice` (clip order, 400 ms gap, cancel); `shellArt.ts` = drawn placeholders; the Workshop game is the unchanged `MysteryEggBuildScene`.
- `progress.ts` = save v2 + v1 migration, levels, hearts, gear fill, pieces; `seedToSave` backs the `seedMysteryEggProgress` hook.
- `assets.ts`: `mysteryEggManifest()` merges `mysteryEggAssets.json` and `gameShellAssets.json` (duplicate id = error). `eggAssetLoader.ts`: the Workshop game loads prototype art only; the map loads `mapArtIds()`; the `shell-*` slide images load on demand.
- Media contract change (2026-11-26): ids renamed to Gemini's (`owl-house` -> `detective`), locked VO / sfx / `pending` flag / `friendsFor` removed, frog on the shared map.

## How to run

- Unit: `npx vitest run tests/unit/game-shell tests/unit/mystery-egg tests/unit/affectedE2e.test.ts`.
- E2E: temp config outside the repo (`/tmp/pw-game-shell.config.ts`, copy from `/workspace/wt-game-shell-notes/pw-game-shell.config.ts`, port 4397); the repo's `node_modules` must be on `NODE_PATH`: `NODE_PATH=<repo>/node_modules npx playwright test -c /tmp/pw-game-shell.config.ts 'e2e/game-shell\.journey' 'e2e/mystery-egg\.journey'`. Kill any leftover `vite preview` on 4397 first.

## Gotchas

- A v1 seed is written raw, so the migration runs on load; the intro and entry slides still show (`introSeen` false): e2e must tap `skipBtn` (`openHubByTap` does).
- `phase: 'hub'` means "not tappable yet" (loading, or a piece flying); wait for `map` before tapping a world, and for `intro` or `map` (not `hub`) right after opening.
- The Workshop scene's read hook used to throw while its assets loaded; the `createGame` hook now returns null until it has drawn.
- Missing `game-shell` files are normal until Gemini's media PR lands: placeholders everywhere; the files guard skips missing ones and checks the rest.
- The gear fill is `completed / min(PIECE_LEVELS, levels)` (pending decision), so the Workshop gear is full after its single level.

## Anchors vs the real art (PR #112, 2026-11-26)

- Verified against #112's `map-bg`, `map-nest-home` and tiles with the files in the working tree (never committed to this PR). Tiles sit on the painted clearings at Gemini's anchors; tile ground baselines are at tile-y + 251 (display px); tap areas are the visible tile art.
- Paths: the painted cobbles start at the nest rim and end on the clearings; `WORLDS[].path` follows them and `approach` routes walkers round the nest (a unit test samples every route and fails if one crosses the egg).
- To re-check when the walk strips and the other idle sprites land: friend homes, `FRIEND_HOMES`, walk speed, robot/capybara/frog sizes.
- How to look: copy `public/art/game-shell` and `public/audio/game-shell` from `pr112` into the working tree (untracked), build, and run `/tmp/shell-shot2.mjs`-style screenshots; delete them again before committing.

## Follow-up fixes (branch fix/game-shell-followups, after #111)

- Done (AC-19..AC-25): bakery route and door clear the painted egg; non-stacking wiggle (`mapRules.ts`) and map-phase guard; facing reset (`facingFor`); back button 96 CSS px in portrait (`backButton.ts`); friend sizes from the real sprites (`friendSprites.ts`: one scale per friend, plus a frog-only walk scale x1.31 because #113 b8cb8ba's walk frames are 174 vs 228 px visible; feet kept level per state; `footprintWidth` feeds the spacing test), new `FRIEND_HOMES`, `planWalk` (shortest route leads, followers queue `ARRIVAL_GAP_PX` = 140 behind, depth sorted by y); nest pieces all code-drawn on the rim and the glow behind the art (`PIECE_NEST_SPOTS`, `NEST_GLOW`).
- The egg keep-out in `tests/unit/game-shell.worlds.test.ts` (`NEST_ROWS`) and the egg box in `game-shell.friends.test.ts` are measured on the FINAL `map-nest-home` (PR #113 head 438f6fc: egg tip y 284, widest x 554..738 at y 370, bowl x 482..798). **Re-measure both whenever Gemini changes `map-nest-home`** (alpha columns per 10 px row of the 2x file, board = 640 - 180 + x/2, 420 - 150 + y/2).
- Gemini's #113 media (friend sprites, final `map-nest-home`, re-derived `map-frog-walk`) is on main and merged into this branch, so the real art is tracked: screenshots need no copying any more. Re-measure the friend table in `friendSprites.ts` and the nest rows in the tests whenever a sprite or the nest is re-delivered.
- Portrait e2e (AC-22) runs only in the repo's `portrait-800x1280` project; the temp e2e config needs that project added.

## Tablet fixes (branch fix/tablet-feedback, after #114)

- Done: AC-26 (versioned intro flag: `introSeenVersion`, `INTRO_VERSION = 2`; unit + e2e) and AC-27 (slide voice at 1.0x; unit + e2e). Same PR, mystery-egg spec: AC-21 (one voice, queue), AC-22 (ramp), AC-23 (in-game 1.2x).
- **Intro root cause (evidence, throwaway scripts in /tmp against local builds):**
  - (a) migration/repair: ruled out. Fresh, v1, and v2 `introSeen: false` saves all show the intro (phase `intro`, 4 slides); only a v2 save with `introSeen: true` goes straight to the map (`repairProgress` only reads the stored value).
  - (b) **an existing save: the cause.** The gate was a one-shot boolean persisted forever. Maor tried the first shell release (#111, deployed 2026-11-26 12:26) and saw or skipped the intro, which wrote `introSeen: true` to his tablet; every later build (#114 at 14:39 and this update) reads it and skips. Reproduced on the real upgrade path: build #111 with that save -> auto update to the fix build -> the intro shows once (phase `intro`, hearts still `[0]`).
  - (c) service worker: not a cause. `registerType: 'prompt'` + `PwaAutoUpdate` applies a waiting worker at once on the profile or map screen: a #111 build was replaced by the new build about 2 s after a relaunch, no manual reload, and the offline reload still works afterwards. (A game screen defers the reload until the child is back on the profile or map screen, by design.) No SW change made.
  - (d) slides failing to load: not a cause. No failed request, no page error under `/kids-app/`; `shell-intro-1..4` and the 11 slide clips exist and load; a missing texture only draws a placeholder and still shows the overlay.
  - (e) entry path and phase race: not a cause (the HUD egg button opens the scene; the intro starts after the images load, `phase` flips to `intro` only once the overlay exists).
- Fix: `introSeenVersion` in the save (additive, still v2); the gate is `introSeenVersion < INTRO_VERSION`; a legacy `introSeen: true` does not count. The e2e seed `introSeen: true` means "current version" so existing tests are unchanged; seed `introSeenVersion: 0` to get an old save. Bump `INTRO_VERSION` when the slides change substantively.
- Slide clip durations (PR #115, natural 1.0x): intro 26.06 s of speech (27.66 s with the four 400 ms gaps), Workshop entry 11.77 s (12.17 s); see the table in `tests/e2e/helpers/slideTimings.ts` (used by the unit pin `game-shell.slideDurations.test.ts` and by every e2e wait on a slide's clips). A test that waits for intro slide 4 to play out needs at least 10.92 s (3.61 + 0.4 + 6.91). To check with the long clips locally: `git fetch origin pull/115/head:pr115 && git restore --source=pr115 --worktree -- public/audio/game-shell`, then `git checkout -- public/audio/game-shell` to put main's files back (never commit media).
- Gotcha: the e2e for AC-26 writes the raw legacy save with `localStorage.setItem` (seed only), exactly the bytes #111 wrote.

## Next step

Gemini's media PR (files at the manifest paths; no code change), then re-check the anchors and the walk strips against the real art. Then Maor's tablet check (AC-18) and the pending decisions in `docs/PENDING-DECISIONS.md` (2026-11-26 rows). Next code work: the other four worlds' games, hatching behind `readyToHatch`.

## Review nits of #114 (branch fix/game-shell-nits)

- Done (AC-28..AC-30): back button re-placed on `scale` resize (`placeBackButton`, `backButtonPlacementForView`); `mapTapAllowed` guards world, friend and nest taps (hook: `friendTaps`, `nestTaps`); bakery door moved to (490, 300) so the bunny clears the egg; one shared egg/nest measurement in `tests/unit/helpers/nestKeepOut.ts` (`EGG_BOX`, `NEST_ROWS`; re-measure when `map-nest-home` changes); honest friend-overlap test (<= 20%); stale walk-scale comment fixed.
- E2E: `tests/e2e/game-shell.nits.spec.ts` (landscape project; it rotates the viewport itself), registered in `scripts/affected-e2e.mjs`.
- Gotcha: walkers queue in front of the nest bowl (below the egg), so only the bunny's route is held to the egg box; the followers' footprints touch it only by their rectangle corner.

## After #116 (merged into fix/game-shell-nits)

- Merge of origin/main: one conflict in the spec (AC table and changelog kept from both sides; AC-26/27 are #116's, AC-28..30 #117's). Then: ramp placeholder from the full `RAMP_POLY` (mystery-egg AC-24), spy source `clip`/`chime`/`tts` (mystery-egg AC-25), success Continue after the Bravo line (mystery-egg AC-26, `successTiming.ts`), slide bubbles follow their clip (game-shell AC-31, `cueTiming.ts`).
- Gotcha: the bubble timing has no e2e (the bubble is not in the read hook); the pure logic is unit-tested and the e2e journeys still pass.

## e2e hardening and #117 nits (branch fix/e2e-harden)

- Done: AC-19 flake root cause = test race, no code bug (an angle of 0 is not rest: the wiggle swings through 0 and starts from 0 until its first frame, and the hook rounds to 2 decimals). The e2e now waits on the new hook field `map.wiggling` (`WiggleGuard.size`) reaching 0; the AC-08 closed-world test waits the same way instead of fixed sleeps. AC-32 (door (480, 272), approach (430, 600), (418, 505), then x <= 448: the bunny clears the OUTER nest outline by >= 6 px; `gapToNest` in `tests/unit/helpers/nestKeepOut.ts`). AC-33 (the Mystery Egg scenes follow the window orientation: `src/game/baseSize.ts`, `orientation.ts`; e2e in `game-shell.nits.spec.ts`).
- Gotchas: the bunny's HOME spot (440, 555) still touches the bowl's left twig tip by its box corner (~4 px, unchanged), so AC-32 skips the first 40 px of the walk. The bakery is a closed world, so its route is only ever run by the unit tests; to look at it, draw the simulated route over the map (throwaway script, nothing committed). Other screens still keep their boot-time canvas size after a rotate (pending-decisions row).

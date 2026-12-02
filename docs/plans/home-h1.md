# Home H1 (Workshop as home, door into the games room) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After the profile pick the child lands in Bip's workshop (the Mystery Egg hub, `MysteryEggScene`); a door in the workshop opens the games room (the existing world map, `MapScene`, on the `bg-games-room` backdrop); the parent long press, time earning, deep links and the PWA update policy keep a coherent meaning.

**Architecture:** One small navigation module (`src/game/homeRoutes.ts`) names the home scene and the games-room scene; boot, preload, profile pick and the parent-gate return use it. The door is a self-contained view module (`homeDoor.ts`) placed by small edits to `MysteryEggScene`; the games-room backdrop is a pure cover-rect helper plus a `preload()` in `MapScene`. Workshop learning time is classified by `AppScreen` in a pure module and ticked by a clock installed in `createGame`, so no Workshop engine or build scene file changes.

**Tech Stack:** TypeScript, Phaser 3, Vitest (+ jsdom), Playwright.

**Spec:** `docs/specs/home-workshop.md` (new, H1 ACs). Owner approval: Maor, 2026-12-01 17:08 (Asia/Jerusalem), product answers Q1–Q5 in the spec.

## Approaches considered (brainstorm, short)

1. **Chosen: shell-level wiring, new spec.** Navigation constants in `src/game/homeRoutes.ts`; door in a new `src/games/mysteryEgg/homeDoor.ts` with small edits to `MysteryEggScene.ts`; learning time by `AppScreen` from outside the scenes; ACs in a new `docs/specs/home-workshop.md`. PR #128 (P1.1) touches none of `main.ts`, `createGame.ts`, `PreloadScene.ts`, `MysteryEggScene.ts`, `MapScene.ts`, `hud.ts`, `shell.ts`, so conflicts stay in a few test/doc lines.
2. Per-scene `LearningSession` in `MysteryEggScene`, `MysteryEggBuildScene`, `WorkshopScene` (the pattern of the other learning games). Rejected: edits three files #128 rewrites, and every future Workshop scene would need it again.
3. ACs added to `docs/specs/mystery-egg.md` / `game-shell.md`. Rejected as the home of the ACs: #128 edits the same AC table and changelog; those specs get short cross-references and a changelog line instead.

## Global Constraints

- Branch `feat/home-workshop`; merge (never rebase, never force-push); do not merge the PR. Merge `origin/main` with a merge commit when #128 lands.
- Do not edit `src/games/mysteryEgg/eggAssetLoader.ts`, `assets.ts`, `MysteryEggBuildScene.ts`, `workshop/**` (P1.1 territory). No `RECORD=1`; L20 goldens and sim50 untouched.
- Out of scope: shared chrome kit (H2), per-game reskins, ear/Bip-tap hint changes, packs, PR-R, P2.
- Door: `prop-door-games` / `prop-door-games-open`, nominal 220x320 board px, anchor [110, 317] (doorstep). Games-room backdrop `bg-games-room` 1280x800 at 1x, cover-scaled; portrait 800x1280 shows source x 390..890, full height.
- Conversion ratio, caps and the default `timeEarning.enabled = false` stay unchanged.
- Child-facing Hebrew is feminine singular. Code, docs, PR in English.
- E2E rules (`docs/PROCESS.md` §4): real taps; canvas targets via read-hook rectangles; hooks only seed/read; parent-gate tests without `?e2e=1`.
- Local gate before every push: `npm test`, `npx tsc -p tsconfig.json --noEmit`, `npm run build`, `npm run check:ac`, affected Playwright specs with `--workers=2`.

## Review Focus

- A door tap during the first-visit intro slides, the walk, or a piece flight must do nothing (same guard as world taps) — Task 2 pins it (`doorTapAllowed` unit + e2e during intro).
- Double tap on the door must start exactly one transition — Task 2 (`HomeDoor` state model: second `open()` returns false).
- Parent gate closed from the workshop must come back to the workshop, not the map — Task 1 (`parentReturnScene`) + Task 6 e2e.
- A profile pick while a game or the games room is running must land in the workshop, and a `?level=20` launch must still go straight to L20 — Task 1 (`bootScene`) + existing preview-route e2e.
- Portrait cover of the backdrop must not letterbox or show beyond the source — Task 3 (`coverRect` unit at 800x1280 and odd sizes).

---

### Task 0: Plan, progress, spec shell, draft PR

**Files:** Create `docs/plans/home-h1.md`, `docs/specs/home-workshop.md` (`Pass in progress: none`); Modify `CLAUDE.md` (new `## Progress (home H1)` section before `## Claude Code hooks`; do not touch `## Progress (engine P1)`).

- [ ] Write the spec with ACs AC-01..AC-12 (table in the spec), the frozen handles (`gamesDoor` rect, `map.door`, `home-chrome` testid), the owner decisions Q1–Q5 as `**Decided by the owner (2026-12-01):**`, and a changelog line.
- [ ] `npm run check:ac` passes (Pass none). Commit, push, `gh pr create --draft --base main`.

### Task 1: Navigation core (home = workshop, games room = map)

**Files:**
- Create: `src/game/homeRoutes.ts`
- Modify: `src/main.ts` (pickProfile default scene, preload redirect default, `onRequestParent*` return), `src/anim/PreloadScene.ts:19,31` (default next), `src/game/createGame.ts:211-230` (comment/default), `src/pwa/updatePolicy.ts` (`isSafeToApplyUpdate`)
- Test: `tests/unit/home-workshop.routes.test.ts`

**Interfaces (Produces):**
- `export const HOME_SCENE = 'MysteryEggScene'`, `export const GAMES_ROOM_SCENE = 'MapScene'`
- `export function bootScene(startScene?: string | null): string` — `startScene` when non-empty, else `HOME_SCENE`.
- `export function parentReturnScene(activeScenes: readonly string[]): string` — `GAMES_ROOM_SCENE` when it is active, else `HOME_SCENE`.
- `isSafeToApplyUpdate(screen)` true for `'profile' | 'map' | 'mystery-egg'`, false for everything else.

- [ ] **Step 1: failing tests** (`[AC-01]`, `[AC-10]`):
  - `bootScene()` / `bootScene(null)` / `bootScene('')` → `'MysteryEggScene'`; `bootScene('WorkshopL20Scene')` → `'WorkshopL20Scene'`.
  - `parentReturnScene(['MapScene'])` → `'MapScene'`; `(['MysteryEggScene'])`, `([])` → `'MysteryEggScene'`.
  - `isSafeToApplyUpdate('mystery-egg')` true, `'map'` true, `'profile'` true, `'mystery-egg-build'` / `'parent'` / `'loading'` / `'shadow'` false; `decidePwaUpdate` applies on `'mystery-egg'`.
  - `parsePreviewRoute('?level=20','')` and `('', '#/workshop/20')` still give `WorkshopL20Scene`; `bootTarget('', '')` is `'profile-select'` (regression pins for deep links).
- [ ] **Step 2:** run `npx vitest run tests/unit/home-workshop.routes.test.ts` → FAIL (module missing).
- [ ] **Step 3:** implement `homeRoutes.ts`; `PreloadScene` uses `bootScene(registry startScene)` for its default; `main.ts` `pickProfile` uses `bootScene(startScene)` for both `preload.redirect` and `game.scene.start`; `onRequestParent` / `onRequestParentSettings` `onDone` restart `parentReturnScene(game.scene.getScenes(true).map(s => s.sys.settings.key))` (restart if active, else start). Update `isSafeToApplyUpdate`.
- [ ] **Step 4:** tests PASS; `npx tsc -p tsconfig.json --noEmit` clean.
- [ ] **Step 5:** commit `feat(home): boot into the workshop; games room = map (H1 T1)`. (Push waits for Task 5: e2e journeys still expect the map until the helper changes.)

### Task 2: Workshop home chrome and the games-room door

**Files:**
- Create: `src/games/mysteryEgg/homeDoor.ts`
- Modify: `src/games/mysteryEgg/MysteryEggScene.ts` (create: chrome instead of `clearChrome`, chrome cleared on SHUTDOWN; asset ids; `build()` adds the door; `goBack()` → profile select; info hook), `src/games/mysteryEgg/types.ts` (append `'gamesDoor'` as the LAST member of `EggTarget`; add `door: 'closed' | 'open'` to `MapInfo`), `src/ui/hud.ts` (`renderHomeChrome`), `src/ui/shell.ts` (`setHomeChrome`)
- Test: `tests/unit/home-workshop.door.test.ts`, `tests/unit/home-workshop.chrome.test.ts` (jsdom)

**Interfaces (Produces):**
- `homeDoor.ts`: `HOME_DOOR_ART_IDS = ['prop-door-games', 'prop-door-games-open'] as const`; `HOME_DOOR = { x: 1200, y: 545, scale: 0.7, w: 220, h: 320, anchor: [110, 317] }` (board px, doorstep point); `DOOR_OPEN_HOLD_MS = 350`; `doorRect(): { x: number; y: number; w: number; h: number }` (centre + size of the DRAWN door, board px: centre (1200, 435.1), 154x224); `doorHitRect(): { x; y; w; h }` (centre + size of the TAP zone and the hook rect: the drawn door clipped to y >= 352, i.e. x 1123..1277, y 352..547.1 → centre (1200, 449.55), 154x195.1); `doorTapAllowed(s: { alive: boolean; ready: boolean; phase: EggPhase; opening: boolean }): boolean` (= `mapTapAllowed(...) && !opening`); `class HomeDoorState { state: 'closed' | 'open'; open(): boolean /* true only on the first call */ ; texture(): string }`.
- `hud.ts`: `interface HomeChromeOptions { balanceSec: number; showTime?: boolean; onParent: () => void }`; `renderHomeChrome(root: HTMLElement, opts: HomeChromeOptions): void` — a `shell-top-bar` with testid `home-chrome`, ONE group holding the parent pill (`parent-gate-btn`, same label and tap-to-math-gate binding as the map) and the balance chip (`leisure-balance`) only when `showTime !== false`. No switch-profile pill, no egg button, no pins.
- `shell.ts`: `setHomeChrome(opts: HomeChromeOptions): void` (resets the other HUD refs and the overlay like `setMapChrome`).
- Scene: the door's hit zone is the `doorHitRect()` zone at depth 30; tap → `HomeDoorState.open()`, swap texture to `prop-door-games-open`, `context.sfx.tap()`, `phase` stays non-interactive, then after `DOOR_OPEN_HOLD_MS` `transitionTo(this, GAMES_ROOM_SCENE, { style: 'fade' })`. `getMysteryEggInfo().rects.gamesDoor` (page px via `boardRectToPage`, reported once the map is ready) and `map.door`.

- [ ] **Step 1: failing tests**
  - door (`[AC-02]`, `[AC-03]`, `[AC-04]`): `doorHitRect()` w·0.625 ≥ 96 and h·0.625 ≥ 96 (portrait board scale); `doorHitRect()` lies inside `doorRect()`; `doorHitRect()` does not intersect any `WORLDS[].hit`, the heart panel box (x 640±260, y ≥ 700) or the landscape back button (70,70,96); it lies inside the 1280x800 board; `HomeDoorState`: starts `'closed'` with texture `prop-door-games`, first `open()` true → `'open'`, `prop-door-games-open`, second `open()` false; `doorTapAllowed` false for phases `hub`, `intro`, `entry`, `walking`, for `opening: true`, for `ready: false`; true for `phase: 'map'`; there is no progress/level argument (no unlock gate).
  - chrome (`[AC-08]`): `renderHomeChrome` renders `home-chrome` with `parent-gate-btn`; no `switch-profile-btn`, no `mystery-egg-btn`; balance chip present only with `showTime: true`; a click calls `onParent` (the parent tap opens the math gate, then settings; the old 3 s hold was dropped by the owner, #138) (fake timers, pointer events as in `tests/unit/parent-longpress-gate.chrome.test.ts`) calls it and not `onParent`.
- [ ] **Step 2:** run both files → FAIL.
- [ ] **Step 3:** implement `homeDoor.ts`, `renderHomeChrome`, `setHomeChrome`, then wire `MysteryEggScene`: `loadEggAssets(..., [...mapArtIds(), ...HOME_DOOR_ART_IDS])`; draw the door with `eggArt(this, id, ...)` or an image positioned so the anchor sits on (1200, 545) at scale 0.7 (missing file → a drawn placeholder rectangle, never throws); chrome via `setHomeChrome({ balanceSec, showTime: context.isTimeEarningEnabled(), onParent: () => context.onRequestParent?.() })`; `goBack()` → `context.onExitToProfileSelect?.()`.
- [ ] **Step 4:** tests PASS; `npx vitest run tests/unit/mystery-egg* tests/unit/game-shell*` still PASS; tsc clean.
- [ ] **Step 5:** commit `feat(home): door to the games room and parent chrome in the workshop (H1 T2)`.

### Task 3: Games room re-skin and its way back

**Files:**
- Create: `src/worlds/gamesRoomBackdrop.ts`
- Modify: `src/worlds/MapScene.ts` (`preload()` queues `bg-games-room` when the texture is missing; `create()` draws it under everything, vector backdrop only when the texture is missing; chrome: no `onSwitchProfile`, egg button returns to `HOME_SCENE`), `src/ui/hud.ts` (`onSwitchProfile` optional; pill omitted when absent; egg button aria-label from `he.json` `mysteryEgg.backToWorkshop`), `src/content/i18n/he.json` (`"backToWorkshop": "חזרה לסדנה של ביפ"`)
- Test: `tests/unit/home-workshop.gamesRoom.test.ts`

**Interfaces (Produces):**
- `GAMES_ROOM_BG = { id: 'bg-games-room', w: 1280, h: 800 }`; `coverRect(viewW: number, viewH: number, srcW = 1280, srcH = 800): { x: number; y: number; scale: number; visible: { x0: number; x1: number; y0: number; y1: number } }` — scale = max(viewW/srcW, viewH/srcH), image centred; `visible` in source px.
- URL of the file: `import.meta.env.BASE_URL + homeGamesRoomManifest path` (`art/mystery-egg/bg-games-room.webp`); read the path from `src/content/homeGamesRoomAssets.json` (do not edit `assets.ts`).

- [ ] **Step 1: failing tests** (`[AC-05]`, `[AC-07]`):
  - `coverRect(1280, 800)` → scale 1, x 0, y 0, visible 0..1280 × 0..800.
  - `coverRect(800, 1280)` → scale 1.6, visible.x0 = 390, x1 = 890, y0 = 0, y1 = 800.
  - `coverRect(1000, 1000)` → no letterbox: scale·800 ≥ 1000 and scale·1280 ≥ 1000; visible within the source.
  - `renderMapChrome` without `onSwitchProfile` has no `switch-profile-btn`; with `onMysteryEgg` the `mystery-egg-btn` has aria-label `חזרה לסדנה של ביפ`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement; in `MapScene` keep `setAppScreen('map')`, every world, picker and pin unchanged; `onMysteryEgg` → `transitionTo(this, HOME_SCENE, { style: 'fade' })`; drop `onSwitchProfile`.
- [ ] **Step 4:** tests PASS; tsc clean.
- [ ] **Step 5:** commit `feat(home): games room = map on bg-games-room, egg button back to the workshop (H1 T3)`.

### Task 4: Workshop play counts as learning time

**Files:**
- Create: `src/game/learningTime.ts`
- Modify: `src/pwa.ts` (`getAppScreen(): AppScreen`, updated in `setAppScreen`), `src/game/createGame.ts` (install the clock once after the game is created)
- Test: `tests/unit/home-workshop.learningTime.test.ts`

**Interfaces (Produces):**
- `LEARNING_TIME_SCREENS: readonly AppScreen[] = ['mystery-egg', 'mystery-egg-build']`; `isLearningTimeScreen(screen: AppScreen): boolean`.
- `class WorkshopLearningClock { constructor(deps: { screen: () => AppScreen; createSession: () => LearningSession; persist: () => void; hasProfile: () => boolean }); second(): void; interaction(): void; setHidden(hidden: boolean): void }` — on `second()`: while the screen is a learning screen and a profile is selected, create a session on entry (one per continuous visit), `tick(1)`, `persist()`; on leaving, `exit()` and drop the session. `interaction()` forwards `reportInteraction()`; `setHidden` forwards and is remembered for the next session.
- `installWorkshopLearningClock(game: Phaser.Game, context: AppContext): void` — `setInterval(second, 1000)`, `pointerdown` on `game.canvas` → `interaction()`, `visibilitychange` → `setHidden(document.hidden)`; `createSession: () => context.createLearningSession()`.

- [ ] **Step 1: failing tests** (`[AC-09]`), with a fake clock and a real `ProfileState`/settings (`learnMinutes`/`leisureMinutes` defaults from `src/core/storage/schema.ts`):
  - `isLearningTimeScreen` true for `mystery-egg`, `mystery-egg-build`; false for `map`, `profile`, `parent`, `loading`, `colouring`, `stickers`, `wardrobe`.
  - enabled: 60 qualifying seconds on `mystery-egg-build` with an interaction every 5 s → `activeSec` 60 and `balanceSec` = floor(60 · leisureMinutes / learnMinutes) (the engine's ratio, unchanged).
  - disabled (`timeEarning.enabled: false`): same run → `balanceSec` 0, `activeSec` 0.
  - idle beyond `idleSeconds` → no further accrual; hidden → no accrual; on `map` → no accrual and no session created; leaving and re-entering creates a new session.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement; `createGame` calls `installWorkshopLearningClock(game, context)` (skip under unit tests — `createGame` is only run in the browser).
- [ ] **Step 4:** tests PASS; tsc clean; `npx vitest run tests/unit/leisure*` (or the leisure engine tests) unchanged.
- [ ] **Step 5:** commit `feat(home): workshop play earns learning time (H1 T4)`.

### Task 5: E2E helpers through the door, migrate existing specs

**Files:**
- Modify: `tests/e2e/helpers/journey.ts` (`enterHomeByTap`, `enterMapByTap` via the door), `scripts/affected-e2e.mjs` (rule `home-workshop`), tests that assumed the old navigation: `tests/e2e/game-shell.journey.spec.ts`, `tests/e2e/game-shell.nits.spec.ts`, `tests/e2e/mystery-egg.journey.spec.ts` (only the hub-back test at ~L164-172; leave lines #128 edits alone), `tests/e2e/workshop-features.spec.ts` / `workshop-free-placement.spec.ts` (only if they fail), `tests/e2e/parent-longpress-gate.spec.ts` (marker `home-chrome` instead of `switch-profile-btn`; this spec was later deleted with the hold, #138), `tests/e2e/wardrobe.journey.spec.ts`, `tests/e2e/wardrobe.pass2.spec.ts` (profile switch: egg button → workshop → hub `backBtn` → profile select)
- Test: these specs themselves

**Interfaces (Produces):**
- `enterHomeByTap(page, profile, opts?: JourneyOptions): Promise<void>` — goto `./?e2e=1`, seed time earning, `beforeProfileTap`, real profile click, `waitForScene('MysteryEggScene')`. Does not skip the intro.
- `tapGamesDoor(page): Promise<void>` — wait until the hub info is ready and not `hub`; if `phase === 'intro'` tap `rects.skipBtn`; wait `phase === 'map'` and `rects.gamesDoor`; real click at its centre.
- `enterMapByTap(page, profile, opts)` = `enterHomeByTap` → `tapGamesDoor` → `waitForScene('MapScene')` → `beforeEnter`.
- Specs that test the first-visit intro from the egg button switch to `enterHomeByTap` (the hub is reached directly).

- [ ] Change the helper; run the smoke set `npx playwright test tests/e2e/journey.spec.ts tests/e2e/hud.spec.ts --workers=2` → PASS.
- [ ] Run the Mystery Egg/shell/workshop/parent/wardrobe specs above with `--workers=2`; fix the navigation assumptions only (no behaviour changes); re-run → PASS.
- [ ] `npm test`, tsc, build, `npm run check:ac`; commit `test(home): journeys enter the games room through the workshop door (H1 T5)`; push.

### Task 6: New H1 e2e and AC coverage

**Files:**
- Create: `tests/e2e/home-workshop.journey.spec.ts`, `tests/e2e/home-workshop.parent.spec.ts` (no `?e2e=1`)
- Modify: `docs/specs/home-workshop.md` (`Pass in progress: 1`), `scripts/affected-e2e.mjs` (both specs in the `home-workshop` rule; `src/game/homeRoutes.ts`, `src/game/learningTime.ts`, `src/games/mysteryEgg/homeDoor.ts`, `src/worlds/gamesRoomBackdrop.ts`, `tests/(unit|e2e)/home-workshop*` select them)

- [ ] `[AC-11]` (both orientations): profile-a → `MysteryEggScene` (not `MapScene`) → skip intro → door → `map.door === 'open'` observed → `MapScene` → `shadow-match` via its building (picker if any) → `ShadowScene` → `hud-back` → `MapScene` → `mystery-egg-btn` → `MysteryEggScene`. Covers `[AC-01]`, `[AC-03]`, `[AC-06]`, `[AC-07]`.
- [ ] `[AC-04]` profile-b (age 2) fresh: the door opens the games room with no progress.
- [ ] `[AC-03]` door tap during the intro does nothing (still `MysteryEggScene`, door closed).
- [ ] `[AC-07]` hub `backBtn` → profile select; games room has no `switch-profile-btn`.
- [ ] `[AC-08]` (parent spec, no hooks): profile → `home-chrome` visible → tap `parent-gate-btn` → multiplication gate → cancel → `home-chrome` back; tap again → solve the gate → settings → exit → `home-chrome` back (the 3 s hold was dropped, #138).
- [ ] `[AC-10]` `./?level=20` still boots `WorkshopL20Scene` without the profile screen (the existing preview-route spec covers the hash and launchQueue).
- [ ] Run both new specs `--workers=2` → PASS; `npm run check:ac` → PASS with Pass 1; commit, push.

### Task 7: Docs and screenshots

**Files:** `docs/specs/mystery-egg.md`, `docs/specs/game-shell.md`, `docs/specs/parent-longpress-gate.md` (journey/entry text, AC-13/AC-15 now on the workshop chrome, decided by the owner 2026-12-01; changelog lines), `docs/ARCHITECTURE.md` or `docs/WORLDS.md` (one line on home vs games room if a navigation section exists), `tools/art-preview/shoot-in-game.mjs` (add a `home` frame), `docs/screenshots/`.

- [ ] Edit docs; shoot `home` and `map` frames at 1280x800 and 800x1280; inspect them (door does not cover a tile, backdrop centre calm, no clipping); commit, push.

### Task 8: Verify, review, ready

- [ ] Full gate: `npm test`, tsc, build, `npm run check:ac`, `npx playwright test --workers=2` (flakes re-run alone with `--workers=1 --last-failed`).
- [ ] Code-review subagent on `git diff c5d0e4f...HEAD` (+ media merge); fix Critical/Important with TDD; note them in the PR body.
- [ ] CI green on the head (waits < 10 min; one `gh run rerun --failed` on an e2e failure, then investigate); `gh pr ready`. Do not merge.

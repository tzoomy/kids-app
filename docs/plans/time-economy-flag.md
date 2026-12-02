# Time-economy feature flag Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pause the earned-leisure-time economy behind one build-time flag (`TIME_ECONOMY_ENABLED = false`), so the child sees no time UI and meets no lockout, and re-enabling later is a one-line change.

**Architecture:** `src/config/features.ts` holds the const plus a tiny runtime override. `isTimeEarningEnabled()` in `src/core/storage/schema.ts` (already the single runtime gate that every scene, HUD, engine and session reads) ANDs the flag with the persisted parent setting `settings.timeEarning.enabled`. The parent area hides the time settings and readouts while the flag is off. All economy code stays. Unit tests force the flag on via a vitest setup file; e2e specs force it on with `?e2e=1&timeEconomy=1` (ignored without `e2e=1`).

**Tech Stack:** TypeScript, Vite, Phaser, Vitest (jsdom), Playwright.

**Spec:** none (small flag PR). Decision: Maor, 2026-12-01 23:45 Asia/Jerusalem, pause the mechanism until the game is finished, then add it back; 23:46 simplification: nobody uses the app yet, so no saves, progress or backward compatibility to preserve (no migration code, no migrate tests, minimal override machinery). Brief: `/workspace/wt-time-flag-notes/brief.md`.

## Global Constraints

- Re-enabling is one line: `TIME_ECONOMY_ENABLED = true` in `src/config/features.ts`.
- Keep the setting `settings.timeEarning.enabled` and all economy code (engine, sessions, clock, chips, parent fields). Do not delete.
- Leisure games (colouring, stickers, wardrobe, bubbles, ...) stay freely playable with the flag off: no balance needed, no time-up, no low-balance warning.
- `timeEconomy=1` is honored only together with `e2e=1`.
- No migration code or tests. Code, comments, commits and PR text in English; child-facing Hebrew feminine singular.
- Merge `main` into the branch, never rebase or force-push. Do not touch PR #129 or the `wt-home-h1` / `wt-engine-p2` clones.

## Audit result (done while planning)

Almost every gate already reads `isTimeEarningEnabled`: `engine.earnParticipation` (returns early), `AppContext.isTimeEarningEnabled` / `createLeisureSession` (`spendingEnabled`), `MapScene` (leisure entry + `showTime`), `main.ts` profile-select `showTime`, `MysteryEggScene` home chrome, every learning-game HUD (`showTime: this.context.isTimeEarningEnabled()`), Colouring/Bubbles `isLow`, `stickerLeisureMode`. So ANDing the flag into the helper switches all of them. What bypasses the helper and needs its own edit:

- `src/ui/parent.ts`: the four time fields, `participationTotal / balance / earnedToday` readout, per-profile balance note, "reset balance" and "+5 minutes" buttons (all time-economy, always rendered today).
- `normalizeSettings` and parent `captureTimes` call `isTimeEarningEnabled(settings)` to *persist* the parent setting; with the flag ANDed they would overwrite the stored parent setting with `false`. They must read the raw setting instead (`isTimeEarningSettingOn`).
- `WorkshopLearningClock` ticks a `LearningSession`; the engine gate makes accrual a no-op and it renders no chip: confirm by test, no code change expected.

## File Structure

- Create `src/config/features.ts`: `TIME_ECONOMY_ENABLED`, `timeEconomyEnabled()`, `setTimeEconomyOverride()`, `applyE2eTimeEconomyOverride(search)`.
- Create `tests/setup/timeEconomyOn.ts`: vitest setup, forces override `true` before each test, resets to `null` after.
- Modify `vitest.config.ts` (`setupFiles`), `src/core/storage/schema.ts` (AND + `isTimeEarningSettingOn`), `src/main.ts` (call `applyE2eTimeEconomyOverride`), `src/ui/parent.ts` (hide time UI), `scripts/affected-e2e.mjs` (map the new spec and `src/config/`), `AGENTS.md` (one line: build flag), e2e helpers and the specs that exercise time.
- Create tests: `tests/unit/timeEconomy.flag.test.ts`, `tests/unit/timeEconomy.flagOff.test.ts`, `tests/unit/timeEconomy.parent.test.ts`, `tests/e2e/time-economy-flag.spec.ts`.

## Review Focus

- Flag off + parent setting on must still be off (AND, not OR): tested in Task 1.
- Persisting settings with the flag off must not erase the parent's stored `enabled` choice: tested in Task 1.
- `?timeEconomy=1` without `e2e=1` (a real URL) must not turn the economy on: tested in Task 2.
- Parent screen with the flag off must keep the Workshop settings (markers, snap magnet, speed) and still save them without the time inputs: tested in Task 3.
- A leisure game (colouring/bubbles) with 0 balance and the flag off must never end or warn: tested in Task 4.

---

### Task 1: Flag, override, helper gate, unit-test setup

**Files:**
- Create: `src/config/features.ts`, `tests/setup/timeEconomyOn.ts`, `tests/unit/timeEconomy.flag.test.ts`
- Modify: `src/core/storage/schema.ts` (~l.112-125), `vitest.config.ts`

**Interfaces:**
- Produces: `export const TIME_ECONOMY_ENABLED = false`; `timeEconomyEnabled(): boolean` (override if not null else the const); `setTimeEconomyOverride(v: boolean | null): void`; in schema `isTimeEarningSettingOn(settings): boolean` (the raw parent setting) and `isTimeEarningEnabled(settings): boolean` = `timeEconomyEnabled() && isTimeEarningSettingOn(settings)`.

- [ ] **Step 1: Write the failing test** `tests/unit/timeEconomy.flag.test.ts` (own `afterEach(() => setTimeEconomyOverride(null))`; `beforeEach` sets the override it needs):
  - `[flag] default build const is off`: override `null` → `timeEconomyEnabled() === TIME_ECONOMY_ENABLED` and `TIME_ECONOMY_ENABLED === false`.
  - `override true/false/null`: forces on/off/back to const.
  - `isTimeEarningEnabled is the AND`: with `settingsWith(true)`: override false → false; override true → true; with `settingsWith(false)` + override true → false.
  - `normalizeSettings keeps the stored parent setting while the flag is off`: override false, `normalizeSettings(settingsWith(true)).timeEarning.enabled === true`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/timeEconomy.flag.test.ts`. Expected: FAIL (module `@/config/features` missing).
- [ ] **Step 3: Implement** `src/config/features.ts` (const with a comment: set `true` to bring the economy back; module-level `let override: boolean | null = null`); in `schema.ts` add `isTimeEarningSettingOn` (old body) and rewrite `isTimeEarningEnabled` as the AND; `normalizeSettings` uses `isTimeEarningSettingOn`. Create `tests/setup/timeEconomyOn.ts` (`beforeEach(() => setTimeEconomyOverride(true)); afterEach(() => setTimeEconomyOverride(null))`, imports from `vitest`) and register it in `vitest.config.ts` `test.setupFiles`. Tests that need off call `setTimeEconomyOverride(false)` in their own `beforeEach` (runs after the setup's).
- [ ] **Step 4: Run** the new test plus `npx vitest run tests/unit/timeEarning.test.ts tests/unit/leisureEngine.test.ts tests/unit/leisureSession.test.ts tests/unit/learningSession.test.ts`. Expected: PASS (existing tests run with the flag forced on).
- [ ] **Step 5: Commit** `feat(time): build-time TIME_ECONOMY_ENABLED flag ANDed into isTimeEarningEnabled`.

### Task 2: E2E-only URL override

**Files:** Modify `src/config/features.ts`, `src/main.ts` (call once at startup, before the store/context read the helper); extend `tests/unit/timeEconomy.flag.test.ts`.

**Interfaces:** Produces `applyE2eTimeEconomyOverride(search: string): void` — if `new URLSearchParams(search)` has `e2e=1` AND `timeEconomy=1`, call `setTimeEconomyOverride(true)`; otherwise do nothing.

- [ ] **Step 1: Failing tests** (override reset to `null` first): `?e2e=1&timeEconomy=1` → `timeEconomyEnabled()` true; `?timeEconomy=1` (no e2e) → still false; `?e2e=1` → false; `?e2e=1&timeEconomy=0` → false.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** and call `applyE2eTimeEconomyOverride(window.location.search)` at the top of `src/main.ts` (before `new Store` / context creation).
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(time): e2e-only ?timeEconomy=1 override`.

### Task 3: Parent area hides the time economy while the flag is off

**Files:** Modify `src/ui/parent.ts` (lines ~162-165 fields, ~219-225 capture, ~243 balance note, ~375-395 readout and the reset/+5 buttons); Test `tests/unit/timeEconomy.parent.test.ts` (look at `tests/unit/parent-profile.wiring.test.ts` / `workshop-free-placement.parent.test.ts` for how the parent screen is rendered under jsdom).

**Interfaces:** Consumes `timeEconomyEnabled()` (Task 1). Hidden when off: the four number fields (learn minutes, leisure minutes, daily cap, idle seconds), per-profile balance note, participation/balance/earned-today readout, reset balance and +5 minutes buttons. Always visible: markers, snap magnet, game speed, profile name/age/language/difficulty/reset progress, build info.

- [ ] **Step 1: Failing tests:** override false → rendered parent screen has no `input[type=number]` time fields, no text of `t.balance`/`t.participationTotal`, no `[data-testid=parent-profile-reset-balance]`, no `plus-five-*`, but still has `parent-always-markers`, `parent-snap-magnet`, `parent-game-speed`; saving (the capture path) with the fields absent keeps `learnMinutes`/`leisureMinutes`/etc. unchanged and keeps the stored `timeEarning.enabled === true`. Override true → all of them present (existing behavior).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement:** wrap the four fields and time readouts in `if (timeEconomyEnabled())`; `captureTimes` reads the inputs only when they exist; persist `timeEarning: { enabled: isTimeEarningSettingOn(state.settings) }` (not the ANDed helper).
- [ ] **Step 4: Run** the new test and `tests/unit/parent-profile*.test.ts tests/unit/workshop-free-placement.parent.test.ts tests/unit/home-workshop.*.test.ts`. Expect PASS.
- [ ] **Step 5: Commit** `feat(time): hide time-economy settings and readouts in the parent area while paused`.

### Task 4: Flag-off behaviour tests across the gates

**Files:** Create `tests/unit/timeEconomy.flagOff.test.ts` (override `false`, parent setting `true` everywhere, to prove the AND). Fix any gate the tests expose.

- [ ] **Step 1: Failing/characterizing tests**, one per gate: `earnParticipation` leaves balance/active/earned unchanged; `LearningSession` ticks and `complete()` accrue nothing; `AppContext.createLeisureSession()` with `balanceSec = 0` ticks 30 s: `endedNow` never true, `inGrace` false; `AppContext.isTimeEarningEnabled()` false; `profileSelect` entries render no `⏳` chip when built the way `main.ts` builds them (`showTime: isTimeEarningEnabled(state.settings)`); `WorkshopLearningClock` over several ticks changes no balance; Colouring/Bubbles `isLow` paths are driven by `isTimeEarningEnabled` (assert via the existing pure helpers or the wiring-test pattern in `tests/unit/leisure-colouring.wiring.test.ts`); `stickerLeisureMode(true, false)` is not `'earn'`.
- [ ] **Step 2: Run.** Expected: mostly PASS already (gates exist); any FAIL is a missed gate: fix it in the owning file with the smallest edit.
- [ ] **Step 3: Commit** `test(time): flag-off unit coverage (no accrual, no lockout, no chip)`.

### Task 5: E2E wiring and the flag-off spec

**Files:** Modify `tests/e2e/helpers/journey.ts` (`enterHomeByTap` etc. goto `./?e2e=1&timeEconomy=1`), every spec that exercises time (see list: `journey`, `hiding`, `hud`, `parent-profile`, `leisure-colouring.*`, `balloon-pop.journey`, `who-lives-here.journey`, `picnic-train.*`, `sorting-beds.*`, `word-train`, `letter-monster`, `magic-magnet`, `number-bridge`, `potion-lab`, `seed-to-flower`, `sink-or-float`, `shadow-match`, `travel-suitcase`, `station-trail`, `kitchen-orchestra.picker`, `portrait-topbar.phone`): change `goto('...?e2e=1')` to also send `&timeEconomy=1`. Specs that pass `timeEarningEnabled: false` also keep `timeEconomy=1`. Specs with no `e2e=1` (gate tests) stay as is. Create `tests/e2e/time-economy-flag.spec.ts`; add it to `scripts/affected-e2e.mjs` `GAME_RULES` (match `/^src\/config\//`, the new spec, `schema.ts`/`parent.ts` stay in their own rules) so `tests/unit/affectedE2e.test.ts` passes.

- [ ] **Step 1: Write the new spec first** (`?e2e=1` WITHOUT `timeEconomy=1`, `seedTimeEarningEnabled(page, true)` so the parent setting is on): enter home by real taps, open a leisure game (colouring) and a learning game, assert `[data-testid="leisure-balance"]` (check the real testid in `src/ui/hud.ts`) count 0 on profile select/home/map/game, no time-up/low-balance element, game stays playable after waiting past a grace period at balance 0. Run it: it should already pass after Tasks 1-3 (flag off); also assert one test with `&timeEconomy=1` shows the chip, proving the override works.
- [ ] **Step 2: Update helpers and specs; run the affected specs** with `--workers=2` (list from `node scripts/affected-e2e.mjs --base origin/main`), fix failures. A spec failing only because it expects a chip means it missed the URL param.
- [ ] **Step 3: Commit** `test(time): e2e specs run with the economy forced on; add flag-off spec`.

### Task 6: Docs and final verification

**Files:** Modify `AGENTS.md` (the product line: paused behind the build flag `TIME_ECONOMY_ENABLED` in `src/config/features.ts` AND `settings.timeEarning.enabled`), `CLAUDE.md` is not touched.

- [ ] Run the full local checks: `npm test`, `npx tsc -p tsconfig.json --noEmit`, `npm run build`, `npm run check:ac`, Playwright `--workers=2` (full suite before ready; use `playwright.h1t5.config.ts`-style custom port only if port 4173 is taken by another clone's preview: this clone's own config must not reuse another clone's server — check `lsof -i :4173` first).
- [ ] Commit, push, update the PR body, request the review (superpowers:requesting-code-review), fix findings TDD, watch CI.

## Progress log

- [x] T1  - [x] T2  - [x] T3  - [x] T4  - [x] T5  - [x] T6. Review fixes: parent defaults note and reset-progress hint no longer mention the paused time economy (TDD).

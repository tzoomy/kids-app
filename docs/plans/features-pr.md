# Workshop features PR (magnet, speed, rotate, #125 follow-ups) — implementation plan

> **For agentic workers:** execute inline, one item at a time, TDD (red first, actually run red), commit + push after each item (merge `main` if needed, never rebase or force-push). Progress is tracked in `docs/specs/workshop-features.progress.md` (the repo's established progress file; update it after every item).

**Goal:** the four items of `/workspace/workshop-v5-notes/pr-d/brief.md`, resumed by `brief2.md`.
**Architecture:** shared Phaser-free engine under `src/games/mysteryEgg/workshop/freePlacement/` and `src/games/mysteryEgg/gameSpeed.ts`; thin scene wiring in `MysteryEggBuildScene.ts` (L1) and `WorkshopL20Scene.ts` (L20); settings in `src/core/storage/schema.ts`.
**Tech Stack:** TypeScript, Phaser 3 (Matter), Vitest, Playwright.
**Spec:** `docs/specs/workshop-features.md` (ACs `[AC-01]`..`[AC-18]`, enforced by `npm run check:ac`).

## Global Constraints
- English code/docs/PR; child-facing Hebrew feminine singular. No edits to `/workspace/kids-app` or `/workspace/gemini-expert`. Merge, never rebase or force-push. Do not merge the PR.
- Real-tap e2e, `?e2e=1` hooks only seed/read, parent gate tests without `?e2e=1`, no `goToScreen` in AC tests. New spec files map in `scripts/affected-e2e.mjs` (`GAME_RULES`) and `tests/unit/affectedE2e.test.ts`.
- Engine `timeScale` stays 1.25; the speed is a playback rate (`SPEED_STEP_RATE` slow 0.75 / normal 1 / fast 1.5).

## Review Focus
- A malformed stored `snapMagnet` / `gameSpeed` must never turn the magnet off or break a run (tested in the settings tests).
- A stopped PreloadScene must not start the map from its 12 s safety timer later (AC-16 test).
- A rejected rotation must leave the angle, body and shadow untouched (AC-12 test).
- The handle must never overlap-steal a part grab (AC-14 e2e: a tap on the part itself still works).
- Resize/rotate of the device re-applies the 48 CSS px handle size (AC-13).

---

### Item 1: Snap magnet switch (finish and verify)
**Files:** `tests/e2e/workshop-features.spec.ts`, `scripts/affected-e2e.mjs`, `tests/unit/affectedE2e.test.ts`, spec/progress.
- [ ] Run the magnet unit and e2e tests in both projects (`--workers=2`); fix portrait failures if any.
- [ ] Add the `workshop-features` rule to `GAME_RULES` (src/ui/parent.ts, schema.ts and `tests/(unit|e2e)/workshop-features` select `tests/e2e/workshop-features.spec.ts`) plus its unit assertion; run `affectedE2e.test.ts`.
- [ ] Commit + push; progress file.

### Item 2: Game speed (finish and verify) + voice rate table
**Interfaces:** `VOICE_RATE_BY_SPEED: Record<GameSpeed, number>` = slow 1.0, normal 1.2, fast 1.2 in `src/games/mysteryEgg/speech.ts`; `gameSpeechRate(speed): number`; `eggSpeechRequest(lineId, kind, speed?: GameSpeed)` (slide rate stays 1.0 at every speed). Marked **pending owner confirmation** in code and spec.
- [ ] Red: replace the AC-09 "voice independent of the speed" test with the table test (slow 1.0, normal/fast 1.2, malformed speed = 1.2, slide always 1.0) and a source-level check that the table is the only place that mentions speed in `speech.ts`. Run it red.
- [ ] Implement the table; pass `speed.gameSpeed` from both scenes' speech calls (grep `eggSpeechRequest`); keep default behaviour identical.
- [ ] Update the spec (voice paragraph, pending owner confirmation, per-speed time table from the sim output, changelog).
- [ ] Verify: L20 sim50 (`workshop-l20.sim50`) and `workshop-features.sim` at three speeds; e2e speed tests.
- [ ] Commit + push; progress file.

### Item 3: Rotate affordance + plank handle discoverability
**Files:** create `freePlacement/rotation.ts`, `freePlacement/rotateLayout.ts`, `workshop/rotateHandleView.ts` (Phaser); modify `MysteryEggBuildScene.ts`, `WorkshopL20Scene.ts`, `machine.ts` (`placeRampAt` angle), `layout`/`l1Board.ts`, `createGame.ts` (seed hook), `types.ts`; tests `tests/unit/workshop-features.rotation.test.ts`, e2e additions.
**Interfaces (Phaser-free):**
- `type PartRotation = {mode:'fixed'} | {mode:'angles'; snapAngles: readonly number[]} | {mode:'flip'}`
- `rotationOf(snapAngles?: readonly number[]): PartRotation`; `isRotatable(r): boolean`; `levelRotation(levelNo: number, kind: string): PartRotation` (L1 ramp fixed `[0]`, L20 ramp flip, unknown fixed).
- `nextAngle(angles: readonly number[], current: number, dir?: 1 | -1): number` (wraps; off-list current goes to the nearest entry first); `nearestAngle(angles, deg)`; `dragAngle(angles, startAngle, center, startPointer, pointer): number`.
- `rotatePolygonShape(shape: Shape, deg: number): Shape`; `rotateTo(args: {ctx: LegalityContext; at: Point; angle: number; surfaces?: Surface[]}): {ok:true; angle:number; y?:number} | {ok:false; reason: IllegalReason | 'no-surface'|'overhang'}`.
- `handleLayout(args: {rotation: PartRotation; placed: boolean; box: Box; cssPerBoard: number}): {x:number;y:number;w:number;h:number} | null` (top-right corner of the part box, side >= 48 CSS px in board px, clamped to the board; null when fixed or in the tray).
- [ ] Red unit tests (AC-11 stepping/wrap/data, AC-12 legality with rotated polygon and rejection leaves state, AC-13 layout at 1280x800/1180x820/820x1180/800x1280). Run red.
- [ ] Implement the three modules; green.
- [ ] Red e2e (AC-14 with `seedRotatableRamp(angles)`: hidden on plain L1 and in the tray, shows after placing the seeded ramp, tap steps and wraps, handle drag snaps, an illegal rotation is rejected with the cue and the angle stays, first selection pulse; AC-15 L20 flip handle). Run red.
- [ ] Wire the Build scene (selection = last touched placed rotatable part; handle view with pulse + hint on first selection; angle committed synchronously; `Machine.placeRampAt(pose, angle)`; hook field `rotate`; seed hook under `?e2e=1`) and the L20 flip handle (same view, flip mode). Re-apply size on resize.
- [ ] Spec: investigation result (what exists vs not), data shape, hide-not-locked rationale, Gemini art list, changelog.
- [ ] Commit + push; progress file.

### Item 4a: PreloadScene race
**Files:** `src/main.ts`, `src/anim/PreloadScene.ts`, `src/game/launchScenes.ts` (new: `LAUNCH_STOP_SCENES`), tests `tests/unit/workshop-features.launch.test.ts`, e2e.
- [ ] Red: unit (the stop list contains `PreloadScene`; PreloadScene's SHUTDOWN marks it started and clears the 12 s safety timer so a stopped preload can never start a scene) and e2e (art request delayed with `page.route`, profile picked, `location.hash = '#/workshop/20'` during preload, ends on `WorkshopL20Scene`, `MapScene` never active, still true after the preload would have finished). Run red.
- [ ] Implement: `pickProfile` else branch stops `PreloadScene` (use the shared list), PreloadScene shutdown guard.
- [ ] Commit + push; progress file.

### Item 4b: profile-b map-hash e2e
- [ ] e2e: enter the map with `profile-b`, hash launch `#/workshop/20` from the map, assert L20 runs and the persisted/current profile is still `profile-b` (hook `getActiveScenes` + the profile read via the app context hook or the scene's info). Lock-in test; run it (expected green: it protects `launchProfileId`).
- [ ] Commit + push; progress file.

### Item 5: Verify, review, PR
- [ ] `npm test`, `npx tsc --noEmit -p tsconfig.json`, `npm run build`, `npm run check:ac`, L20 sim50 + L1 sim per speed, `npx playwright test <affected specs> --workers=2` (both projects). Report actual output.
- [ ] Code-review subagent on the whole diff vs main; fix valid findings with TDD; list them in the PR body.
- [ ] Merge `origin/main` if behind; push; update the PR body; watch CI (waits < 10 min); on one e2e failure `gh run rerun --failed`; then retitle without WIP and `gh pr ready`. Do not merge.

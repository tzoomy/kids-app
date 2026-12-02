# Plan — PR-H2: shared Workshop chrome kit, Shadow Match as the proof game

Spec: `docs/specs/home-h2.md` (ACs). Branch `feat/home-chrome-kit` from `origin/main` @ fa07d74 (#129). Implementers and reviewers run on sonnet. Local e2e: `playwright.h2.config.ts` (git-excluded, port 4593, builds first). Never run `npm run build` while that preview serves `dist`.

## Tasks (vertical TDD slices: red test first, then code)

1. **T1 — registry (AC-02, AC-14).** `src/content/gameHints.ts` (Phaser-free): `GAME_HINT_IDS` over `PickerGameId`, `gameHintLineId`, `isGameHintDelivered(id)` (reads `allVoiceIds()`). Unit tests.
2. **T2 — pure kit (AC-01, AC-05).** `src/ui/chromeKit.ts`: `kitPlacement`, `KIT_BUTTON_CSS_PX`, the guarded `wiggle`. Unit tests at the five viewports.
3. **T3 — help playback (AC-03, AC-04).** `bipHelp(deps)` in `chromeKit.ts` over an audio interface: delivered → stop + play; missing → wiggle only; rejection swallowed; no console output. Unit tests with a fake audio and a console spy.
4. **T4 — hud.ts wrapping (AC-06).** `RestaurantHud` opts `backButton` / `helpButton` (default true), `kitHudOptions` (over `setRestaurantChrome`), chip through `isTimeEarningEnabled()`. Unit tests (jsdom).
5. **T5 — Phaser overlay.** `mountChromeKit(scene, opts)`: back button (`makeButton` + arrow icon), Bip (`createRobot`), hit zones, resize re-fit, art through `loadEggAssets`, read-hook state. Covered by the Shadow Match e2e.
6. **T6 — Shadow Match migration (AC-07..AC-13).** Layout reserves the bottom band and clears the back button; `ShadowScene` drops `showHelp` / help state, mounts the kit, `getShadowInfo().kit`; `shadow-match.md` updated (AC-18 reworded, AC-19 added); e2e helpers and the legacy help tests replaced; five-viewport e2e.
7. **T7 — checks, review, PR.** `npm test`, tsc, build, `check:ac`, affected e2e (`--workers=2`); whole-branch review on sonnet; fix Critical/Important findings with a test first; PR body update; `gh pr ready` only on green CI.

## Risks

- Bip's corner collides with Shadow Match's last row: the layout reserves a bottom band (AC-07).
- Hint clips not recorded: wiggle only (AC-04, AC-09); clip entries wired later.
- The brief says 20 hints, the catalog has 19: registered 19, flagged to the lead.

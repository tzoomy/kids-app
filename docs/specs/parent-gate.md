# `parent-gate` — Parent button: tap to the multiplication gate

Status: **approved** (decided by Maor, 2026-12-02: the 3-second parent hold is dropped; a tap opens the multiplication gate, then the parent settings).
Pass in progress: **1** (`none` until implementation starts, then `1`, then `2`; read by `npm run check:ac`).

This is infrastructure, not a game: it has no learning goals, difficulty curve, leisure rules, art, or voice. The sections of `docs/specs/TEMPLATE.md` that do not apply are marked "not applicable" instead of being dropped, so the shape stays comparable. The same behaviour applies to age 2 and age 5 (the gate is for the parent). This spec was `parent-longpress-gate` (the 3-second hold, 2026-11-13 to 2026-12-02); see the changelog.

## Summary

The `🔒 parent area` button (`parent-gate-btn`) is a normal button. A tap (or a keyboard / assistive click) opens the multiplication gate. A correct answer opens the parent settings; a wrong answer or cancel returns to the screen the tap started on. There is no hold, no progress bar, and no path to the settings that skips the question.

## Learning goals

Not applicable. The multiplication question keeps the parent area out of the girls' reach.

- **Age 2:** same as age 5.
- **Age 5:** same as age 2.

## World and why

- **World:** none (shell chrome).
- **Why:** one parent entry point on every screen that shows the button, with one gate.

## Mechanic

The target is `parent-gate-btn` on two screens: profile select (`src/ui/profileSelect.ts`) and the workshop home top bar `home-chrome` (`renderHomeChrome` in `src/ui/hud.ts`, hidden while the intro and entry slides show). The games room (`renderMapChrome`) and every game HUD have no parent button (2026-12-09).

1. **Tap.** A `click` on the button calls `onParent`, which `main.ts` wires to `openParentGate(onDone)`: the multiplication gate (`renderParentGate` in `src/ui/parent.ts`, "a × b" with a and b in 3..9).
2. **Correct answer.** Opens the parent settings. Exit or Save calls the same `onDone`, which returns to the screen the tap started on (profile select, or the workshop home restarts).
3. **Wrong answer or cancel.** Calls `onDone` at once: back to the screen the tap started on. No lockout.
4. **No hold.** Pressing longer is just a slower tap: nothing happens until the release's `click`, which opens the gate.
5. **`?e2e=1` bypass.** Unchanged: under `?e2e=1` a tap skips the question and opens the settings (test-only, `main.ts` `openParentGate`). The tests of this spec run **without** `?e2e=1`.

## Difficulty curve

Not applicable.

## Leisure

Not applicable. The parent button neither earns nor spends leisure time.

## Player journey from the map

Profile select → tap `parent-gate-btn` → multiplication gate → correct answer → parent settings. Or: profile → workshop home → tap the same button in the top bar → the same gate. Exiting the settings returns to where the tap started.

- Map building hit target: not used (the button is DOM).
- `data-testid`s: `parent-gate-btn`, `parent-exit-btn` (the settings screen), `profile-a`.
- Seed and read hooks: **none** for AC-03 (real taps, no `?e2e=1`). AC-04 reaches the workshop home by real taps under `?e2e=1`, then drops the query with `history.replaceState` (no reload) so the real gate shows, and reads the existing hooks installed at boot: `getActiveScenes`, `getBuildingHit`, `getMysteryEggInfo` (games door). No new hook.

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | A click on `parent-gate-btn` on profile select and the workshop home top bar calls `onParent` exactly once; a press held for more than 3 s and then released does the same (one call, from the click) and adds nothing to the button | 1 | unit | @single-orientation | |
| AC-02 | The multiplication gate: a correct answer calls its success callback (the settings); a wrong answer or cancel calls its cancel callback and never the success one | 1 | unit | @single-orientation | |
| AC-03 | A real tap on the profile-select parent button shows the multiplication gate (the settings stay closed); cancel returns to profile select; a correct answer opens the settings | 1 | e2e | @single-orientation | |
| AC-04 | No press on the gate (or any other shell DOM over the canvas: settings, credits, profile select, pickers, top bars) reaches the Phaser scene underneath. A real mouse tap on `כניסה` with the correct answer on the workshop-home gate opens the settings (the games-room gate and its 1280x800 case, `כניסה` over the art-studio building, are gone with the games-room parent button, 2026-12-09; the unit test of the shell's press guard still covers every shell screen), they stay open, and the active scenes do not change (no world starts) | 1 | unit, e2e | both | `getActiveScenes`, `getBuildingHit`, `getMysteryEggInfo` |

The workshop home's own tap → gate → cancel journey is `docs/specs/home-workshop.md` AC-08.

Test files (the file-name prefix is what `npm run check:ac` matches): `tests/unit/parent-gate.test.ts` (AC-01, AC-02), `tests/e2e/parent-gate.spec.ts` (AC-03), `tests/e2e/parent-gate.press-through.spec.ts` and `tests/unit/parent-gate.pressGuard.test.ts` (AC-04).

## Art, animation, and audio

Not applicable. No art, voice lines or manifest rows.

## Out of scope

- A different gate (a hold, a swipe, a PIN).
- Changing the `?e2e=1` bypass.
- New hooks under `?e2e=1`.

## Changelog

- `2026-11-13` — created as `parent-longpress-gate` from the approved idea (`docs/WORLDS.md` Infrastructure §1): a 3-second hold opened the settings directly, added alongside the multiplication gate — substantive
- `2026-11-14` to `2026-12-02` — Pass 1 of the hold (`src/ui/longPress.ts`), then several stall / late-release follow-ups (PRs #70, #129, #135) — minor
- `2026-12-02` — **Decided by the owner (Maor, 2026-12-02):** the 3-second parent hold is dropped. A tap opens the multiplication gate, then the settings; cancel returns to the screen the tap started on. Renamed `parent-longpress-gate` → `parent-gate`. Removed `src/ui/longPress.ts` (hold timer, binder, progress bar, post-commit late-release watcher, direct-settings revoke), `openParentSettingsDirect`, `onParentLongPress` / `onRequestParentSettings`, the `.shell-holdable` / `.shell-hold-progress` CSS and the `parent-gate-progress` element. The hold ACs (old AC-01..AC-09, AC-11..AC-15) are deleted; the new table is AC-01 (tap, unit), AC-02 (gate, unit) and AC-03 (old AC-10, tap → gate → settings / cancel, e2e). Follow-up #137 was closed as superseded — substantive
- `2026-12-02` — Fix for a #138 regression (QA 2a): at 1280x800 a correct answer on the games-room gate opened the art studio over the settings. Phaser listens for `mousedown` / `touchstart` on `window`, and the gate (unlike the settings screens and the picker) did not stop them, so the `כניסה` press also tapped the art-studio building under it. The shell now stops presses on all of its DOM in one place (`src/ui/pressGuard.ts`, installed on the shell root); the per-screen copies in the settings and the picker are removed. Added AC-04 and the hooks it reads (existing ones) — minor
- `2026-12-09` — the games-room HUD loses its parent button (the owner, 2026-12-09, `docs/specs/home-workshop.md`): the parent button is on the profile select and the workshop home only; the home's bar is hidden during the intro and entry slides — product change, decided by the owner

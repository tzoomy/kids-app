# workshop-features — progress (round 3 in progress; plan in `docs/plans/features-pr.md`)

Branch `feat/workshop-features-magnet-speed-rotate`, PR #126 (ready). Spec: `docs/specs/workshop-features.md`.

## Done (all verified; CI green on 699b0b4 before round 3)
- Item 1 snap magnet (AC-01..04): schema, migration, parent toggle, engine options, L1 and L20 wiring, unit + e2e.
- Item 2 game speed (AC-05..10): playback rate (slow 0.75 / normal 1 / fast 1.5) over the unchanged timeScale 1.25; voice rate table `VOICE_RATE_BY_SPEED` (slow 1.0, normal/fast 1.2, confirmed by the team lead 2026-11-30); per-speed sims in the spec.
- Item 3 rotation (AC-11..15): engine (`rotation.ts`, `rotateLayout.ts`), handle view, L1 fixture handle (`seedRotatableRamp`), L20 flip handle; hidden on fixed parts.
- Item 4 launch (AC-16, AC-17): PreloadScene stopped and its gate cancelled on a launch; profile-b lock-in.
- Code review round 2 fixes (refused tap, lost pointer, spec drift) and Grok round-3 items below.

## Round 3 (review `/workspace/grok-reviews/pr126.md`, APPROVE with small fixes)
1. DONE: a drag that starts on the L20 flip handle lifts the ramp, only a tap flips (`freePlacement/gesture.ts`, unit + real-drag e2e).
2. DONE: leaving the canvas mid rotate drag keeps the last legal snap angle (`createDragAngleTracker`, unit + e2e).
3. DONE: this file brought up to date.
4. DONE: AC-10 L1 presses Play and measures fast vs slow in wall clock (mutation-checked).
5. DONE: AC-16 waits on the `getPreloadInfo` hook (no fixed wait); this also found that stopping the preload dropped 192 of 309 art textures, so a launch is now handed to the preload instead (redirect).
6. DONE: AC-08 wording (0/10 per speed, 0/50 at normal).
7. DONE: `rotate.pulses` on the hook, AC-14 asserts exactly 3 pulses.
8. DONE: the L20 flip handle follows the ramp sprite's art size (unit + e2e).

## Round 3 addition (brief4)
- DONE: Gemini's icons merged and wired (handles via the manifest with code-drawn fallback, parent icons by path with emoji fallback); unit + e2e with and without the texture.

## Not done / out of scope
- Angles on the L20 ramp or in real L1/L20 gameplay (new sims needed): an open question in the spec.

Last verified command: `npx playwright test tests/e2e/workshop-features.spec.ts -g "leaving the canvas|rotate handle|flip handle" --workers=2` (7 passed).

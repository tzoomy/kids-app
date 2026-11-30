# workshop-features — progress (resumed; plan in `docs/plans/features-pr.md`)

Branch `feat/workshop-features-magnet-speed-rotate`. Spec: `docs/specs/workshop-features.md`.

## Done
- Spec written (all ACs, art list, open decisions).
- Item 1 snap magnet: AC-01, AC-02, AC-03, AC-04 (schema, migration, parent toggle, `resolveFreeDrop`/`resolveL20Drop` options, L1 + L20 scene wiring, unit + e2e).
- Item 2 game speed: AC-05, AC-06, AC-07, AC-08, AC-09, AC-10. Mechanism = playback rate (`gameSpeed.ts`), engine timeScale stays 1.25 (timeScale 1.4+ loses L20 49/50; sweep in spec). Per-speed times from `tests/unit/workshop-features.sim.test.ts` output (L1 median bell 4.63/3.47/2.32 s slow/normal/fast; L20 {460,620}: 8.22/6.17/4.11 s).
- e2e `tests/e2e/workshop-features.spec.ts` (landscape): 7 passed.

## Not done (next steps)
1. Rotation (AC-11..AC-15): `freePlacement/rotation.ts` (nextAngle, rotateTo with rotated polygon, levelRotation), `rotateLayout.ts` (>=48 CSS px handle), `rotateHandle.ts` view, Build scene wiring + `seedRotatableRamp` hook + `rotate` info field, L20 flip handle; unit + e2e (both orientations). Investigation result is already in the spec (no plank handle exists in the app).
2. #125 nits (AC-16, AC-17): `src/main.ts` pickProfile else branch must stop PreloadScene; e2e for hash launch during preload; e2e map-hash launch keeps profile-b.
3. Fill the per-speed table in the spec (numbers above); portrait run of the new e2e; `scripts/affected-e2e.mjs` mapping for `workshop-features` + `tests/unit/affectedE2e.test.ts`; `npm run check:ac`; full affected test run; add spec changelog lines.
4. Open the PR as ready only after CI green (test-and-build + e2e).

## Gotchas
- New unit tests were written before the code for magnet/settings/speed (run red first); the sim test was a characterisation test (green at once).
- Commits use the repo's existing author identity via `git -c user.name/email`.

## Resume status (brief2, owner approved)
Branch `feat/workshop-features-magnet-speed-rotate`, PR #126 (draft).
- Item 1 magnet: DONE (units, landscape e2e 7 passed; portrait skips @single-orientation; affected-e2e mapping added)
- Item 2 speed: DONE (engine, e2e, VOICE_RATE_BY_SPEED table, per-speed table in the spec)
- Item 3 rotate: DONE (engine, L1 fixture handle e2e both orientations, L20 flip handle e2e both orientations, spec section)
- Item 4a preload race: DONE (PreloadScene stopped by a launch, gate cancelled; e2e reproduced red 3/3 then green)
- Item 4b profile-b e2e: DONE (lock-in test, green; reads profileId from the L20 info)
- Item 5 verification: affected e2e green (225 passed full set; 52 passed features+l20 after review fixes); voice rates confirmed by the team lead; CI watch pending. PR stays DRAFT (the team lead marks it ready).
Last verified command: `npx playwright test tests/e2e/workshop-features.spec.ts --project=landscape-1280x800 --workers=2` (7 passed).

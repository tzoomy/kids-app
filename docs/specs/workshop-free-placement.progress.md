# workshop-free-placement — progress

Branch `feat/workshop-free-placement-a`. Spec: `docs/specs/workshop-free-placement.md`. PR-A = engine + marker policy + parent switch + L1 wiring.

## Done (all ACs with automated checks have tests)
- AC-01..AC-05: engine (`src/games/mysteryEgg/workshop/freePlacement/`: geometry, legality, magnet, grabPad, scale, land, shadow) + L1 wiring in `MysteryEggBuildScene.ts`; unit `tests/unit/workshop-free-placement.{engine,l1}.test.ts`, e2e `tests/e2e/workshop-free-placement.spec.ts`.
- AC-06, AC-07, AC-13: `markers.ts`, `levelMarkers.ts` (unit).
- AC-08: e2e via the read hook (`markersVisible`, `failedAttempts`, `ramp`).
- AC-09: `settings.alwaysShowMarkers` (schema, legacy migration, parent toggle `parent-always-markers`; unit + e2e without `?e2e=1`).
- AC-10: sim sweep `tests/unit/workshop-free-placement.sim.test.ts` (about 12 s); `RAMP_SLOT` moved (450, 440) -> (440, 430).
- AC-11 `landOnSurface`, AC-12 `floatingShadow` (unit; not wired for dominoes; the L1 shadow placeholder is wired).
- `docs/specs/mystery-egg.md` (AC-02/03/12 meaning, hooks, changelog), `mystery-egg.snap.test.ts` titles, journey AC-12 rewritten, `scripts/affected-e2e.mjs` rules + unit tests.

## Round 2 (decisions) and round 3 (Gemini's early findings), done
- Round 2: fringe accepted (AC-10 reworded + chain-bypass and illegal-overlap sim tests), grab area unchanged, hint slot (440, 430), soft no, AC-14 on live; `origin/main` (#122) merged.
- Round 3: B1 grab pick (own box, nearest box edge, nearer centre; tray-layout unit tests at 1180x820 and 820x1180); rejection cues (halo `fx-reject-halo` 260x160, puff `fx-reject-puff` 3 frames 96x96, ~120 ms shake) + the soft no (synth first, then Gemini's file); shadow `shadow-ramp-float` 200x40; one drag per pointer (`pointerGuard.ts`, gameout listener removed on shutdown); engine hardening (invalid input, thin fixtures, full-footprint `landOnSurface`); stale `machine.ts` comment.
- Placeholder ids at that point (replaced in round 4): `fx-reject-halo`, `fx-reject-puff`, `shadow-ramp-float`, `sfx-ws-nope`.
- Left for later (not done): return a placed ramp to the tray; feedback for drops 55-75 px from the slot; parent switch visible in L1.
- Pad overlap note: at 820x1180 the gap beside the ramp is about 20 CSS px, so a touch exactly 10 CSS px outside the ramp edge is the midpoint (tie, goes to the nearer centre = the decoy); 9 px or less picks the ramp.

## Round 4 (media), done
- Merged `media/free-placement` (329b3a5); the sound id is `sfx-ws-nope` again (the delivered file); the art is wired in `MysteryEggBuildScene.ts` (shadow image, halo image as first child of the ramp container, `playSpriteOnce('fx-reject-puff')`), each with its code-drawn fallback; hook field `fx`.
- No media placeholders remain (fallbacks only).
- CI e2e failed on 570f5f9 in `game-shell.journey` AC-01 (`intro.rects.goBtn` undefined): the three new art ids made the Build scene's assets load asynchronously, so a hook poll could run between the scene's `ready` flag and the next update (when the Go button becomes tappable). Fixed at the source: the scene's `ready` (hook) and `__GAME_READY__` are set on the first update after the build, so `ready` now means tappable.

## Follow-up (branch `fix/fp-followup-nits`)
- AC-15 rejected drop restores the model at drop time (`restore.ts`, `commitRamp`/`glideRamp`, `settleParts` on Play); AC-16 ready hook (`readyFlag.ts`); AC-17 halo pulse only while shown (`fx.haloPulsing`); grabPad header, a tie test independent of array order; `pointerGuard.start` before `startDrag` kept (comment).
- PR #124 nits (L20 spec AC-23): `resolveLaunchUrl` (one base), `hashchange` handler, `pickProfile` starts the requested scene when the game exists.
- Not applied: the other Mystery Egg scenes (`MysteryEggScene`, `WorkshopL20Scene`) set `__GAME_READY__ = true` directly in the load callback (guarded by `alive`), not through a `once` listener, so the listener bug does not exist there; neither resets the flag in `create()` (listed in the PR).

## Pending
- AC-14 device check (Maor on the tablet).
- PR-B: wire L20 (after PR #122), L2–L19 do not exist yet.

## Findings and contradictions (for Maor; written in the PR body too)
- **Fringe of partial wins.** The brief asks for 0 wins outside the intent region dilated by 20 px. The app's physics has a continuous fringe of partial wins around the reliable band (a ramp up to about 60 px beyond the band still sometimes rings the bell; they are real, legal placements, none is a bypass). The test asserts: inside the region eroded by 10 px every legal cell wins at least 48 of 50; outside the region dilated by 20 px no cell is reliable (48 of 50); beyond 70 px there are 0 wins. Whether to fence the fringe with keep-outs or accept it is Maor's call.
- **Pad slop.** Pads are max(box + 24 CSS px slop per side, 96 CSS px square) (floor 48), not the bare max(box, 96): without the slop a grab 20 CSS px outside a 96+ px part misses. Where pads overlap the nearest centre wins (no shrinking).
- **Region centre is (440, 430)** (centroid of the reliable cells 440.2, 431.7), not the notes' (440, 440): the shift from 450 is over the 10 px threshold.
- The soft "no" is silent (no placeholder SFX for it exists).
- Display scale uses the canvas width over the game width times the camera zoom (equals width/1280 in landscape), with the 0.8 fallback.

## Gotchas
- PR #122 owns `docs/specs/workshop-l20.md`, `public/manifest.json`, `src/game/previewRoute.ts`, the L20 scene/hints/voice files, `src/main.ts` and the L20 tests: not edited here.
- `snap.ts` `resolveDrop`/`SNAP_RADIUS` unchanged (L20 uses them).
- Git identity is not configured in this clone; commits use `git -c user.name=... -c user.email=...` (same author as the history).

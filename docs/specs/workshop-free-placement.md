# `workshop-free-placement` — Workshop free placement (PR-A: L1 wiring + shared engine)

Status: **approved** (GO from Maor 2026-11-29, relayed by the team lead for PR-A; decisions in `workshop-levels-20-v5.md` §8.11, kept outside the repo).
Pass in progress: **1** (read by `npm run check:ac`).

## Summary

In the Machine Workshop the child can drag a part and drop it ANYWHERE on the board, not only into the glowing slot. A part released legally stays where it is; a part released within about 48 CSS px of its slot snaps into it (soft magnet). A drop that overlaps a fixture, the bell, a keep-out zone, another part, or the edge of the board is rejected and the part slides back (never nudged). The slot marker is a visual hint: always shown in the early levels (L1–L12, bonus L21–L23) and, in the advanced levels (L13–L20), shown only after 2 failed attempts. A parent switch "always show markers" (per device, default off) shows them in every level from the first Play.

PR-A ships (a) a shared, Phaser-free engine in `src/games/mysteryEgg/workshop/freePlacement/`, (b) the shared marker policy, attempt counter and parent switch, and (c) the wiring into mission 1.1 (= Workshop L1). Levels L2–L19 do not exist in the app yet, and the L20 preview scene belongs to PR #122, so they are NOT wired here (PR-B).

## Learning goals

- **Age 2:** none (the Workshop is the age-5 track's world; see `docs/specs/mystery-egg.md`).
- **Age 5:** spatial reasoning with a continuous solution space (where does the ramp make the ball reach the bell?), persistence after a failed run, and fine motor control with forgiving touch targets.

## World and why

- **World:** the Workshop prototype (mission 1.1 and the future Workshop levels). Same entry as `docs/specs/mystery-egg.md`.
- **Why:** free placement is Maor's 2026-11-28 request for the Workshop; this spec changes how parts are dropped, not what the levels teach.

## Mechanic

- **Drag.** A real pointer drag on a part (tray or placed). The grab pad of a part is invisible and at least 48 CSS px on both axes: each axis is the larger of the part's display box plus a 24 CSS px slop per side and a 96 CSS px square; a touch inside a part's OWN display box goes to that part; otherwise, among the pads that contain the point, the part whose box EDGE is nearest wins; ties go to the nearer centre (a nearest-centre rule let the small decoys steal the wide ramp's own edges: PR #123 review B1). A drag belongs to the pointer that started it: another finger is ignored. Fixtures never have pads.
- **Release.** `resolveFreeDrop` decides: (1) the nearest slot (Voronoi between slots) within the magnet radius, if it accepts the part, is free, and the part is legal at the slot: **snap** to the slot centre; (2) otherwise, if the part is legal where it was dropped: it **stays** there (`free`); (3) otherwise it **returns** (slides back to the last legal spot, else to the tray) with a reason (`bounds`, `fixture`, `bell`, `keepout`, `part`). There is no nudging; only the magnet moves a part, and only to a slot.
- **Legality.** A NaN or infinite coordinate, or an empty or degenerate shape, is illegal (`invalid`). No overlap deeper than 2.5 px (at most half of the obstacle's thinnest dimension, so a thin fixture cannot be straddled) with a fixture, a bell keep-out (sensor radius 44 + 8), a keep-out zone or another part (resting contact is legal), and the part's bounding box inside x 20–1260, y 50–700 (the tray is outside). Convex shapes (polygon, circle, rect), SAT with penetration depth.
- **Magnet radius.** 48 CSS px converted to board px with the real display scale (`board px = css px / cssPerBoard`, where `cssPerBoard` is the canvas display width over the 1280 board width times the camera zoom; fixed fallback 0.8 when unknown), clamped to 40–110 board px. The magnet stays on while markers are hidden.
- **Attached parts** (foot or hinge planks, scissors, balloon, bird in the cup) stay socket-based and are not free-placed. **Choices** (ball, bell, facing) are not placed.
- **Settle at place.** A standing part (domino) drops to the surface below at placement time (`landOnSurface`: ray-cast down, no surface within 120 px or an illegal landing spot is rejected) and never falls at Play. Pure function only in PR-A; no domino exists in L1.
- **Markers.** `markerBand(levelNo)`: `early` for L1–L12 and L21–L23, `advanced` for L13–L20 (other numbers are an error). `markersVisible({levelNo, failed, alwaysShow})` is true when the parent switch is on, or in the early band, or in the advanced band with 2 or more failed attempts. Once revealed they stay for the rest of that visit (latch).
- **Attempt counter.** An attempt is a Play that ended without the goal with at least 1 kid part on the board. Not counted: an empty board; Reset or Stop within 2 s; an exact repeat (same parts, same states, each part within 8 board px of the previous FAILED attempt). A win resets the counter to 0; `leaveLevel()` resets it to 0 and clears the latch. It is never stored.
- **Parent switch.** `settings.alwaysShowMarkers` (boolean, default false, per device, coerced to a boolean on load like `timeEarning`), edited in the parent area (behind the real parent gate) with the Hebrew label « תמיד להציג סימונים לחלקים ».
- **Mission 1.1 (L1) wiring.** The tray ramp can be dropped anywhere legal and stays there (a static body at the placed pose and angle, built by the engine's `ramp` part from the Placement entry `{ at, angle }`; the legacy `Machine` is retired, P2). Within the magnet radius it snaps to the slot. The ball and the bell in the tray are decoys: they return to the tray wherever they are dropped. The slot glow is the marker (shown per `markersVisible`; for L1 always) while the slot is empty. An illegal drop: while the ramp is held over a rejected spot a pulsing halo (Gemini's `fx-reject-halo`, display 260 x 160, the first child of the ramp container) surrounds it; on release the halo fades at the rejection point, a small dust puff plays once there (`fx-reject-puff`, 3 frames, display 96 x 96, 6 fps, depth 420, destroyed when it ends), the ramp shakes for about 120 ms, plays `sfx-ws-nope`, and slides back; no text, and never colour alone. **The model is restored at drop time** (AC-15): the ramp is back at its last legal spot (or in the tray when it had none) the moment the finger lifts, and the shake and the slide are cosmetic; a re-grab inside the shake starts from that restored spot and cancels the shake, and Play inside it runs with the restored ramp. The halo's pulse runs only while the halo is shown (AC-17). A ramp that is placed away from the slot gets Gemini's `shadow-ramp-float` image (display 200 x 40 for the 240 px ramp, depth 6, centred under the ramp; hidden while the ramp is held and when it sits at the slot). Each piece of art has a code-drawn fallback (an outline halo, a 3-frame dust puff, a flat ellipse) used only while its file is missing. Every finished Play is recorded in the attempt counter; the counter is reset on leaving the scene. A failed run keeps the ramp where it is (AC-10 of `mystery-egg`).
- **Sound.** A rejected drop on the board (an overlap, out of bounds, or a decoy dropped on the board) plays the soft "no" `sfx-ws-nope` exactly once (together with the halo, puff and shake above); a snap or a legal free drop plays the existing `sfx-pop`; a part released inside the tray panel makes no sound. Contract: id `sfx-ws-nope` (Gemini's delivered `public/audio/mystery-egg/sfx-ws-nope.ogg`, 0.3-0.45 s, below `sfx-pop` in volume), gentle and friendly (a soft falling "uh-uh"), never a buzzer or a beep. No other existing file fit (the real `sfx-ws-*` files carry other meanings: yawn 0.96 s, sandbag thump, lantern clonk). The id is a key of `src/content/freePlacementAssets.json` (merged into the combined manifest in `assets.ts`; `workshopAssets.json` stays pinned at 50 ids). While the file is missing or unplayable the loader marks it missing and a synthesized fallback in `placeholderSfx.ts` (`NOPE_NOTES`: 440 Hz then 330 Hz, sine, gain 0.09 / 0.08, 0.34 s in all) plays.
- **Hint slot.** The slot moves to the centre of the measured winning region of the app's own physics (AC-10 here), so the authored slot is not at the edge of the region: (440, 430), the centroid (440.2, 431.7) of the cells that win at least 48 of 50 runs.

## Difficulty curve

Not adaptive. No change to the mission's hint ladder (`docs/specs/mystery-egg.md`); the marker band only decides whether the slot glow is drawn.

## Leisure

No leisure earning, as in `docs/specs/mystery-egg.md`.

## Player journey from the map

Profile → egg button → map → Workshop → intro → go → drag the ramp (anywhere legal, or near the slot) → Play → success → continue → hub. Parent switch: profile select → parent button (tap) → multiplication gate → settings → toggle → save.

- Map building hit target: `getBuildingHit('world-workshop')` is not used; the Workshop is entered through the map hook rectangles as in `tests/e2e/mystery-egg.journey.spec.ts`.
- `data-testid`s (DOM): `parent-always-markers` (the checkbox in the parent settings).
- Seed and read hooks under `?e2e=1` (read only): `getMysteryEggInfo()` gains `markersVisible` (the marker policy shows the slot marker; the glow itself hides while the ramp sits in the slot), `failedAttempts` (the attempt counter) and `ramp` (`{x, y, snapped}` of the placed ramp, or `null`; board px); no new seed hook. Existing: `getSpokenLines`, `getActiveScenes`. The parent-switch e2e runs WITHOUT `?e2e=1` and reads the persisted settings from `localStorage`.

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | Free drop: a legal release away from the slot stays there (unit: `resolveFreeDrop` returns `free`; e2e: a real drag leaves the ramp where it was dropped, the slot stays empty, the ramp is at the dropped place) | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` |
| AC-02 | Magnet: a release within the radius snaps to the nearest slot (Voronoi between slots, wrong or occupied slots do not attract, an illegal snap target falls back to a free drop); the radius is 48 CSS px converted with the display scale (fallback 0.8) and clamped to 40–110 board px | 1 | unit | @single-orientation | |
| AC-03 | Magnet e2e: a real drag released about 40 CSS px from the slot snaps the ramp into the slot and Play wins | 1 | e2e | @single-orientation | `getMysteryEggInfo` |
| AC-04 | Rejection: overlap with a fixture, the bell, a keep-out or another part, and a release out of bounds are rejected and never nudged (unit); e2e: a release on the shelf or the table returns the ramp to the tray and the board is unchanged; a rejected drop on the board requests the soft no (`sfx-ws-nope`) exactly once, a legal drop or a snap never does, a part put back into the tray makes no sound (unit) | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` |
| AC-05 | Grab pads are at least 48 CSS px on both axes; a touch in a part's own box picks it, otherwise the nearest box edge wins, then the nearer centre, checked on a tray-like layout (ball, ramp, bell, 20-30 px gaps) at the 1180x820 and 820x1180 stage scales; a drag belongs to the pointer that started it (unit); e2e: a grab 20 CSS px outside the ramp's edge still drags it | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` |
| AC-06 | Marker band policy by level number: L1–L12 and L21–L23 early, L13–L20 advanced (L13 boundary, L12/L13, L20/L21), out-of-range numbers are an error; the parent switch overrides; the reveal latch holds for the visit | 1 | unit | @single-orientation | |
| AC-07 | Attempt counter: counted and not-counted cases (empty board, cancel within 2 s, exact repeat within 8 board px), a changed layout counts again, a win resets, `leaveLevel()` resets | 1 | unit | @single-orientation | |
| AC-08 | L1 shows the slot marker from the first frame and after failed attempts; the failed-attempt counter counts a real failed Play and resets when the kid leaves to the hub and re-enters | 1 | e2e | @single-orientation | `getMysteryEggInfo` |
| AC-09 | Parent switch: the setting defaults to off, persists, bad stored values coerce to false, and the toggle sits in the parent area behind the real parent gate (the e2e runs without `?e2e=1`) | 1 | unit, e2e | @single-orientation | |
| AC-10 | Sim on the app's headless physics: a ramp at any legal grid position wins only in the intent region and its accepted fringe. Inside the region eroded by 10 px at least 48 of 50 runs win; outside the region dilated by 20 px no cell is reliable (48 of 50 or more); beyond the accepted fringe (60 px) 0 wins; with no ramp 0 wins; 0 wins from illegal placements (a winning overlap is never placed; the magnet may only move it to the legal slot); 0 chain bypass (every win touches the ramp); the wrong part cannot be placed (L1 has no facing); the hint slot sits at the region centre (RAMP_SLOT moves only when the centre differs by 10 px or more); the grid, runs and CI time are documented in the test | 1 | unit | @single-orientation | |
| AC-11 | `landOnSurface`: a part drops to the highest surface under its WHOLE footprint at placement (an overhang of more than 2 px is rejected); no surface within 120 px, or an illegal landing spot, is rejected | 1 | unit | @single-orientation | |
| AC-12 | `floatingShadow(partBox)`: the placeholder of `shadow-ramp-float` (display 200 x 40 for the 240 px ramp, scaling with the part width): a flat ellipse under the part, centred on it, narrower than the part, below its bottom edge (the real art is Gemini's later) | 1 | unit | @single-orientation | |
| AC-13 | L13–L20 readiness: a headless level controller built from the band, the counter and the switch hides the markers until the 2nd failed attempt in L13–L20, keeps them for the visit, resets on leaving, always shows them in early levels, and the switch shows them from the first Play | 1 | unit | @single-orientation | |
| AC-14 | Device check, **Maor, on the live site after merge**: touch drag with 48 px pads, the magnet feel, the red tint and the slide-back, the soft no, the placeholder shadow | 1 | device | both | |
| AC-15 | A rejected drop commits its outcome at drop time: the ramp is back at its last legal spot (free or in the slot) or in the tray when it had none, before the shake ends (unit: `restoreAfterRejection`); e2e: an illegal drop, an immediate re-grab and a second illegal drop leave the ramp at the last legal spot (not the tray); an illegal drop followed at once by Play runs with the restored ramp (the ramp in the slot still wins), it is not added after launch | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` |
| AC-16 | The Build scene's ready hook: `window.__GAME_READY__` is reset to false in `create()`; the "first update" listener that raises it is removed when the scene shuts down or is destroyed first (unit: `readyFlag.ts`) | 1 | unit | @single-orientation | |
| AC-17 | The reject halo's pulse tween runs only while the halo is shown: not running at the start or while the ramp is held over a legal spot, running while it is held over a rejected spot, stopped again when hidden | 1 | e2e | @single-orientation | `getMysteryEggInfo` (`fx.haloPulsing`) |

## Art, animation, and audio

No new media. Placeholders only.

### Pass 1 — working game

- **Delivered by Gemini (round 4, branch `media/free-placement`, manifest `src/content/freePlacementAssets.json`):** `public/art/mystery-egg/shadow-ramp-float.webp` (display 200 x 40), `fx-reject-halo.webp` (260 x 160), `fx-reject-puff.webp` (a 3-frame strip, 96 x 96 per frame, 6 fps, plays once), and `public/audio/mystery-egg/sfx-ws-nope.ogg`. All are wired. No media placeholder remains; the code-drawn halo, puff and shadow and the synthesized no are fallbacks for a missing file only.
- No voice lines are added.

### Pass 2 — polish

The ghost preview while dragging, and any re-recording of the delivered media.

## Out of scope

Left for later (round 3, not done in PR-A): returning a placed ramp to the tray (a drop on the tray is a `bounds` rejection and slides back), feedback for drops 55-75 board px from the slot (outside the magnet, no cue), making the parent switch visible in L1 (it has no visible effect before L13). L2–L19 (not built), the L20 scene wiring (PR-B after PR #122), the advanced levels' keep-outs and sweeps (PR-B), rotation handles and plank angles, the domino in a level (the pure function only), recorded voice, final art.

## Open decisions for the owner

- **Decided by the owner (2026-11-29):** soft magnet yes; grab pads at least 48 CSS px; stage scale kept; marker cut-off at L13; the counter resets when leaving the level; the parent switch; off-lesson wins are blocked; attached parts stay socket-based; the hint slot moves to the region centre; the shadow is a code-drawn placeholder; settle-at-place is a pure function now.
- **Decided by the owner (2026-11-29):** the grab area is unchanged: the part plus 24 CSS px per side, at least a 96 CSS px square, floor 48 CSS px. (Round 3 changes only which part wins where pads overlap: own box, then nearest box edge, then nearest centre.)
- **Decided by the owner (2026-11-29):** the fringe of partial wins within about 60 px of the L1 band is ACCEPTED: it is a legal, chain-intact physics result, not a wrong lesson. No new keep-outs for it. The AC is: no reliable (48 of 50 or more) win outside the intent region dilated by the fringe, 0 wins beyond the fringe, 0 wins from illegal placements, 0 chain bypass.
- **Decided by the owner (2026-11-29):** the L1 hint slot is (440, 430), the measured centroid (440.2, 431.7) on the app's physics.
- **Decided by the owner (2026-11-29):** a rejected drop makes a soft friendly "no" (never a buzzer, at most 0.4 s); `sfx-ws-nope`, Gemini's file with a synth fallback.
- **Decided by the owner (2026-11-29):** AC-14 is verified by Maor on the live site after merge.

## Changelog

- `2026-11-29` — created from the PR-A brief (GO from Maor 2026-11-29, relayed by the team lead) — substantive; Status is approved because the owner's decision covers it
- `2026-11-29` — round 2 (team lead's decisions for Maor): the fringe of partial wins is accepted (AC-10 reworded: eroded core reliable, no reliable cell beyond 20 px, 0 wins beyond 60 px, 0 wins from illegal placements, 0 chain bypass); grab area unchanged; hint slot (440, 430) recorded; the soft no `sfx-ws-nope` added as a synth placeholder (Mechanic, Sound; AC-04 extended); AC-14 on live after merge — substantive (AC meaning), recorded as decided by the owner, Status stays approved
- `2026-11-30` — round 3 (PR #123 early findings from Gemini, B1 and nits; requested by the team lead): the grab pick is own box, then nearest box edge, then nearer centre (B1); the rejected drop gains a halo, a puff and a ~120 ms shake on top of the soft no, with Gemini's ids as code-drawn placeholders (`fx-reject-halo`, `fx-reject-puff`, `shadow-ramp-float`; the sound id stays `sfx-ws-nope`); one drag per pointer; engine hardening (invalid input, thin fixtures, full-footprint landing); left for later: return a placed ramp to the tray, feedback for drops 55-75 px from the slot, the parent switch visible in L1 — AC-04, AC-05, AC-11, AC-12 changed in meaning, recorded as requested by the team lead; Status stays approved
- `2026-11-30` — round 4: Gemini's media merged and wired (`shadow-ramp-float`, `fx-reject-halo`, `fx-reject-puff`, `sfx-ws-nope`; manifest `freePlacementAssets.json`); the round-3 rename of the sound to `sfx-no` is reverted to the delivered id `sfx-ws-nope`; the read hook gains `fx` (halo / shadow visibility, puff count, art in use) — minor (media delivery and a hook addition; no criterion changes)
- `2026-11-30` — follow-up (branch `fix/fp-followup-nits`; requested by the team lead after the PR #123 review): AC-15 a rejected drop restores the model at drop time (the shake is cosmetic: a re-grab starts from the restored spot, Play sees it), AC-16 the Build scene's ready hook (reset in `create()`, listener removed on shutdown), AC-17 the halo pulse runs only while the halo is shown (new read-only field `fx.haloPulsing` of `getMysteryEggInfo`); AC-05 header wording (own box, then edge distance, centre as the tie-break) and a tie test that does not depend on the array order; `pointerGuard.start` stays before `startDrag` (documented) — ACs added, recorded as requested by the team lead; Status stays approved
- `2026-12-01` — P2 (engine migration, no criterion changes): L1 runs on `WorkshopWorld` (`levels/l1.ts`) and `MysteryEggBuildScene` is a thin subclass of `WorkshopScene`; the placed ramp is the Placement entry `ramp-slot` `{ part, at, angle }` and `Machine` is deleted. The drop rules, the live slot (440, 430), the rejection cues and the press order are unchanged — minor (wording of the L1 wiring paragraph only); Status stays approved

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

- **Drag.** A real pointer drag on a part (tray or placed). The grab pad of a part is invisible and at least 48 CSS px on both axes: each axis is the larger of the part's display box plus a 24 CSS px slop per side and a 96 CSS px square; where pads overlap the nearest centre wins. Fixtures never have pads.
- **Release.** `resolveFreeDrop` decides: (1) the nearest slot (Voronoi between slots) within the magnet radius, if it accepts the part, is free, and the part is legal at the slot: **snap** to the slot centre; (2) otherwise, if the part is legal where it was dropped: it **stays** there (`free`); (3) otherwise it **returns** (slides back to the last legal spot, else to the tray) with a reason (`bounds`, `fixture`, `bell`, `keepout`, `part`). There is no nudging; only the magnet moves a part, and only to a slot.
- **Legality.** No overlap deeper than 2.5 px with a fixture, a bell keep-out (sensor radius 44 + 8), a keep-out zone or another part (resting contact is legal), and the part's bounding box inside x 20–1260, y 50–700 (the tray is outside). Convex shapes (polygon, circle, rect), SAT with penetration depth.
- **Magnet radius.** 48 CSS px converted to board px with the real display scale (`board px = css px / cssPerBoard`, where `cssPerBoard` is the canvas display width over the 1280 board width times the camera zoom; fixed fallback 0.8 when unknown), clamped to 40–110 board px. The magnet stays on while markers are hidden.
- **Attached parts** (foot or hinge planks, scissors, balloon, bird in the cup) stay socket-based and are not free-placed. **Choices** (ball, bell, facing) are not placed.
- **Settle at place.** A standing part (domino) drops to the surface below at placement time (`landOnSurface`: ray-cast down, no surface within 120 px or an illegal landing spot is rejected) and never falls at Play. Pure function only in PR-A; no domino exists in L1.
- **Markers.** `markerBand(levelNo)`: `early` for L1–L12 and L21–L23, `advanced` for L13–L20 (other numbers are an error). `markersVisible({levelNo, failed, alwaysShow})` is true when the parent switch is on, or in the early band, or in the advanced band with 2 or more failed attempts. Once revealed they stay for the rest of that visit (latch).
- **Attempt counter.** An attempt is a Play that ended without the goal with at least 1 kid part on the board. Not counted: an empty board; Reset or Stop within 2 s; an exact repeat (same parts, same states, each part within 8 board px of the previous FAILED attempt). A win resets the counter to 0; `leaveLevel()` resets it to 0 and clears the latch. It is never stored.
- **Parent switch.** `settings.alwaysShowMarkers` (boolean, default false, per device, coerced to a boolean on load like `timeEarning`), edited in the parent area (behind the real parent gate) with the Hebrew label « תמיד להציג סימונים לחלקים ».
- **Mission 1.1 (L1) wiring.** The tray ramp can be dropped anywhere legal and stays there (a static body at the placed pose; `Machine.placeRampAt(pose)`). Within the magnet radius it snaps to the slot. The ball and the bell in the tray are decoys: they return to the tray wherever they are dropped. The slot glow is the marker (shown per `markersVisible`; for L1 always) while the slot is empty. An illegal drop: the ramp is tinted red while over an illegal spot and slides back on release, no text. A ramp that is placed away from the slot gets a code-drawn flat ellipse shadow (`floatingShadow`; Gemini's art replaces it later). Every finished Play is recorded in the attempt counter; the counter is reset on leaving the scene. A failed run keeps the ramp where it is (AC-10 of `mystery-egg`).
- **Hint slot.** The slot moves to the centre of the measured winning region of the app's own physics (AC-10 here), so the authored slot is not at the edge of the region.

## Difficulty curve

Not adaptive. No change to the mission's hint ladder (`docs/specs/mystery-egg.md`); the marker band only decides whether the slot glow is drawn.

## Leisure

No leisure earning, as in `docs/specs/mystery-egg.md`.

## Player journey from the map

Profile → egg button → map → Workshop → intro → go → drag the ramp (anywhere legal, or near the slot) → Play → success → continue → hub. Parent switch: profile select → parent button (3 s hold) → settings → toggle → save.

- Map building hit target: `getBuildingHit('world-workshop')` is not used; the Workshop is entered through the map hook rectangles as in `tests/e2e/mystery-egg.journey.spec.ts`.
- `data-testid`s (DOM): `parent-always-markers` (the checkbox in the parent settings).
- Seed and read hooks under `?e2e=1` (read only): `getMysteryEggInfo()` gains `markersVisible` (the marker policy shows the slot marker; the glow itself hides while the ramp sits in the slot), `failedAttempts` (the attempt counter) and `ramp` (`{x, y, snapped}` of the placed ramp, or `null`; board px); no new seed hook. Existing: `getSpokenLines`, `getActiveScenes`. The parent-switch e2e runs WITHOUT `?e2e=1` and reads the persisted settings from `localStorage`.

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | Free drop: a legal release away from the slot stays there (unit: `resolveFreeDrop` returns `free`; e2e: a real drag leaves the ramp where it was dropped, the slot stays empty, the ramp is at the dropped place) | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` |
| AC-02 | Magnet: a release within the radius snaps to the nearest slot (Voronoi between slots, wrong or occupied slots do not attract, an illegal snap target falls back to a free drop); the radius is 48 CSS px converted with the display scale (fallback 0.8) and clamped to 40–110 board px | 1 | unit | @single-orientation | |
| AC-03 | Magnet e2e: a real drag released about 40 CSS px from the slot snaps the ramp into the slot and Play wins | 1 | e2e | @single-orientation | `getMysteryEggInfo` |
| AC-04 | Rejection: overlap with a fixture, the bell, a keep-out or another part, and a release out of bounds are rejected and never nudged (unit); e2e: a release on the shelf or the table returns the ramp to the tray and the board is unchanged | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` |
| AC-05 | Grab pads are at least 48 CSS px on both axes and the nearest centre wins on overlap (unit); e2e: a grab 20 CSS px outside the ramp's edge still drags it | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` |
| AC-06 | Marker band policy by level number: L1–L12 and L21–L23 early, L13–L20 advanced (L13 boundary, L12/L13, L20/L21), out-of-range numbers are an error; the parent switch overrides; the reveal latch holds for the visit | 1 | unit | @single-orientation | |
| AC-07 | Attempt counter: counted and not-counted cases (empty board, cancel within 2 s, exact repeat within 8 board px), a changed layout counts again, a win resets, `leaveLevel()` resets | 1 | unit | @single-orientation | |
| AC-08 | L1 shows the slot marker from the first frame and after failed attempts; the failed-attempt counter counts a real failed Play and resets when the kid leaves to the hub and re-enters | 1 | e2e | @single-orientation | `getMysteryEggInfo` |
| AC-09 | Parent switch: the setting defaults to off, persists, bad stored values coerce to false, and the toggle sits in the parent area behind the real parent gate (the e2e runs without `?e2e=1`) | 1 | unit, e2e | @single-orientation | |
| AC-10 | Sim on the app's headless physics: a ramp at any legal grid position wins only in the intent region (inside the eroded region at least 48 of 50 runs; no ramp: 0 wins); the hint slot sits at the centre of the measured region (RAMP_SLOT moves only when the centre differs by 10 px or more); the grid, runs and CI time are documented in the test | 1 | unit | @single-orientation | |
| AC-11 | `landOnSurface`: a part drops to the surface below at placement; no surface within 120 px, or an illegal landing spot, is rejected | 1 | unit | @single-orientation | |
| AC-12 | `floatingShadow(partBox)`: a flat ellipse under the part, centred on it, narrower than the part, placed below its bottom edge (placeholder; the real art is Gemini's later) | 1 | unit | @single-orientation | |
| AC-13 | L13–L20 readiness: a headless level controller built from the band, the counter and the switch hides the markers until the 2nd failed attempt in L13–L20, keeps them for the visit, resets on leaving, always shows them in early levels, and the switch shows them from the first Play | 1 | unit | @single-orientation | |
| AC-14 | Device check on the family tablet: touch drag with 48 px pads, the magnet feel, the red tint and the slide-back, the placeholder shadow | 1 | device | both | |

## Art, animation, and audio

No new media. Placeholders only.

### Pass 1 — working game

- Code-drawn: the red illegal tint (the ramp silhouette in red), the flat ellipse shadow under a floating ramp. The soft "no" sound reuses nothing new: the existing placeholder SFX set has no "no" sound, so the illegal drop is silent (the brief's fallback).
- No voice lines are added.

### Pass 2 — polish

Gemini's soft shadow art, a gentle "no" sound, and the ghost preview while dragging.

## Out of scope

L2–L19 (not built), the L20 scene wiring (PR-B after PR #122), the advanced levels' keep-outs and sweeps (PR-B), rotation handles and plank angles, the domino in a level (the pure function only), recorded voice, final art.

## Open decisions for the owner

- **Decided by the owner (2026-11-29):** soft magnet yes; grab pads at least 48 CSS px; stage scale kept; marker cut-off at L13; the counter resets when leaving the level; the parent switch; off-lesson wins are blocked; attached parts stay socket-based; the hint slot moves to the region centre; the shadow is a code-drawn placeholder; settle-at-place is a pure function now.
- **Open decision for the owner:** the grab pad default of 96 CSS px (plus a 24 CSS px slop per side, added here so a grab 20 CSS px outside the part still works) is a default, not a rule; the floor of 48 CSS px is decided.
- **Open decision for the owner:** the intent region of L1 is defined from the app's own physics (a band); the sim shows a thin fringe of partial wins around it (see AC-10 and the progress file). Whether a sparse fringe of 1–47 of 50 runs is acceptable, or the keep-outs should fence it, is for Maor.

## Changelog

- `2026-11-29` — created from the PR-A brief (GO from Maor 2026-11-29, relayed by the team lead) — substantive; Status is approved because the owner's decision covers it

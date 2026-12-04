# Workshop levels: the difficulty curve (30 levels, 5 bands of 6)

Status: **draft for review** (Gemini review first, then Maor approves). Nothing here is implemented yet; the band design docs
(`docs/specs/workshop-levels/band-<n>.md`, with Gemini sketches) turn each band into level configs.
Context: Maor's approved 30-level plan (2026-12-03): a data-driven level engine first (PR #161: every level is a JSON config,
`src/content/workshop-levels/l<NN>.json`, played by one generic scene), then 5 difficulty bands of 6 levels. Each band goes
design doc with Gemini sketches → Maor approves → Gemini images → implementation, in parallel lanes with Gemini.

## Who plays it

Two girls, about 2 and 5 years old, on a family tablet (landscape first). Neither reads: no on-screen text. Help is by voice
(Bip, Hebrew; the level's French line), glow, ghost parts and markers. One machine per level, one sleeper to wake (Monsieur
Moustache, Bruno, …), one Play button. A level should be winnable by the 5-year-old alone in about 1-3 minutes; the 2-year-old
plays the first band with a parent.

## The knobs

Every level config sets these. The curve below moves them one or two at a time, never all at once.

| Knob | Easiest | Hardest | Where it lives in the config |
|---|---|---|---|
| Parts the child places | 1 | 4-5 | `tray` + `build` entries with `socket` |
| Decoys in the tray (parts that are not needed) | 0 | 2 | `tray` minus the solution |
| Placement | a hint socket (the part snaps in) | free placement anywhere legal | `placement.mode` `sockets` / `free`, `placement.sockets` |
| Markers (where a part goes) | always shown | hidden until 2 failed runs | `markerBand` (`freePlacement/markers.ts`) |
| Facing / angle | fixed | flip by a tap, then 15° rotation (PR-R) | tray `variant`, `startFlipped`, angle handle |
| Chain length (steps from Play to the wake-up) | 1 (ball → ramp → bell) | 4-5 (ball → ramp → dominoes → lever → rope → bell) | `build` + `sensors` + `goal.requires` |
| Parts kinds in play | ramp | ramp, plank, dominoRow, seesaw, lever, rope, spring, pulley, catapult, balloon … | `build[].kind` (engine `partKind`) |
| Solutions | many (wide win band) | one or two narrow ones | `solutions`, `wrongRows`, the sim50 / free-sweep tables |
| Hint ladder | `short-2` (hint line, then glow + ghost) | `full-6` (… trajectory, break point, Bip places a part) | `hints.ladder` |
| Time budget | generous | tight but never stressful (no visible timer) | `timeBudget.maxSec`, `run.timeoutSteps` |

Rules that hold in every band:
- One new idea per level at most. A new part kind is introduced alone (1 part, socket, markers on), then combined.
- Every level is verified by the sim before art: 50 jittered runs of each solution win (sim50), the wrong rows never win.
- All art comes from the image model (existing library art or a WebP slot Gemini fills); nothing is code-drawn.
- No reading, no timer on screen, no fail sound (the 2026-12-02 tablet feedback). A failed run resets the ball, not the parts.

## The bands

### Band 1: L1-L6 "one part" (first touch)

- Goal: learn drag → Play → watch. One part, a hint socket, markers always on, `short-2` ladder, no decoys at first.
- Mechanics: ramp (straight), ramp facing (↘ vs ↙, flip by a tap), plank as a bridge, a basket / paint pot as the target.
- L1-L4 exist today (L1 is a **placeholder** config: L2's machine with one ramp; its real design comes with this band's doc).
  L2 (↘ ramp to S1), L3 (ramp with a flip, whisk reward), L4 (standing plank on P1, Bruno) set the band's ceiling.
- L5-L6: the first decoy (one wrong part in the tray) and the first two-part machine (ramp + plank), both with sockets.

### Band 2: L7-L12 "two parts" (combining)

- Goal: two placed parts in one chain; the order matters. Still sockets and markers on.
- New kinds, one per level: dominoRow (knock a row), seesaw (a heavy ball lifts the other side), spring (a bounce).
- Decoys: 1. Ladder: `short-2`, with the ghost on the second rung.
- End of band: a two-part chain with one decoy and a facing choice.

### Band 3: L13-L18 "free placement" (where does it go?)

- Goal: the first free-placement levels: no socket for at least one part, a legal area instead; the magnet still helps.
- Markers: the advanced band starts here (hidden until 2 failed runs; the parent switch can always show them).
- Kinds: lever, rope (cut or pull), pulley. Chain length 3. Decoys: 1-2.
- Ladder: `full-6` from here (glow, trajectory, break point, Bip places one part on the last rung).

### Band 4: L19-L24 "angles" (how is it turned?)

- Goal: angle matters (PR-R rotation: 15° snap, a tap = +15°, ramp and plank full circle). Few parts, but the angle is the puzzle.
- Kinds: catapult, tippingTray, book (a weight), plankHinge. Chain length 3-4.
- One level per kind with sockets first, then free.

### Band 5: L25-L30 "the big machine" (finale)

- Goal: long chains (4-5 steps) mixing every kind the child knows, 4-5 placed parts, 2 decoys, free placement, markers hidden.
- The last level is the egg finale (the old L20 machine's ideas: the domino row, the lever cord, the scissors, the morning bell).
  After it the end screen (`WorkshopFinishedScene`) plays.

## Where today's levels sit

| Level | Band | Parts placed | Placement | Facing | Decoys | Ladder |
|---|---|---|---|---|---|---|
| L1 (placeholder) | 1 | 1 ramp (↘ only) | free, magnet to hint socket S1 | fixed ↘ | 0 | short-2 |
| L2 | 1 | 1 ramp | free, magnet to S1 | pick ↘ (two ramps: ↘ and ↙) | 1 ramp (↙) | short-2 |
| L3 | 1 | 1 ramp | free, magnet to A | flip by a tap | 0 | short-2 |
| L4 | 1 | 1 plank | sockets P1-P3 | standing 90° | 1 ramp (↙) | short-2 |

## Open questions (for Gemini and Maor)

1. **Numbering.** The memory of the plan says "30 more levels (L5-L34)"; this brief says 30 levels in 5 bands of 6 including
   L1-L4 (L1-L30). This draft uses L1-L30. If it is L5-L34, every band shifts by 4 and Band 1 becomes L5-L10.
2. **Marker bands.** `freePlacement/markers.ts` still has the old 23-level table (advanced = L13-L20, `LAST_LEVEL` 23, it throws
   past 23). It must become a per-level config field (`markerBand` already is one) before L24 exists.
3. **The 2-year-old.** Does Band 1 need an even easier level (no choice at all, the part already half in its socket)?
4. **Bip places a part** (`full-6` rung 6): keep it in Band 5, or stop at the break point so the child always finishes?
5. **Sleepers.** One new sleeper per band (each needs Gemini art: asleep / stir / awake), or reuse Moustache and Bruno?
6. **Rewards.** L3 flies a whisk to Bip. A prop per level, per band, or only at the band ends?
7. **Replay after the end screen.** Today the hub opens the end screen once every level is won; should it offer a level picker?

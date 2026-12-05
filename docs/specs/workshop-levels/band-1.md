# Workshop levels, Band 1 (L1-L6): "one part"

Status: **draft for Maor's approval** (with `curve.md` revision 2). Gemini fills the sketch slots below; implementation starts
only after Maor approves this doc and the sketches.
Inputs: `curve.md` (Band 1), Gemini's curve review on PR #161 (comment 7405688816), the team lead's decisions of 2026-12-04, the
ported configs `src/content/workshop-levels/l01.json`-`l04.json` (PR #161).

## Band rules

- **Who:** the younger child (about 2.5) must be able to play every Band 1 level; the older one (5) should breeze through it.
- **One placed part per level.** One new idea per level (L6 is a recap and adds none).
- **Always guided:** a socket or the soft magnet puts the part in place; markers always on (`markerBand: early`); `short-2` ladder
  (French-first, Maor 2026-12-05: each level has `vo.help` with two French lines on the 1st and 2nd help/failure; the Hebrew
  `ear` line plays on the 3rd tap; glow + ghost use `vo-fr-robot-regarde`; the 3rd may still add the breathe once). Bip never
  places a part in Band 1.
- **Sleepers:** Moustache (bakery: L1-L3, L6) and Bruno (mailroom: L4-L5). Win: the sleeper wakes and says the level's French line,
  then Bip's French bravo.
- **Reward:** L3's whisk (existing exception) and the Band 1 reward prop at L6.
- **Art:** image-model art only (existing library art or new WebP slots Gemini fills); nothing code-drawn. Help is French-first
  (`vo.help` twice, then the Hebrew `ear` line on the 3rd tap). Win lines are French (the sleepers and Bip's bravo). No English,
  no on-screen text.

## Overview

| Level | New idea | Part | Placement | Decoy | Hazard | Config vs ported |
|---|---|---|---|---|---|---|
| L1 | drag the ramp into its spot, press Play | 1 ↘ ramp | one wide socket | none | none | **changes** (placeholder replaced) |
| L2 | choose the right facing (↘, not ↙) | 1 ramp of 2 | magnet to S1 | the ↙ ramp | paint pot | as ported |
| L3 | tap the ramp to flip it | 1 ramp (starts ↙) | magnet to A | none | paint pot | as ported |
| L4 | stand a plank up to stop the parcel | 1 plank | one socket, P1 | none | none | **changes** (split: decoy and wrong spots removed) |
| L5 | lay a plank flat as a bridge | 1 plank | one socket | none | the gap | **new** |
| L6 | recap: pick the ramp, flip it, place it | 1 ramp + 1 decoy | magnet to the hint socket | the plank | paint pot | **new** |

## L1 "Premier essai" — the zero-choice ramp

- **Goal:** the ball drops from the chute, rolls down the ↘ ramp and rings the bell; Moustache wakes.
- **Parts:** one ↘ ramp in the tray (no other part). Start object: the ball. Goal: the bell.
- **New idea:** drag a part to its glowing spot and press Play. Nothing can go wrong except leaving the spot empty.
- **Board:** Moustache's bakery, the chute at the top, one wide ramp socket under it, the bell to the right. **No paint pot.**
- **Help / hint:** `vo.help` is two new French lines (1st and 2nd tap). The 3rd tap is the Hebrew `ear` (new clip `vo-he-ws-l01-hint`): « שימי את הרמפה כאן! » ("put the ramp here!").
- **Win (Moustache, French, new clip `vo-fr-ws-l01-ding`):** « Ding ! Bonjour, mon petit robot ! »
- **Config change vs the ported placeholder** (`l01.json` today is L2's machine with one ramp):
  - `placement.mode: "sockets"` with S1 `snapRadius` about 150 (a drop near the spot snaps in; anywhere else springs back to the tray);
    drop the `free` socket `ramp-a` and its build entry.
  - Remove the paint pot (`basket` `pot`) and the `pot` fail reason; the only failure is `no-goal` (the spot left empty).
  - `vo.help` → two French L1 help lines; `vo.ear` → the Hebrew L1 hint (3rd tap); `vo.win` → the L1 line + the French bravo; `decor.scene.placeholder` removed.
  - Re-run sim50 for the one solution (S1 ↘) and the `empty` wrong row.
- **Sketch slot:** `docs/specs/workshop-levels/sketches/band-1/l01.webp` — one chunky ↘ ramp with a clear slope, a brass bell,
  a simple chute, the wide hint socket, an uncluttered bakery background, Moustache asleep; no paint pot.

## L2 "Par où ?" — which way? (as ported)

- **Goal:** the ball needs to go right to the bell.
- **Parts:** two ramps in the tray, one ↘ and one ↙; one goes in S1. Hint socket S1, a wrong slot S2, magnet in free mode.
- **New idea:** the facing matters (the ↙ ramp, or S2, sends the ball into the paint pot: a flour/paint puff, Moustache stirs).
- **Help / hint:** `vo.help` is two French lines; the 3rd tap is the Hebrew `ear` (existing `vo-he-ws-l02-hint`): « לאיזה צד הכדור צריך ללכת? נסי את הרמפה השנייה ».
- **Win (existing `vo-fr-ws-l02-farine`):** « Qui a mis de la farine sur mon nez ? »
- **Config:** no change. Note for the younger child: the ↙ ramp is the first choice in the band; the rung-2 ghost shows the ↘
  ramp in S1 from the second failure.
- **Sketch:** none needed (existing art).

## L3 "La tour en zigzag" — tap to flip (as ported)

- **Goal:** the ball must go right on ramp A, then fixed ramp B sends it back to the bell.
- **Parts:** one ramp that starts ↙ in the tray (`startFlipped`, `flip: "tap"`); hint socket A, a wrong slot C.
- **New idea:** a tap on a placed ramp flips it.
- **Help / hint:** `vo.help` is two French lines; the 3rd tap is the Hebrew `ear` (existing `vo-he-ws-l03-hint`): « הפכי את הרמפה – תלחצי עליה ».
- **Win (existing `vo-fr-ws-l03-debout`):** « Debout ! Les croissants sont prêts ! » — the whisk flies to Bip.
- **Config:** no change. Follow-up (scene, not config; not Band 1 blocking): a 2.5-year-old may not discover the tap, so after the
  first failure the placed ramp could pulse once as a "tap me" cue (existing art only). Listed for Maor; not designed here.
- **Sketch:** none needed.

## L4 "Le colis de Bruno" — the standing plank (split)

- **Goal:** the parcel slides off Bruno's shelf; a plank standing on P1 stops it so it drops into Bruno's basket; Bruno wakes.
- **Parts:** one plank in the tray (stands at 90°). Start object: the parcel. Goal: the basket.
- **New idea:** a standing plank stops something. Bruno, the parcel and the basket are story dressing, not a choice.
- **Help / hint:** `vo.help` is two French lines; the 3rd tap is the Hebrew `ear` (existing `vo-he-ws-l04-hint`): « העמידי את הקרש ».
- **Win (existing `vo-fr-ws-l04-colis`):** « Un colis ? Pour moi ? »
- **Config change vs ported (the split):**
  - Tray: the plank only — remove the decoy ↙ ramp (and the `ramp-P1` build entry and the `ramp ↙ P1` wrong row).
  - Sockets: P1 only, `snapRadius` raised from 90 to about 130 — remove P2 and P3 (and their build entries and wrong rows).
  - The solution (plank on P1 at 90°) is unchanged; re-run sim50 and keep the `empty` wrong row.
  - The decoy idea moves to L6 (and L2 already teaches the facing choice).
- **Sketch:** none needed (existing Bruno, mailroom, parcel, basket and plank art).

## L5 "Le pont" — the plank as a bridge (new)

- **Goal:** the parcel rolls along Bruno's mailroom counter, there is a gap in the counter; a plank laid flat across the gap lets it
  roll on into the basket; Bruno wakes.
- **Parts:** one plank in the tray, placed **lying flat** (0°) in one wide socket over the gap. Start object: the parcel (pushed, as
  in L4). Goal: the basket.
- **New idea:** the same plank lying down makes a bridge (in L4 it stood up as a stopper).
- **Wrong:** the gap left empty → the parcel falls into the gap (a soft thud, Bruno stirs) — `no-goal`. No decoy.
- **Help / hint:** `vo.help` is two new French lines; the 3rd tap is the Hebrew `ear` (new clip `vo-he-ws-l05-hint`): « שימי את הקרש כמו גשר » ("put the plank like a bridge").
- **Win (Bruno, French, new clip `vo-fr-ws-l05-pont`):** « Mon colis a traversé le pont ! »
- **Config:** new `l05.json`: `placement.mode: "sockets"`, one plank socket over the gap with `snapAngles: ["0"]`, `snapRadius`
  about 130; the plank built with the `plankAt` part (exists in the engine, not yet used by a live level) — confirm in the sim that
  a 0° `plankAt` carries the parcel across, and that the generic scene draws a lying plank from `boardPoseOf` (a `decor.scene.poses`
  entry with `angle: 0`). Markers `early`, `short-2`.
- **Sketch slot:** `docs/specs/workshop-levels/sketches/band-1/l05.webp` — a long horizontal plank (a bridge, not the standing L4
  stopper) over a visible gap in Bruno's mailroom counter, the parcel at the start, the basket at the end, Bruno asleep.

## L6 "Le chapeau du boulanger" — Band 1 finale (new, recap)

- **Goal:** back in the bakery: the ball needs a ↘ ramp in the hint socket to reach the bell; Moustache wakes and his baker's hat
  flies to Bip (the Band 1 reward).
- **Parts:** two parts in the tray: a ramp that starts ↙ (flip by a tap) and a plank (the decoy: a different shape, easy to tell
  apart). One hint socket, the magnet in free mode (as L2/L3), the paint pot as the hazard.
- **New idea:** none (recap): pick the right part (L4/L5's plank is not the answer here), flip it (L3), place it (L1/L2).
- **Help / hint:** `vo.help` is two new French lines; the 3rd tap is the Hebrew `ear` (new clip `vo-he-ws-l06-hint`): « קחי את הרמפה, ולחצי עליה כדי להפוך אותה » ("take the ramp, and tap it to
  turn it around").
- **Win (Moustache, French, new clip `vo-fr-ws-l06-chapeau`):** « Mon chapeau ! Pour toi, petit robot ! » — the reward prop flies to Bip.
- **Config:** new `l06.json`: L3-style board (chute, hint socket, paint pot, bell); tray `ramp` (`startFlipped`, `flip: "tap"`) +
  `plank` (decoy: the plank in the ramp socket springs back, `wrong-part`); `decor.scene.reward: { art: "<band-1 reward prop>" }`.
  Wrong rows: ramp ↙ in the socket (pot), empty. Markers `early`, `short-2`.
- **Sketch slot:** `docs/specs/workshop-levels/sketches/band-1/l06.webp` — the bakery board with the hint socket and the paint pot,
  the tray with a ramp (shown ↙) and an obvious plank decoy, Moustache asleep, and the reward prop (one object: a baker's hat).

## Voice-over for Band 1 (French-first help plus the existing Hebrew `ear` and French win lines)

Each level has `vo.help` with two French help lines (Gemini's lane, free quota), then the Hebrew `ear` on the 3rd tap.
The look line is `vo-fr-robot-regarde`. The bravo is French. The Hebrew `ear` clips below stay as the 3rd-tap line.
The new French `vo.help` lines are additional clips on top of this table (count TBD in Gemini's voice lane).


| Key (proposed) | Speaker | Lang | Line |
|---|---|---|---|
| `vo-he-ws-l01-hint` | Bip | he | « שימי את הרמפה כאן! » |
| `vo-fr-ws-l01-ding` | Moustache | fr | « Ding ! Bonjour, mon petit robot ! » |
| `vo-he-ws-l05-hint` | Bip | he | « שימי את הקרש כמו גשר » |
| `vo-fr-ws-l05-pont` | Bruno | fr | « Mon colis a traversé le pont ! » |
| `vo-he-ws-l06-hint` | Bip | he | « קחי את הרמפה, ולחצי עליה כדי להפוך אותה » |
| `vo-fr-ws-l06-chapeau` | Moustache | fr | « Mon chapeau ! Pour toi, petit robot ! » |

Reused: the L2-L4 Hebrew `ear` and French win lines, `vo-fr-robot-regarde`, `vo-he-robot-breathe`, and the French bravo. Audio is Gemini's lane;
any paid TTS needs Maor's approval first.

## New art for Band 1 (Gemini, after the sketches are approved)

- L1: no new parts (existing ramp, bell, chute, bakery background); only the uncluttered board composition.
- L5: a counter with a gap in Bruno's mailroom (or a background variant), the plank drawn lying flat if the existing
  `part-plank` does not read well rotated.
- L6: the Band 1 reward prop (a baker's hat) as a library WebP.
- Sleepers: reuse Moustache and Bruno asleep / stir / awake (approved art).

## Engine needs for Band 1 (all small; none of the curve's Band 2-5 gaps)

- L5: the first live use of `plankAt` at 0° in a socket (factory exists; sim-verify; scene pose via `decor.scene.poses`).
- L6: a reward prop art id in the manifest (the `reward.art` field already exists).
- L1 / L4: config edits only.

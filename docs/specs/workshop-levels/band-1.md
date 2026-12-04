# Workshop levels, Band 1 (L1-L6): "one part"

Status: **approved (Maor 2026-12-04 14:17); each level's sketch approval gates the merge** (with `curve.md` revision 2). Gemini
fills the sketch slots below (`sketches/band-1/README.md`).
Inputs: `curve.md` (Band 1), Gemini's curve review on PR #161 (comment 7405688816), the team lead's decisions of 2026-12-04, the
ported configs `src/content/workshop-levels/l01.json`-`l04.json` (PR #161).

## Band rules

- **Who:** the younger child (about 2.5) must be able to play every Band 1 level; the older one (5) should breeze through it.
- **One placed part per level.** One new idea per level (L6 is a recap and adds none).
- **Always guided:** a socket or the soft magnet puts the part in place; markers always on (`markerBand: early`); `short-2` ladder
  (1st failure: the level's hint line; 2nd and later: glow + ghost of the right part in its facing with `vo-he-hint-look`
  « תראי לכאן! »; the 3rd adds `vo-he-robot-breathe` once). Bip never places a part in Band 1.
- **Sleepers:** Moustache (bakery: L1-L3, L6) and Bruno (mailroom: L4-L5). Win: the sleeper wakes and says the level's French line,
  then Bip's `vo-he-win-bravo` « כל הכבוד! ».
- **Reward:** L3's whisk (existing exception) and the Band 1 reward prop at L6.
- **Art:** image-model art only (existing library art or new WebP slots Gemini fills); nothing code-drawn. Hint lines are Hebrew
  (Bip), win lines French (the sleepers); no English, no on-screen text.

## Overview

| Level | New idea | Part | Placement | Decoy | Hazard | Config vs ported |
|---|---|---|---|---|---|---|
| L1 | drag the ramp into its spot, press Play | 1 ↘ ramp | one wide socket | none | none | **changes** (placeholder replaced) |
| L2 | choose the right facing (↘, not ↙) | 1 ramp of 2 | magnet to S1 | the ↙ ramp | paint pot | as ported, sleeper moved |
| L3 | tap the ramp to flip it | 1 ramp (starts ↙) | magnet to A | none | paint pot | as ported |
| L4 | stand a plank up to stop the parcel | 1 plank | one socket, P1 | none | none | **changes** (split: decoy and wrong spots removed) |
| L5 | lay a plank flat as a bridge | 1 plank | one socket | none | the gap | **new** |
| L6 | recap: pick the ramp, flip it, place it | 1 ramp + 1 decoy | one socket (snap) | the plank | paint pot | **new** |

## L1 "Premier essai" — the zero-choice ramp

- **Goal:** the ball drops from the chute, rolls down the ↘ ramp and rings the bell; Moustache wakes.
- **Parts:** one ↘ ramp in the tray (no other part). Start object: the ball. Goal: the bell.
- **New idea:** drag a part to its glowing spot and press Play. Nothing can go wrong except leaving the spot empty.
- **Board:** Moustache's bakery, the chute at the top, one wide ramp socket under it, the bell to the right. **No paint pot.**
- **Hint (Bip, Hebrew, new clip `vo-he-ws-l01-hint`):** « שימי את הרמפה כאן! » ("put the ramp here!").
- **Win (Moustache, French, new clip `vo-fr-ws-l01-ding`):** « Ding ! Bonjour, mon petit robot ! »
- **Config change vs the ported placeholder** (`l01.json` today is L2's machine with one ramp):
  - `placement.mode: "sockets"` with S1 `snapRadius` about 150 (a drop near the spot snaps in; anywhere else springs back to the tray);
    drop the `free` socket `ramp-a` and its build entry.
  - Remove the paint pot (`basket` `pot`) and the `pot` fail reason; the only failure is `no-goal` (the spot left empty).
  - `vo.ear` → the new L1 hint; `vo.win` → the L1 line + `win-bravo-he`; `decor.scene.placeholder` removed.
  - Sleeper Moustache at x 180, y 554, scale 1 (PR #174's values; the same in L2 and L6: at y 590 the awake Moustache's feet hit the tray on the win).
  - Re-run sim50 for the one solution (S1 ↘) and the `empty` wrong row.
- **Sketch slot:** `docs/specs/workshop-levels/sketches/band-1/l01.webp` — one chunky ↘ ramp with a clear slope, a brass bell,
  a simple chute, the wide hint socket, an uncluttered bakery background, Moustache asleep; no paint pot.

## L2 "Par où ?" — which way? (as ported, sleeper moved)

- **Goal:** the ball needs to go right to the bell.
- **Parts:** two ramps in the tray, one ↘ and one ↙; one goes in S1. Hint socket S1, a wrong slot S2, magnet in free mode.
- **New idea:** the facing matters (the ↙ ramp in S1 sends the ball into the paint pot: a flour/paint puff, Moustache stirs). A ramp
  in S2 (either facing) misses the bell and the ball lands under the chute (`no-goal`, as in `l02.json`; the ported config is the truth).
- **Hint (existing `vo-he-ws-l02-hint`):** « לאיזה צד הכדור צריך ללכת? נסי את הרמפה השנייה ».
- **Win (existing `vo-fr-ws-l02-farine`):** « Qui a mis de la farine sur mon nez ? »
- **Config:** as ported except the sleeper: Moustache at x 180, y 554, scale 1 (PR #174's values, was x 1200, y 640, scale 0.5; at y 590 the awake Moustache's feet hit the tray on the win).
  Note for the younger child: the ↙ ramp is the first choice in the band; the rung-2 ghost shows the ↘
  ramp in S1 from the second failure.
- **Sketch:** none needed (existing art).

## L3 "La tour en zigzag" — tap to flip (as ported)

- **Goal:** the ball must go right on ramp A, then fixed ramp B sends it back to the bell.
- **Parts:** one ramp that starts ↙ in the tray (`startFlipped`, `flip: "tap"`); hint socket A, a wrong slot C.
- **New idea:** a tap on a placed ramp flips it.
- **Hint (existing `vo-he-ws-l03-hint`):** « הפכי את הרמפה – תלחצי עליה ».
- **Win (existing `vo-fr-ws-l03-debout`):** « Debout ! Les croissants sont prêts ! » — the whisk flies to Bip.
- **Config:** no change. Follow-up (scene, not config; not Band 1 blocking): a 2.5-year-old may not discover the tap, so after the
  first failure the placed ramp could pulse once as a "tap me" cue (existing art only). Listed for Maor; not designed here.
- **Sketch:** none needed.

## L4 "Le colis de Bruno" — the standing plank (split)

- **Goal:** the parcel slides off Bruno's shelf; a plank standing on P1 stops it so it drops into Bruno's basket; Bruno wakes.
- **Parts:** one plank in the tray (stands at 90°). Start object: the parcel. Goal: the basket.
- **New idea:** a standing plank stops something. Bruno, the parcel and the basket are story dressing, not a choice.
- **Hint (existing `vo-he-ws-l04-hint`):** « העמידי את הקרש ».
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
- **Hint (Bip, Hebrew, new clip `vo-he-ws-l05-bridge-hint`):** « שימי את הקרש כמו גשר » ("put the plank like a bridge").
- **Win (Bruno, French, new clip `vo-fr-ws-l05-pont`):** « Mon colis a traversé le pont ! »
- **Config:** new `l05.json`: `placement.mode: "sockets"`, one plank socket over the gap with `snapAngles: ["0"]`, `snapRadius`
  about 130; the plank built with the `plankAt` part (exists in the engine, not yet used by a live level) — confirm in the sim that
  a 0° `plankAt` carries the parcel across, and that the generic scene draws a lying plank from `boardPoseOf` (a `decor.scene.poses`
  entry with `angle: 0`). Markers `early`, `short-2`.
- **Coordinates (board 1280×800, floor y 700):** the parcel starts at (150, 232) on L4's shelf (rect centre (210, 300), 300×28,
  0.22 rad), pushed with vx 2, down L4's slide (352, 316)→(560, 460). Counter A: x 540-700, top y 460 (24 thick). **The gap: x 700-860**
  (160 px), closed below by two counter legs (x 680-700 and x 860-880, down to the floor) so an unbridged parcel rests in it.
  Counter B: x 860-960, top y 460. **Plank socket G: (780, 470)** (the 180 px plank's top flush with the counter), `snapAngles: ["0"]`,
  radius 130. **Basket at the right end of the counter, past the gap: x 972-1080, top y 520, bottom y 584** (wall 12), on a counter-end
  shelf x 960-1092, y 584-608; back wall x 1100-1120, y 200-700. Bruno asleep at (1190, 655), scale 0.4.
- **Sketch slot:** `docs/specs/workshop-levels/sketches/band-1/l05.webp` — a long horizontal plank (a bridge, not the standing L4
  stopper) over a visible gap in Bruno's mailroom counter, the parcel at the start, the basket at the end, Bruno asleep.

## L6 "Le chapeau du boulanger" — Band 1 finale (new, recap)

- **Goal:** back in the bakery: the ball needs a ↘ ramp in the hint socket to reach the bell; Moustache wakes and a spare baker's hat
  (hanging on a hook; Moustache keeps the toque he always wears) flies to Bip (the Band 1 reward).
- **Parts:** two parts in the tray: a ramp that starts ↙ (flip by a tap) and a plank (the decoy: a different shape, easy to tell
  apart). One hint socket (sockets mode: the ramp snaps within 150 px, the plank springs back), the paint pot as the hazard.
- **New idea:** none (recap): pick the right part (L4/L5's plank is not the answer here), flip it (L3), place it (L1/L2).
- **Hint (Bip, Hebrew, new clip `vo-he-ws-l06-recap-hint`):** « קחי את הרמפה, ולחצי עליה כדי להפוך אותה » ("take the ramp, and tap it to
  turn it around").
- **Win (Moustache, French, new clip `vo-fr-ws-l06-chapeau`):** « Mon chapeau ! Pour toi, petit robot ! » — the reward prop flies to Bip.
- **Board:** a **single-ramp** bakery path, not L3's zigzag (no fixed ramp B): L2's board with one socket — chute x 640, hint socket
  A (640, 380), bench x 760-1100 at y 560 with its wall, bell (880, 520), paint pot x 270-380 (top 630), Moustache at (180, 554),
  scale 1 (as L1/L2). ↘ in A → bench → bell; ↙ in A → the pot.
- **Config:** new `l06.json`: the single-ramp board above (chute, hint socket, paint pot, bell); tray `ramp` (`startFlipped`, `flip: "tap"`) +
  `plank` (decoy: the plank in the ramp socket springs back, `wrong-part`); `decor.scene.reward: { art: "<band-1 reward prop>" }`.
  Wrong rows: ramp ↙ in the socket (pot), empty. Markers `early`, `short-2`.
- **Sketch slot:** `docs/specs/workshop-levels/sketches/band-1/l06.webp` — the bakery board with the hint socket and the paint pot,
  the tray with a ramp (shown ↙) and an obvious plank decoy, Moustache asleep (wearing his toque), and the reward prop: a spare baker's hat hanging on a wall hook.

## Voice-over for Band 1 (6 new clips, inside the curve's ~48 cap)

| Key (proposed) | Speaker | Lang | Line |
|---|---|---|---|
| `vo-he-ws-l01-hint` | Bip | he | « שימי את הרמפה כאן! » |
| `vo-fr-ws-l01-ding` | Moustache | fr | « Ding ! Bonjour, mon petit robot ! » |
| `vo-he-ws-l05-bridge-hint` | Bip | he | « שימי את הקרש כמו גשר » |
| `vo-fr-ws-l05-pont` | Bruno | fr | « Mon colis a traversé le pont ! » |
| `vo-he-ws-l06-recap-hint` | Bip | he | « קחי את הרמפה, ולחצי עליה כדי להפוך אותה » |
| `vo-fr-ws-l06-chapeau` | Moustache | fr | « Mon chapeau ! Pour toi, petit robot ! » |

Reused: the L2-L4 hint and win lines, `vo-he-hint-look`, `vo-he-robot-breathe`, `vo-he-win-bravo`. Audio is Gemini's lane;
any paid TTS needs Maor's approval first.

## New art for Band 1 (Gemini, after the sketches are approved)

- L1: no new parts (existing ramp, bell, chute, bakery background); only the uncluttered board composition.
- L5: a counter with a gap in Bruno's mailroom (or a background variant), the plank drawn lying flat if the existing
  `part-plank` does not read well rotated.
- L6: the Band 1 reward prop, a spare baker's hat (as it hangs on a hook; Moustache's sprites already wear a toque) as a library WebP.
- Sleepers: reuse Moustache and Bruno asleep / stir / awake (approved art).

## Engine needs for Band 1 (all small; none of the curve's Band 2-5 gaps)

- L5: the first live use of `plankAt` at 0° in a socket (factory exists; sim-verify; scene pose via `decor.scene.poses`).
- L6: a reward prop art id in the manifest (the `reward.art` field already exists).
- L1 / L4: config edits only.

## Implementation notes (feat/workshop-band-1)

What shipped (configs in `src/content/workshop-levels/`; sim50 rows in the existing `tests/unit/workshop-l2-l4.l{2,3,4}-sim50.test.ts`,
seeds 1-50, jitter 2; ACs in `docs/specs/workshop-l2-l4.md` AC-16..AC-18):

| Level | Rows (50 runs each) | Budget |
|---|---|---|
| L1 | ramp ↘ S1 50/50 (median / p95 0.95 / 0.95 s); empty 0/50 (`no-goal`) | 1.5 s |
| L2, L3 | unchanged (L2: sleeper position only, L1/L2/L6 = PR #174's x 180, y 554, scale 1) | 1.5 s / 3.0 s |
| L4 | plank P1 90° 50/50 (3.28 / 3.30 s); empty 0/50 | 5.0 s |
| L5 | plank G 0° (`plankAt`) 50/50 (4.53 / 4.62 s); empty 0/50 (the parcel rests in the gap, `no-goal`) | 7.0 s |
| L6 | ramp ↘ A 50/50 (0.95 / 0.95 s); ramp ↙ A 0/50 (pot 50/50); empty 0/50 | 1.5 s |

- **L1:** `placement.mode: "sockets"`, S1 radius 150, no `free` socket, no paint pot, `failReasons` = `no-goal` only, tray = one ↘ ramp,
  `decor.scene.placeholder` removed (the schema field stays, unused).
- **L4:** P1 only (accepts the plank only, radius 130); the decoy ramp, P2, P3, their build entries, wrong rows and the ramp pose are gone.
- **L5:** L4's mailroom (bg, Bruno, parcel, basket, plank art); shelf + slide to counter A (y 460), a 160 px gap (x 700-860) closed by
  two counter legs so an unbridged parcel rests in it, counter B to x 960, basket at the counter's right end (x 972-1080, y 520-584, on
  a counter-end shelf), back wall x 1100; socket G (780, 470),
  `snapAngles: ["0"]`, radius 130; scene pose `{ kind: plank, angle: 0 }`; Bruno moved to x 1190 (clear of the basket). The
  counters and gap are drawn by the generic scene's existing fixture drawing (same as every level's benches); no new shape code.
- **L6:** a single-ramp bakery path (L2's board, one socket A; no fixed ramp B). **Deviation:** `placement.mode: "sockets"` (not free + magnet): the engine's
  `parseLevelDef` refuses a free-mode level whose tray part (the plank decoy) has no `free` socket, and giving the plank a free socket
  would let it land anywhere instead of springing back. In sockets mode the ramp snaps to A within 150 px and the plank on A springs
  back as `wrong-part` (unit-tested). Reward `prop-baker-hat`.

Stand-ins (no fake media; each is a pointer to existing approved media, swapped by data only):

- **Reward art `prop-baker-hat`:** an `aliases` entry on `prop-whisk` in `src/content/workshopLibraryAssets.json`, so it resolves to the
  whisk WebP (`art.extras` keeps `prop-whisk`, the canonical id the loader keys). When Gemini delivers
  `public/art/mystery-egg/prop-baker-hat.webp`: add a real `prop-baker-hat` entry, drop the alias, list it in L6 `art.extras`.
- **VO:** the registry keys the configs name (`l1-hint`, `l1-ding`, `l5-hint`, `l5-pont`, `l6-hint`, `l6-chapeau`) point at existing
  delivered clips: `vo-he-hint-look`, `vo-fr-ws-l03-debout`, `vo-he-hint-look`, `vo-fr-ws-l06-courrier`, `vo-he-ws-l03-hint`,
  `vo-fr-ws-l03-debout`. No manifest entry is added for an unrecorded clip: the manifest test requires every file to exist, and a
  missing file plays the provider's chime. When a clip lands, add its manifest entry and point the slot at it (no config change).
- **Hint ids (decided, steering 2):** `vo-he-ws-l05-hint` and `vo-he-ws-l06-hint` are delivered clips of the old domino design
  (« שימי את הדומינו באמצע החור », « אסור שיהיה חור גדול בשורה ») and stay untouched; the new L5/L6 hints use the new ids
  `vo-he-ws-l05-bridge-hint` and `vo-he-ws-l06-recap-hint`.

Gemini slots: the three sketches (`sketches/band-1/README.md`); the six VO clips above; `prop-baker-hat.webp`; optionally the L5
counter-with-gap art and a lying `part-plank` if the rotated `prop-plank` does not read well.

Steering decisions applied (parent agent, 2026-12-04 14:31): L6 is a single-ramp path (not L3's zigzag); the L6 reward is a spare
baker's hat on a hook; L5's basket sits at the right end of the counter, past the gap (coordinates above); L1/L2 (and L6) sleeper at x 180, y 554, scale 1 per PR #174 (steering 3; Bruno in L5 at (1190, 655), scale 0.4, like L4: feet on the floor, clear of the tray); L2 S2 is `no-goal` (the ported config).
Steering 2 (2026-12-04): L6 stays on sockets placement (the engine finding above is accepted; no magnet / free mode in L6); the
L5/L6 hints use the new ids `vo-he-ws-l05-bridge-hint` and `vo-he-ws-l06-recap-hint`.

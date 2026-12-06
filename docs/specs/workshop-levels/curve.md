# Workshop levels: the difficulty curve (30 levels, 5 bands of 6)

Status: **draft, revision 2** after Gemini's curve review on PR #161 (comment 7405688816) and the team lead's decisions of
2026-12-04. Not approved yet: Maor approves the curve together with the Band 1 design (`band-1.md`).
Nothing here is implemented in PR #161 beyond L1-L4 as level configs; each band design doc (`docs/specs/workshop-levels/band-<n>.md`,
with Gemini sketches) turns its band into level configs.

Context: Maor's approved 30-level plan (2026-12-03): a data-driven level engine first (PR #161: every level is a JSON config,
`src/content/workshop-levels/l<NN>.json`, played by one generic scene), then 5 difficulty bands of 6 levels. Each band goes
design doc with Gemini sketches → Maor approves → Gemini images → implementation, in parallel lanes with Gemini.

**Numbering (decided by the team lead, 2026-12-04): L1-L30.** Five bands of six; Band 1 = L1-L6 (the new easiest L1, the
ported L2-L4, new L5-L6). The older "L5-L34" wording meant "30 more on top of L1-L4" and no longer applies.

## Who plays it

Two girls, about 2.5 and 5 years old, on a family tablet (landscape first). Neither reads: no on-screen text. Help is by voice
(Bip, French-first: `vo.help` twice, then the Hebrew `ear` line on the 3rd tap; the look line is `vo-fr-robot-regarde`; the bravo is French), glow, ghost parts and markers. One machine per level, one sleeper to wake, one Play button. A level should be
winnable by the 5-year-old alone in about 1-3 minutes. **Band 1 must be playable by the 2.5-year-old** (a parent may sit next to
her, but the level itself must not need reading, discovering a hidden gesture or choosing between look-alike parts at first).

## The knobs

Every level config sets these. The curve moves **one knob per level, at most two in Bands 3-4** (a new part kind counts as one
knob; the story dressing — sleeper, start object, goal object — does not, but a level never changes all three at once).

| Knob | Easiest | Hardest | Where it lives in the config |
|---|---|---|---|
| Parts the child places | 1 | 4-5 | `tray` + `build` entries with `socket` |
| Decoys in the tray (parts that are not needed) | 0 | 2 | `tray` minus the solution |
| Placement | a socket with a wide snap (`sockets`, the part snaps in or springs back) | free placement anywhere legal, no visible spot | `placement.mode` `sockets` / `free`, `snapRadius`; the soft magnet in `free` mode is 40-110 board px (`freePlacement/scale.ts`) |
| Markers (where a part goes) | always shown | hidden until 2 failed runs | `markerBand` (see the engine gaps) |
| Facing / angle | fixed | flip by a tap, then 15° rotation | tray `variants`, `flip`, `startFlipped`, socket `snapAngles` |
| Hazard (a wrong path that visibly fails) | none | several | `failReasons` + a `basket` part (the L1-L3 paint pot) |
| Chain length (steps from Play to the wake-up) | 1 (ball → ramp → bell) | 4-5 | `build` + `sensors` + `goal.requires` |
| Part kinds in play | ramp | ramp, plank, dominoRow, seesaw, lever, rope, pulley, catapult, tippingTray, book … | `build[].kind` (engine `partKind`) |
| Solutions | many (wide win band) | one or two narrow ones | `solutions`, `wrongRows`, the sim50 / free-sweep tables |
| Hint ladder | `short-2` (hint line, then glow + ghost) | `full-6` (… trajectory, break point, Bip places one part) | `hints.ladder`, `hooks.failPlan` |

Rules that hold in every band:
- One new idea per level. A new part kind is introduced alone (known parts around it, a socket, markers on), then combined.
- Bands 2-4 end on a **recap level** (no new idea: the band's ideas together). Band 1 ends on a gentle recap too (L6).
- Every level is verified by the sim before art: 50 jittered runs of each solution win (sim50), the wrong rows never win.
- All art comes from the image model (existing library art or a WebP slot Gemini fills); nothing is code-drawn.
- No reading, no timer on screen, no fail sound (2026-12-02 tablet feedback). A failed run resets the ball, not the parts.
- **Bip places at most one part, and never the last one**: the child always finishes the machine (rung 6 of `full-6`, Bands 3-5).
- **Rewards:** a flown prop at the band ends only (L6, L12, L18, L24, L30); L3's whisk stays as the existing exception.

## Where today's levels sit (the ported configs, as they are in PR #161)

| Level | Sleeper / start / goal | Parts placed | Placement | Facing | Decoy | Hazard | Ladder |
|---|---|---|---|---|---|---|---|
| L1 (placeholder) | Moustache / ball / bell | 1 ramp (↘ only) | `free`, magnet to hint socket S1 | fixed ↘ | none | paint pot | short-2 |
| L2 | Moustache / ball / bell | 1 ramp | `free`, magnet to S1 (S2 is a wrong slot) | choose: the tray has a ↘ and a ↙ ramp | the ↙ ramp | paint pot | short-2 |
| L3 | Moustache / ball / bell (+ whisk reward) | 1 ramp | `free`, magnet to A (C is a wrong slot) | tap to flip ↙ → ↘ | none | paint pot | short-2 |
| L4 | Bruno / parcel / basket | 1 plank, **standing at 90° as a stopper** | `sockets` P1-P3, `snapRadius` 90 | fixed 90° | a ↙ ramp | none (a miss rolls past the basket) | short-2 |

So, unlike revision 1 said: L2 and L4 already have a decoy, L1-L3 already use free placement with the magnet, L4's plank is a
stopper (not a bridge), and the L1-L3 pot is a fail hazard while L4's basket is the goal. L4 stacks many firsts (Bruno, the parcel,
the basket as the goal, the standing plank, three tight sockets, a decoy). Band 1 below fixes that.

## The bands

### Band 1: L1-L6 "one part" (first touch) — designed in `band-1.md`

- Goal: learn drag → snap → Play → watch, then one choice at a time. **Every level places exactly one part.** Markers always on,
  `short-2` ladder, sockets or the magnet always guide the part (no unguided free placement).
- L1 zero-choice ramp (no decoy, no pot) · L2 facing choice (as ported) · L3 tap to flip (as ported) · L4 the standing plank
  stopper, split: Bruno, the parcel and the basket stay, the decoy ramp and the wrong spots leave · L5 a horizontal plank as a
  **bridge** (new idea) · L6 Band 1 finale: one part, one decoy, a facing/flip recap, the band reward.

### Band 2: L7-L12 "two parts" (combining)

- Goal: two placed parts in one chain; the order matters. Still sockets, markers on, `short-2` (with the ladder pointing at the
  next needed socket, see the engine gaps).
- L7 first two-part chain with known parts (ramp + plank) · L8 `dominoRow` · L9 seesaw · L10 spring · L11 a known pair with one
  decoy · L12 recap (two parts, one decoy, a facing choice) + reward.
- One new kind per level; decoys come back only in L11-L12.

### Band 3: L13-L18 "where does it go?" (free placement)

- L13 opens with **free placement on known parts only** (ramp, plank; no socket for one part, the magnet still helps) and the
  **advanced markers** (hidden until 2 failed runs) — two knobs, nothing else new.
- L14 lever · L15 rope (pull, not cut) · L16 pulley — each on a two-part chain with one free part.
- `full-6` ladder from L14 (trajectory, break point, Bip places one part, never the last).
- L17 three-step chain with known kinds · L18 recap + reward.

### Band 4: L19-L24 "how is it turned?" (angles)

- L19 opens with **15° rotation on known parts** (ramp, plank) and nothing else new.
- L20 catapult · L21 tippingTray · L22 book (a weight) — three new kinds (not four), each with sockets.
- L23 one of them free + rotated · L24 recap + reward. One new sleeper arrives in this band (asleep / stir / awake art).

### Band 5: L25-L30 "the big machine" (finale)

- Grows from 3 to 5 placed parts, 1-2 decoys, free placement, markers hidden, `full-6`.
- No new kinds until L30: L25-L29 combine what she knows; **L30 is the egg finale** (the old L20 machine's ideas: the domino row,
  the lever cord, the scissors, the morning bell; Moustache returns). After it the end screen (`WorkshopFinishedScene`) plays.

## Voice-over budget (cap: about 48 new clips for L1-L30)

| What | Clips | Rule |
|---|---|---|
| French `vo.help` (2 lines per level, Bip) | ~54 | first two help taps; L2-L4 included; Gemini records within the free quota |
| Hebrew `ear` hint per level (Bip), 3rd help tap | 27 | one per new level: L1 and L5-L30; L2-L4 keep their recorded Hebrew lines |
| French sleeper win lines | ~15 | shared inside a band (a sleeper reuses its line across a band; new lines for new sleepers and band ends) |
| Shared mechanic hints (Bip) | ~6 | flip, decoy, two parts, free placement, rotation, hidden markers (French-first; Hebrew only if a 3rd-tap `ear` is used) |
| Shared look / bravo | 2 | look: `vo-fr-robot-regarde`; bravo: French |
| **Total** | **recount in the voice lane** | the old ~48 cap was Hebrew-first; French `vo.help` is additional |

Not recorded: per-level intros, fail lines, part names, English. Reused as is: `vo-fr-robot-regarde`, the French bravo,
`vo-he-robot-breathe`, the existing part names and the L2-L4 Hebrew `ear` lines. Audio is Gemini's lane; any paid TTS needs Maor's approval
first (nothing is spent by this plan).

## Engine gaps (what Bands 2-5 need before they can be built)

Markers become per-level as part of the band work (team lead, 2026-12-04), not in PR #161. Each gap lists the first band it blocks.

| Gap | Today | Needed | Blocks |
|---|---|---|---|
| ~~Short ladder hints only the first socket~~ **Done (lane E2)** | `pack-fail-plan` glows / ghosts the next needed socket across every `glowOrder` entry (`nextNeeded`, per failure, from the current parts); an entry without a solution is skipped | — | was **Band 2** (L7) |
| Start object / release sound enums | **Lists centralised (lane E1):** `levelScene.ts` `START_ARTS` (`part-ball` \| `prop-parcel`) and `RELEASE_SFX` (`sfx-ball-roll` \| `sfx-ws-trapdoor`); a new value is one entry (+ a `START_VIEW_SCALE` row for a start object) | add new start objects / sounds as their art lands | Band 2 if a band-2 level needs a new start object (otherwise later) |
| ~~Hard-coded marker table~~ **Done (lane E1)** | `def.markerBand` is the source of truth; the table and the load-time check are gone; `markerBandForLevel` (early L1-L12, advanced L13-L30) is an authoring default only | — | — |
| ~~Live scene ignored `markersVisible`~~ | **Done (E1 follow-up):** `drawSockets` / `refreshMarkers` consult `markersVisible` with `def.markerBand` and `failedRuns`, the same policy the e2e hook reports. `createLevelMarkers` stays the headless unit-test controller. | — | — |
| ~~No generic `full-6` fail plan~~ **Done (lane E2)** | `full6-fail-plan` (`levels/full6.hooks.ts`), opted into with `hints.ladder: 'full-6'` + `hooks.failPlan: 'full6-fail-plan'` (authoring §7); Bip places one part, never the last. A level that wants the break-point marker still needs a `BREAK_RESOLVERS` entry for its chain | — | was **Band 3** (L14) |
| Per-level legal area for free placement (optional) | legality = bounds, fixtures, keep-outs, other parts | a per-level legal region if a level needs to fence the free part | Band 3 (only if a design asks for it) |
| ~~Level id cap~~ | **Done (lane E1):** `levelDef.id` is `max(30)` | — | — |
| Sleeper enum | **List centralised (lane E1):** `levelScene.ts` `SLEEPERS` (`moustache` \| `bruno`); the scene's speaker is whoever `sleeper.who` names | add the Band 4 sleeper: one `SLEEPERS` entry + its art and VO lines (art first) | **Band 4** |
| 15° rotation in the config | the rotate handle exists; sockets have `snapAngles` (L4: `['90']`) | a per-level 15° snap set in the JSON wired to the handle | **Band 4** (L19) |
| No scissors part | `partKind` has no `scissors` (L20's scissors were handled by its own hooks, now a fixture) | a scissors / cut tray tool (or an equivalent) | **Band 5** (L30 finale); Band 3 too if a rope is cut instead of pulled |
| Replay after the end screen | the hub opens the end screen once every level is won (home button only) | an icon-only level picker up to the highest level cleared, so the younger child can replay Band 1 | not a band blocker; before the curve ships to the tablet |

## Former open questions

Decided by the team lead (2026-12-04):

1. **Numbering:** L1-L30, Band 1 = L1-L6.
2. **Markers:** per-level `markerBand` (early L1-L12, advanced L13-L30), done with the band work, not in PR #161.

Gemini's answers, adopted in this draft (Maor approves with the curve):

3. **The younger child:** an easier zero-choice L1 (one ↘ ramp, one wide socket, markers on, no decoy, no pot); not "already half
   in the socket" (she should learn the drag and the snap).
4. **Bip places a part:** kept in Bands 3-5, at most one part, never the last.
5. **Sleepers:** Moustache and Bruno for Bands 1-3, one new sleeper in Band 4, Moustache returns for L30.
6. **Rewards:** band ends only (L6, L12, L18, L24, L30) plus L3's whisk.
7. **Replay:** an icon-only picker after the end screen (a later code change; listed in the engine gaps).

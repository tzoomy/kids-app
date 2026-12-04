# `workshop-l2-l4` — Workshop levels L2, L3, L4 (pack 1: cup, flip ramp, standing plank)

Status: **approved** (Maor 2026-11-30, relayed by the team lead: build every Workshop level per the v5.1 notes and sketches, in packs of 2-3 levels, each with sim50, e2e, hints, free placement and marker rules; this pack is L2-L4). One item below is an open decision for the owner (the L4 angle deferral).
Pass in progress: **1** (read by `npm run check:ac`).

Design sources (outside the repo, `workshop-v5-notes/`): `workshop-levels-20-v5.md` `### L2`, `### L3`, `### L4`, §0.0/§0.0a, §1.1-1.9, §8 (free placement, decisions §8.11); simulator `sim/levels.cjs` (`X.L2`, `X.L3`, `X.L4`) + `sim/core.cjs`, results `sim/results-v5.1.1-ts125.txt`; sketches `sketches/l02-sketch.png`, `l03`, `l04`. Engine: `docs/specs/workshop-engine.md`, `docs/workshop-level-authoring.md`. Free placement: `docs/specs/workshop-free-placement.md`.

## Summary

Three short Workshop levels after L1, on the shared engine (`WorkshopWorld` + `LevelDef`) and one shared scene class (`WorkshopPackScene`, `src/games/mysteryEgg/workshop/WorkshopPackScene.ts`; scene keys `WorkshopL2Scene`, `WorkshopL3Scene`, `WorkshopL4Scene`). Each is ONE chain with ONE goal; Play releases one start object.

- **L2 "Par où ?"** (Monsieur Moustache): two mirror ramps; the ↘ one under the chute sends the ball along the bench into the bell. The ↙ one drops it into the paint pot, where it stays: the child meets the cup.
- **L3 "La tour en zigzag"** (Moustache, reward level): one ramp that arrives ↙; a tap flips it. Flipped ↘ in A, the ball bounces off the fixed ramp B back left into the low bell. The whisk flies to Bip (cosmetic).
- **L4 "Le colis de Bruno"** (Bruno): the parcel rolls off the live shelf down the slide; a plank standing on spot P1 stops it so it drops into Bruno's basket.

## Learning goals

- **Age 5:** cause and effect with one new idea per level (L2 the ramp's facing and the cup that keeps a ball, L3 flipping a part, L4 a standing plank as a stop); persistence after a failed run; French listening (the sleepers' reaction lines). Hebrew hints from Bip (feminine singular) name the problem, never the solution until the 2nd failed run.
- **Age 2:** none (the Workshop is the age-5 world).

## World and why

The Machine Workshop, levels 2-4 (arc 1 Monsieur Moustache L1-L3, arc 2 Bruno L4-L6). They open from the Workshop through the per-profile progression (`docs/specs/home-workshop.md` AC-13..AC-16): a win of L1 moves the resume level to L2, then L3, then L4.

## Mechanic

World 1280×800, floor top y 700, `engine.timing.timeScale = 1.25` with the #121 resolver pin (engine defaults). Every number is the notes sim's (`sim/levels.cjs`), built in sim creation order. Run: fixed 1/60 s step, rest = every body slower than 0.05 (angular 0.005) for 60 steps after the first 60, timeout L2 600 steps, L3/L4 720; the run ends on the goal (`run.endOnGoal`). Bells are sensor circles r 44 that ring for a moving body (speed ≥ 0.2 or angular ≥ 0.01).

### L2 "Par où ?"

- **Board:** chute x 640 (walls x 592-598 / 682-688, y 40-150); bench box x 760-1100, y 560-584; bench wall x 1100-1124, y 450-584; paint pot = `basket` `pot` x 270-380, top 630, bottom 700, wall 12 (it keeps a ball; not a goal); bell (880,520). Ball (std) at (640,115), released with no speed (jittered x, y).
- **Tray:** ramp ↘ and ramp ↙ (two copies of the ramp; flip `none`: a tap does not turn them).
- **Sockets:** hint slots **S1 (640,380)** and decoy **S2 (1000,300)** (type `ramp`, marker = the ramp outline); plus one `free` socket per ramp copy.
- **Chain:** drop → ramp ↘ in S1 → bench → bell (`goal:bell`). **Wrong:** ↙ in S1 → the ball drops into the pot and stays (`basket:pot:*`); S2 only, or empty → the ball lands under the chute.

### L3 "La tour en zigzag"

- **Board:** chute x 640; left wall x 20-40, y 300-700; **fixed ramp B ↙ at (880,580)** (a static ramp part, jittered like the sim, built before A); tower wall x 920-944, y 200-540; paint pot `basket` x 360-470, top 430, bottom 520; **bell (740,630)** (v5.1). Ball (std) at (640,95).
- **Tray:** ramp ×1, arrives ↙ (`variants: [down-right, down-left]`, flip `tap`: a tap on the placed ramp, or its flip handle, flips it; back in the tray it is ↙ again).
- **Sockets:** hint slots **A (640,290)** and decoy **C (1100,300)** (type `ramp`); one `free` socket.
- **Chain:** drop → ramp ↘ in A (flipped) → ramp B sends it back left → bell (`goal:bell`). **Wrong:** A ↙ → paint pot; C, or empty → under the chute (rests near x 600, the bell stays silent).
- **Reward (cosmetic):** the whisk (`prop-whisk`) flies to Bip in the finale. Nothing is saved for it in this pack.

### L4 "Le colis de Bruno"

- **Board:** live shelf rect centre (210,300), 300×28, 0.22 rad; slide `seg` (352,316)→(620,500), 24 thick; lip box x 620-660, y 500-524; right wall x 1250-1270, y 100-700; Bruno's **basket** x 680-790, top 640, bottom 700 (the goal). The parcel is the start object: a std ball body (r 34) drawn as `prop-parcel`, at (150,232), pushed with vx 2 (jittered x, y).
- **Tray:** plank ×1 (stands at 90° on its spot), ramp ×1 (decoy, ↙, flip `none`).
- **Sockets (`placement.mode: 'sockets'`, attached part, free placement decision §8.11 #6):** plank spots **P1 foot x 802**, **P2 foot x 500**, **P3 foot x 1080** (type `plank`, the plank stands on its foot at y 700, 240 long, 20 thick); P1 also takes the ramp (built ↙ at (812,580), the sim's pose). A drop snaps to the nearest spot within its radius; the ramp on P2/P3 springs back (`wrong-part`).
- **Chain:** shelf → slide → lip → the standing plank in P1 stops the parcel → basket (`basket:basket:*` → `goal:basket`). **Wrong:** plank in P2 (too early) or P3 (too late), ramp in P1, empty → the parcel misses the basket.
- **Plank angle:** the plank factory (`plankFoot`) takes an angle (`deg`, default **90**) and a snap variant (`'90'`, `'75R'`, ...); P1-P3 list `snapAngles: ['90']` in this pack. The Placement entry keeps its generic `variant` / `at` / `angle` fields.
- **Open decision for the owner:** the plank angle (12 snap states, the round rotate handle, the angle fan, the per-level snap set) is **deferred to PR-R** (team lead's scope cut, 2026-12-02). Until then L4 teaches only "stand the plank on the right spot", and the notes' L4-AC2 (P1 at 0-45° never wins) and L4-AC4 (the handle cycles only this level's snap set) are not built or tested here. PR-R adds the handle and the lying-plank wrong rows on top of `snapAngles`.

### Placement, markers and the magnet (all three)

- **L2/L3 free placement** (`placement.mode: 'free'`): a ramp can be dropped anywhere legal and stays there; within the soft magnet radius (48 CSS px converted with the live board scale, clamped to 40-110 board px; `freePlacement/scale.ts`) of a hint slot (S1/S2, A/C) it snaps to that slot; the parent's snap switch off removes the magnet. Legality as `workshop-free-placement` (bounds, fixtures, bell keep-outs, other parts) **plus the static parts** (the pot walls and floor, the fixed ramp B, the basket): nothing may be placed inside them. A part on a slot is entered as that slot's Placement entry; a free drop as the first free `free` socket's entry with its pose `at`. The world builds the ramp at the entry's pose and variant.
- **Markers:** each typed socket draws its marker (ramp outline; plank spot dot); `free` sockets draw none. The shared marker policy decides visibility (`markersVisible`: L2-L4 are `early`, so the markers show from the first frame; the parent switch shows them everywhere); a marker hides while its socket is occupied. Every finished Play is recorded in the level's attempt counter (`createLevelMarkers`), reset when the child leaves the scene.
- **Bip places a part (shared seam):** in free mode the base scene writes the placed socket's pose into `freeAt` (`at` = the socket centre, plus the part's angle when it has one), so the Placement and the world see the pose Bip chose.

### Hints (short ladder, notes §1.8 adapted; `pack-fail-plan`)

- A tap on Bip at any time: the level's Hebrew hint (`def.vo.ear`): L2 `vo-he-ws-l02-hint` « לאיזה צד הכדור צריך ללכת? נסי את הרמפה השנייה », L3 `vo-he-ws-l03-hint` « הפכי את הרמפה – תלחצי עליה », L4 `vo-he-ws-l04-hint` « העמידי את הקרש ». Not a ladder step.
- 1st failed run: the same hint line (rung 1).
- 2nd and later failed runs: the solution socket glows (S1 / A / P1) and a translucent ghost of the right part in the right facing pulses in it until it is placed (rung 2), with `vo-he-hint-look` « תראי לכאן! ». The 3rd failure adds `vo-he-robot-breathe` once.
- Every failed run: the break-point circle where the chain stopped (the solution socket). No trajectory, and Bip never places a part in L2-L4 (notes §1.8: Bip places only in L15, L18-L20). No buzzer, ever.

### Reactions and finale

- **Fail:** the sleeper stirs (`char-*-stir`) and falls back asleep, silently (no `sfx-ws-yawn`: tablet feedback, it sounds like a horse neigh; the owner picks a replacement); L2/L3 ball in the pot → a paint splash (code-drawn). The board resets after 2.8 s with the parts where she left them.
- **Win:** the sleeper wakes (`char-*-awake`) and says the level's line, then Bip's bravo: L2 `vo-fr-ws-l02-farine` « Qui a mis de la farine sur mon nez ? » (a flour puff), L3 `vo-fr-ws-l03-debout` « Debout ! Les croissants sont prêts ! » (the whisk flies to Bip), L4 `vo-fr-ws-l04-colis` « Un colis ? Pour moi ? »; then `vo-he-win-bravo` « כל הכבוד! ». The level win is recorded through the base seam (`onLevelWon` → `advanceAfterWin`), then a Continue button returns to the Workshop hub.
- **Progression:** (replaces L1 → L20 on main `82a71d4`, where the progression levels were L1 + `PREVIEW_LEVELS` {20}; `docs/specs/home-workshop.md` Mechanic 8 / AC-13 updated with it) the available Workshop levels are L1 plus the registered pack levels (`WORKSHOP_PACK_SCENES`: 2, 3, 4). L1 → L2 → L3 → L4; a win of L4 stays on L4 until the next pack. L20 stays reachable only by its preview route until its predecessors exist (`PREVIEW_LEVELS` = the pack levels plus 20).

### Run numbers (sim, timeScale 1.25, 50 runs ±2 px)

| Level | Placement | Expect | Notes sim | Median / p95 s | Time budget (1.5 × p95, up to 0.5 s) |
|---|---|---|---|---|---|
| L2 | ramp ↘ S1 | win | 50/50 | 0.95 / 0.95 | 1.5 s |
| L2 | ramp ↙ S1 (pot) | fail | 0/50 | — | |
| L2 | ramp ↘ S2 | fail | 0/50 | — | |
| L2 | empty | fail | 0/50 (not in the notes table) | — | |
| L3 | ramp ↘ A (flipped) | win | 50/50 | 1.65 / 1.7 | 3.0 s |
| L3 | ramp ↙ A (pot) | fail | 0/50 | — | |
| L3 | ramp ↘ C | fail | 0/50 | — | |
| L3 | empty | fail | 0/50 | — | |
| L4 | plank P1 90° | win | 50/50 | 3.28 / 3.3 | 5.0 s |
| L4 | plank P2 90° | fail | 0/50 | — | |
| L4 | plank P3 90° | fail | 0/50 | — | |
| L4 | ramp ↙ P1 | fail | (not in the notes table) | — | |
| L4 | empty | fail | 0/50 | — | |

The engine port must reproduce these at seeds 1-50, jitter 2. A deviation is fixed in the port, not in the sim, and reported in the PR.

## Difficulty curve

Not adaptive. Arc 1 step 2 (L2: pick a facing), step 3 (L3: place + flip), arc 2 step 1 (L4: a plank on the right spot).

## Leisure

No leisure earning (the Workshop's rule); the time economy is paused (`TIME_ECONOMY_ENABLED=false`) and nothing here shows time UI.

## Player journey from the map

Profile → the Workshop hub (`MysteryEggScene`) → tap the Workshop (`world-workshop`) → the resume level's scene → drag parts → Play → win → Continue → hub. Preview: `?level=2|3|4` (or `#/workshop/N`) opens the level directly and never changes the stored resume level.

- `data-testid`s: none (canvas only).
- Read hooks under `?e2e=1`: `getMysteryEggInfo()` returns, for the pack scenes, `WorkshopLevelInfo` (`src/games/mysteryEgg/types.ts`): `scene`, `level`, `phase`, `ready`, `failedRuns`, `markersVisible`, `hintRung`, `hintGlow`, `ghost`, `breakPoint`, `sockets` (id, type, centre, occupiedBy, glowing, markerVisible, page rect), `parts` (id, kind, position, angle, socketId, inTray, flipped, page rect), `placement` (the Placement the next Play builds), `lastDrop`, `run`, `events`, `sleeper` (`asleep` / `stir` / `awake`), `reward` (L3 whisk landed), `profileId`, `snapMagnet`, `flipHandle`, `rects` (`playBtn`, `backBtn`, `continueBtn`, `robot`, `part-<id>`, `socket-<id>`), `map` absent. Existing: `getSpokenLines`, `getActiveScenes`. Seed hook: `seedMysteryEggProgress({ workshopLevel })` (existing) for the non-journey cases, which still enter through the hub.

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | L2 sim50 on the engine (`simulate(Matter, LEVELS[2], placement, { seed, jitter: 2 })`, seeds 1-50): ramp ↘ in S1 wins 50/50 within the 1.5 s budget; ramp ↙ in S1 (ends in the pot, `basket:pot:*`), ramp ↘ in S2 and the empty board win 0/50 | 1 | unit | @single-orientation | |
| AC-02 | L3 sim50: ramp ↘ in A wins 50/50 within 3.0 s; ramp ↙ in A (in the pot), ramp ↘ in C and the empty board win 0/50 | 1 | unit | @single-orientation | |
| AC-03 | L4 sim50: the plank (90°) in P1 wins 50/50 within 5.0 s (`goal:basket`); the empty board wins 0/50. Band 1 split (`docs/specs/workshop-levels/band-1.md`): P1 is the only socket (plank only, radius 130) and the plank the only tray part | 1 | unit | @single-orientation | |
| AC-04 | Registry and progression: `LEVELS` holds L1-L6 (one config each), validated at load; `PREVIEW_LEVELS` maps 1-6 to their scenes; progression availability is the level configs, so L1 → 2 → … → 6 and a win of L6 finishes the Workshop (the hub opens the end screen); L20 is not a level; `?level=1..6` parses to the level scenes | 1 | unit | @single-orientation | |
| AC-05 | Pure engine seams: the world emits `goal.id` when ANY event matches `goal.when` (the basket goal; `endOnGoal` ends the run on it, bell goals unchanged); a socketed part with `socketPart` is built only when the placed part matches; the ramp part takes `flip: true` (fixed ramp B); `plankFoot` defaults to 90°; free legality includes static parts (basket walls and floor, fixed ramps); the free resolver snaps to a typed socket within the magnet radius (Voronoi, accepting, free, legal), never with the magnet off, else rests free | 1 | unit | @single-orientation | |
| AC-06 | Bip's placement in free mode writes the placed pose (`at` = the socket centre, `angle` when the part has one) into `freeAt`, so the Placement entry carries it (red test first; pure helper on the base scene seam) | 1 | unit | @single-orientation | |
| AC-07 | Trays: L2 shows two ramps (↘ and ↙), a tap never flips them, and each keeps its facing in the Placement (`variant`); L3's ramp arrives ↙, flips on a tap once placed, and is ↙ again when it returns to the tray; L4's plank stands at 90° on P1 (its only spot) and the ramp is refused there; L5's plank lies flat (0°) on G; L6's plank decoy is refused on A (`wrong-part`) and the ramp snaps there | 1 | unit | @single-orientation | |
| AC-08 | Hint ladder (`pack-fail-plan`): 1st failure → the level's hint line, no glow; 2nd+ → glow + ghost of the solution part in its socket and facing (`vo-he-hint-look`); 3rd adds `vo-he-robot-breathe` once; never a trajectory, a Bip placement or a fail sound (no `sfx-ws-yawn`); a tap on Bip plays `def.vo.ear` (the level's hint) | 1 | unit | @single-orientation | |
| AC-09 | Free-placement sweep (L2, L3) on the engine: on a 30 px grid of legal ramp cells (5 jittered runs each, both facings); every win needs the kid ramp (no chain bypass: with no ramp 0/50); at the solution slot's magnet cells (S1 / A ± 20 px, 50 runs each) the ↘ ramp wins at least 48/50 and the ↙ ramp 0/50; off the slot a ↙ win exists only in the chute column (within 140 px of the chute axis x 640: the ball on the mirrored ramp's short top lip), counted and reported | 1 | unit | @single-orientation | |
| AC-10 | Journey by real taps: profile → hub → Workshop L1 (the placeholder level config: drag the ramp to S1) → win → Continue → hub shows `workshopLevel` 2 → Workshop opens L2 → drag the ↘ ramp to S1 → Play → win (`vo-fr-ws-l02-farine` spoken) → Continue → L3 → drag the ramp to A, flip it with a tap → Play → win → Continue → L4 → drag the plank to P1 → Play → win → Continue → the hub (`workshopLevel` 5, past the last level) → the Workshop opens the end screen (`WorkshopFinishedScene`, never L4 again) → its home button → the hub. After every Continue the hub shows the new resume level, and a reload (profile picked again) resumes at the same stored level Band 1: the journey continues L4 → L5 (the plank flat on G) → L6 (the ramp to A, flipped by a tap) → the end screen after L6; L1 is the Band 1 config (one ↘ ramp to the wide socket S1). | 1 | e2e | @single-orientation | `getMysteryEggInfo`, `getSpokenLines`, `getActiveScenes` |
| AC-11 | Wrong placement and hints by real taps (entered through the hub with a seeded resume level): L2 ↙ in S1 → the run fails with the ball in the pot, the hint line `vo-he-ws-l02-hint` is spoken; a 2nd failure → S1 glows and the ghost shows; a tap on Bip speaks the hint; the markers are visible from the first frame; L4 plank on P2 → fail Band 1: the L4 P2 row is replaced by L6: the plank decoy dropped on A springs back, and Play with the empty board fails and speaks L6's hint. | 1 | e2e | @single-orientation | `getMysteryEggInfo`, `getSpokenLines`, `seedMysteryEggProgress` |
| AC-12 | Free drop by real taps (L2): a ramp released away from every slot stays where it was dropped (its Placement entry has that `at`); released within the magnet radius of S1 it snaps to S1 | 1 | e2e | @single-orientation | `getMysteryEggInfo`, `seedMysteryEggProgress` |
| AC-13 | Preview: `?level=2`, `?level=3`, `?level=4` open the matching scene and leave every stored resume level unchanged Band 1: `?level=2..6`. | 1 | e2e | @single-orientation | `getActiveScenes` |
| AC-14 | Both orientations: L2 loads and is playable (ramp to S1, Play, win) at 1280×800 and 800×1280 | 1 | e2e | both | `getMysteryEggInfo` |
| AC-15 | Device check (Maor, tablet, after merge): touch drag and the magnet, the flip tap, the plank on its spot, audible lines, art and layout in both orientations | 1 | device | both | |
| AC-16 | Band 1 L1 sim50 ("Premier essai", `docs/specs/workshop-levels/band-1.md`): the one ↘ ramp in S1 wins 50/50 within 1.5 s; the empty board 0/50 (`no-goal`, the only fail reason); sockets mode, S1 radius 150, no paint pot, one tray ramp, no decoy | 1 | unit | @single-orientation | |
| AC-17 | Band 1 L5 sim50 ("Le pont"): the plank laid flat (`plankAt` 0°, socket G `snapAngles: ['0']`) wins 50/50 within 7.0 s (`goal:basket`; the basket at the counter's right end, past the gap); the gap left empty 0/50 (`no-goal`) | 1 | unit | @single-orientation | |
| AC-18 | Band 1 L6 sim50 ("Le chapeau du boulanger", a single-ramp bakery path): the ramp flipped ↘ in A wins 50/50 within 1.5 s; ↙ in A 0/50 (every ball in the pot); empty 0/50; the plank decoy on A springs back (`wrong-part`); the reward is `prop-baker-hat` | 1 | unit | @single-orientation | |

### Deferred to PR-R (not criteria of this pack)

- Notes L4-AC2: P1 at 0-45° never wins. Notes L4-AC4: the handle cycles only L4's snap set (no 60°↗). The 75°↗ / 75°↖ solutions. See the open decision above.

## Art, animation, and audio

No new media; everything is already merged (VO through `cc03df5` incl. `cdd5fff`, art through `000a5d0`).

### Pass 1 — working game

- **Art (library ids, `src/content/workshopLibraryAssets.json`):** L2/L3 `bg-moustache-sky`, `bg-moustache-back`, `bg-moustache-mid`, `char-moustache-asleep|stir|awake`, `prop-paint-pot`; L3 also `prop-whisk`; L4 `bg-bruno-sky`, `bg-bruno-back`, `bg-bruno-mid`, `char-bruno-asleep|stir|awake`, `prop-basket`, `prop-plank`, `prop-parcel`. Reused: `part-ramp`, `part-ball`, `part-bell`, `robot`. Fixtures (bench, walls, chute, slide, lip, shelf, tower wall, ramp B) are code-drawn over the backgrounds.
- **Voice (registry keys → manifest ids):** `l2-hint` → `vo-he-ws-l02-hint`, `l3-hint` → `vo-he-ws-l03-hint`, `l4-hint` → `vo-he-ws-l04-hint` (Bip, he; the `en` slots stay `requested` like every registry line, although `vo-en-*` files exist: English is never played today); `l2-farine` → `vo-fr-ws-l02-farine` (Moustache), `l3-debout` → `vo-fr-ws-l03-debout` (Moustache), `l4-colis` → `vo-fr-ws-l04-colis` (Bruno); `hint-look-he` → `vo-he-hint-look`; `win-bravo-he` → `vo-he-win-bravo`. No intro line (none is recorded for L2-L4); the level starts silent.
- **Sound:** existing `sfx-pop`, `sfx-bell`, `sfx-success`, `sfx-robot-beep-1|2`, `sfx-ws-nope`.

### Pass 2 — polish

Fixture art for the benches, walls and slide; a recorded « plouf »; the reward saved to the robot.

## Out of scope

The plank angle and its handle (PR-R); saving the whisk reward; L5+; a sweep of free placement for L4 (the plank is socket-attached and the decoy ramp is socket-only here).

## Open decisions for the owner

- **Open decision for the owner:** the L4 plank-angle deferral to PR-R (see L4 above).
- **Open question for the owner (review finding):** a profile that won L1 on `82a71d4` has `workshopLevel: 20` saved; with L20 preview-only it resumes at L4 (the largest available level below 20) and skips L2 and L3. No save migration in this pack (brief); options in `docs/PENDING-DECISIONS.md`.
- **Open question for the owner (AC-09 finding):** in free placement the ↙ ramp can win when it is dropped 40-130 px left of the chute without snapping (L2: 14 of 397 legal cells, L3: 31 of 279, 5 jittered runs each): the ball lands on the short down-right lip at the top of the mirrored ramp art and rolls right. At the hint slot (magnet cells) ↙ never wins, and with the snap switch on most of those drops snap to S1 / A. Options: accept (a legal physics result, like L1's accepted fringe), add a keep-out band left of the chute, or reshape the ramp polygon's top (a physics change for every level).

## Changelog

- `2026-12-02` — created from the team lead's pack brief (Maor's GO 2026-11-30 for all Workshop levels in packs of 2-3) — substantive; Status is approved because the owner's GO covers it
- `2026-12-02` — lead request after QA's post-merge check of `82a71d4` (live L1 advanced to L20): the chain is L1 → L2 → L3 → L4 and L20 is preview-only; `home-workshop` Mechanic 8 / AC-13 / AC-15 and their changelog updated; AC-10 also checks the resume level after every win and after a reload; the progression e2e checks that `?level=20` leaves every resume point unchanged — decided by the lead, recorded without re-approval
- `2026-12-02` — read hook as built: `failedAttempts` dropped (the pack counts failed runs only), `parts[].angle` and `snapMagnet` added; rect key `part-<id>` added to `EggTarget` — minor, implementer's call
- `2026-12-02` — AC-09 reworded after the engine sweep: the wrong facing never wins at the hint slot (was: anywhere); off-slot ↙ wins on the ramp's top lip are bounded to the chute column and reported; open question added for the owner — minor (implementer's call, the product question is flagged in PR #136)
- `2026-12-02` — whole-branch review: endOnGoal now ends on a goal from any phase (mechanism, collision), static legality parses the factories' params, Bip's slide keeps the board pose, a free-mode keep-out under the home button, the foreground frame under placed parts, the read hook honours the parent marker switch; open question added (stored level 20 resumes at L4) — implementer's call, the product question is flagged in PR #136
- `2026-12-02` — tablet feedback (Maor; lead-approved): the fail no longer plays `sfx-ws-yawn` (heard as a horse neigh), here and on L20; no substitute until Maor picks one. The stir, the fall back asleep and Bip's lines stay.
- `2026-12-04` — data-driven Workshop levels (PR #161, the approved 30-level plan): L1-L4 are level configs (`src/content/workshop-levels/l01-l04.json`) played by one generic scene; the handmade L1 and the L20 preview level are deleted; a win of the last level opens the end screen (`WorkshopFinishedScene`) instead of replaying it. AC-10 updated (the L1 step and the end of the journey) — decided by the owner
- `2026-12-04` — Band 1 (Maor approved `docs/specs/workshop-levels/curve.md` rev2 and `band-1.md` 2026-12-04 14:17): L1 becomes the zero-choice ramp (sockets mode, no pot), L4 is split (P1 and the plank only), new L5 "Le pont" and L6 "Le chapeau du boulanger"; AC-03, AC-04, AC-07, AC-10, AC-11, AC-13 updated, AC-16..AC-18 added; the run table rows for L4 P2/P3/ramp are gone (see band-1.md Implementation notes for the L1/L5/L6 tables) — decided by the owner

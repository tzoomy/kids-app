# Math world — design proposal ("Sparkle Shop")

Status: **draft — pending owner approval**

Written 2026-12-04 (docs-only; no code, art or audio in this PR). Theme approved by Maor on 2026-12-03 20:43: a modern shop of squishies, candies, sweets, dolls and pretty things, pink/purple pastel, contemporary objects, with coins. Adaptive, no timer, no fail sound, no on-screen reading needed. Revised the same day to apply Gemini's review of PR #170 (comment 7412149947) and the team lead's summary of the four mechanic ideas.

Policy notes that apply to everything below:
- **No new automated tests for now** (Maor's standing rule). Level data is verified by adding rows to existing tables only; the plan below has no test lane. Once Maor approves this proposal, each game still gets its own `docs/specs/<game-id>.md` (copied from `docs/specs/TEMPLATE.md`, per `docs/PROCESS.md`) before code. Those per-game specs should state the 64 CSS px minimum tap target, leisure accrual (`earnsLeisure: true`; mistakes never reduce the balance), and, when they set `Pass in progress: 1`, they will still need `check:ac` coverage.
- **No paid APIs, accounts or spending.** Any paid TTS or image tool needs Maor's approval first. Free Gemini TTS (flash-tts, voice Leda) is already approved for voice lines.
- **Children are never named in the repo**: "the younger child (2.5)" and "the older child (5)". Track A = younger child, Track B = older child.
- All art is image-model generated (Gemini or Grok), never SVG or code-drawn. Code may only *arrange or tile* image-model sprites so that counts stay exact.

## 1. Summary

A new world, **Sparkle Shop**, holds four small math games. Each game is one station on the world's trail (like the Memory world) and one adaptive ladder. `number-buddies`, `feed-the-plush` and `number-train` have an age-2 track and an age-5 track; `coin-shop` is **Track B (the 5-year-old) only** and is hidden on the age-2 station trail and picker.

Every play session is a finite **3–5 minute** arc (untimed: there is still no clock on screen). It ends by awarding a **collectible reward** stored per profile (a Sparkle Shop sticker, charm or squishy in a collection tray; art reuses the shop-item set, see §7).

| Game id | Mechanic (Gemini's 2026-12-03 idea, re-skinned) | Teaches |
|---|---|---|
| `number-buddies` | Number buddies in the DragonBox Numbers style: each number 1–10 is a character visibly made of that many unit blocks. Drag two together to **snap** into their sum (3+2=5); **slice** one apart to subtract | quantity, composition, + / − to 20 by snap and slice |
| `feed-the-plush` | Feed the monster, now a hungry pastel plush at the counter: drag sweets in one by one, each counted aloud in French; no regrouping | counting to 10, spoken simple + / − within 10–20, building tens-and-ones numbers up to 100 |
| `number-train` | A pastel tram or hopping character on a scrolling 1–100 path | Track A: digit recognition 1–10; Track B: missing numbers along the path, then skip-counting by 10s, 5s and 2s |
| `coin-shop` | Coin shop, **older child only**: buy **2 items** with coins using simple + / − | coin values, paying exactly, two-item sums, simple change or a small discount within 20 |

A friendly **shopkeeper** (new original character, no name yet) gives the Hebrew help; tapping her repeats the request (the "tap the helper for help" rule, `src/content/gameHints.ts`).

**World name proposals** (Hebrew navigation shell, so the Hebrew name is what the child sees):
1. **חנות הנצנצים** (Sparkle Shop) — recommended; short, pretty, no number word in it.
2. **חנות הפינוקים** (Treats Shop).

**Open decision for the owner:** pick the name (or give another).

Relation to the existing Number Garden (Sorting Beds, Balloon Pop, Picnic Train, Number Bridge): those games stay as they are. Number Bridge already goes to equations within 20 with English/French clips; Sparkle Shop does not edit it. **Open decision for the owner:** later, keep both worlds, or move Balloon Pop / Picnic Train / Number Bridge stations into Sparkle Shop.

## 2. Who plays and what they know

| | Track A: younger child (2.5) | Track B: older child (5) |
|---|---|---|
| Knows | starts to know some digits, counts to 10, understands French well | counts to 100+, reads numbers, does simple + / − |
| Starts at | tap and count blocks 1–10; drag sweets in one by one; find a spoken digit 1–10 (`Touche le cinq!`) | **snap and slice + / − up to 20 with pictures**; spoken + / − within 10–20; the 1–100 path; the coin shop |
| Reaches | counting blocks and sweets to 10, digit recognition 1–10, more/less by length | + / − to 20 by snap/slice and by spoken request, tens and ones up to 100 (no regrouping), skip-counting, paying for 2 items |
| Never | reading, a clock, a score on screen, the coin shop | a timer, a fail sound, two-digit regrouping, 3-item baskets or 20/50-coin complexity |

Age is the default track, as everywhere in the app; ability is tracked per game (the adaptive engine stores a level per game, per profile, per language).

## 3. How it fits the engine (what is reused, what is new)

Today every game is a Phaser scene plus a pure state machine plus a content JSON with an `adaptive` block (`docs/adaptive-engine.md`). The Workshop's data-driven scene (`docs/specs/workshop-levels/`) is physics-specific and is **not** reused. Reuse:

| Reused as is | Where |
|---|---|
| Adaptive engine: levels, up/down rules, Leitner item scheduler, per-profile persistence | `src/core/adaptive/`, `adaptive` block, `docs/adaptive-engine.md` |
| World + game registry, station trail with stars, picker cards | `src/content/worlds.json`, `WORLD_GAMES` in `src/ui/picker/pickerModel.ts` |
| WebP slot registry pattern (a `delivered` list, placeholder when missing) | `src/content/memoryAssets.json` and the Memory loader |
| Buttons, late art swap, `ui-*` faces and glyph fallbacks | `makeButton`, `public/art/ui/ui-*.webp` |
| Voice: manifest, text hashes, Hebrew guidance lines, one-clip-at-a-time sequencer, speaker bob while a line plays | `scripts/tts/generate_voice.py`, `audio-manifest.json`, `voice-lines-he.json`, `introVoice.ts` |
| Helper tap = hint, replay button, chrome kit | `gameHints.ts`, `gameReplayButton.ts`, `chromeKit.ts` |
| Number words he/en/fr **1–20** (there is no `0` in that file) | `numbers` block of `number-bridge.json` (copy into a shared data file) |
| Digit *glyphs* as font text overlaid on image-model art (isolated LTR glyphs, no BiDi problem) | Noto Sans, as in `picnicArt.ts` — typography only, see the open question below |

New engine work (one "round kit", built once, used by all four games and later by the Letters world, see `docs/specs/letters/design.md`):

| New piece | What it is |
|---|---|
| **Round plugin host** | A generic scene reads `adaptive.levels[i].extra.kind` and loads a plugin: pure `buildRound(level, item, rng)` and `judge(input)` (unit-testable like `monsterMachine.ts`) plus a thin Phaser view. A level is data; a new level type is a plugin, not a new scene. |
| **Drag-in one-by-one** | Track A *drags* items from a shelf into a basket, plush mouth or wallet, one at a time, with a generous snap radius. Tap-to-send is only a fallback. **This is an explicit exception** to `src/core/adaptive/policy.ts`, which currently forces `interaction: 'tap'` on `age2`. |
| **Snap and slice** | `snap`: drag two number-buddy characters together and they merge into their sum (3+2 becomes the 5-buddy). `slice`: pull a buddy apart into two smaller ones to subtract. Both count the blocks aloud in French as they move. |
| **Number-clip sequencer** | Plays French numbers from clips (or device TTS in Pass 1, see §6) and sequences a carrier + number (`Touche le` + `cinq`). **Every** object, block, carriage, hop or coin is counted aloud in French when it is tapped, dragged, snapped, sliced, hopped or paid. |
| **Quantity sprites** | Image-model WebP sprites that code only arranges or tiles, so counts stay exact: `unit-block`, `count-token`, `ten-frame-tray`, `tens-bar`, `ones-sweet`, `cloth`, `track-segment`. Nothing in this list is drawn by code. |
| **Item kinds (plugins)** | `count-blocks`, `compare-length`, `snap`, `slice`, `give`, `equation`, `place-value-build`, `find-digit`, `path-missing`, `path-skip`, `pay`, `total`, `change`. |

**Open decision for the owner:** the only code-drawn marks are **font typography** — digit glyphs overlaid on image-model buddies, coins, price tags and carriages (image models misdraw digits). Every visual quantity piece is an image-model sprite. Is that typography exception OK?

Layout notes: the UI is RTL but **digits and the number path run left to right** (numbers are LTR in Hebrew too). Hebrew sentences never render on the canvas (`docs/ARCHITECTURE.md` rule): all help is spoken, no on-screen reading. Every tappable tile on the 1–100 path is at least 64 CSS px in both orientations (the path scrolls or windows; it is not a static 10×10 grid).

## 4. Games and levels

Each table is the `adaptive.levels[]` list of that game. "Knob" = what changes from the level before (one per level). Adaptive engine defaults apply (`upCleanStreak` 3, `downMisses` 2 in 3, 3 trials per round, at most one level change per round). Age 2: level changes only between rounds, no speed scoring.

**Session loop (all four games):** a visit is a finite 3–5 minute arc with no clock on screen. When the arc ends, the child is awarded a collectible reward (a shop item) into her collection tray, stored per profile. Leisure accrual is stated in the later per-game specs (`earnsLeisure: true`; mistakes never reduce the balance).

**Count-aloud (all four games):** every object, block, carriage, hop or coin is counted aloud in French when it is tapped, dragged, snapped, sliced, hopped or paid.

**Retry (all four games):** a wrong answer is a gentle wobble, a reused Hebrew retry line (`he.retry.*`), and the same request again. It is never a harsh error SFX or a lost star. The French `"essaie encore"` pack is not used (the Hebrew lines are already recorded). Hint ladder (existing `hintMode`): younger child "demonstrate after 6 s", older child "repeat, then demonstrate after 8 s"; the shopkeeper glows the right item last.

Track columns: **A** = younger child (2.5) level range, **B** = older child (5). Age-2 `start/min/max` and age-5 `start/min/max` are the engine track values.

### 4.1 `number-buddies` — age 2: start 1, min 1, max 4; age 5: start 5, min 4, max 10

Each number 1–10 is an image-model character visibly made of that many unit blocks (proportional length and block count, not a single blob with dots or a painted digit). A font digit may be overlaid later (§3 typography question) but the quantity is the blocks. Spoken digit recognition lives in `number-train`, not here.

| L | Level (what the child does) | Knob | Track |
|---|---|---|---|
| 1 | Meet a 1–3 buddy: tap each unit block; each is counted aloud in French | baseline | A |
| 2 | Tap-count the blocks of a 1–5 buddy | range | A |
| 3 | Tap-count the blocks of a 1–10 buddy | range | A |
| 4 | Compare two buddies by length (which has more); count both aloud | new task | A |
| 5 | **Snap:** drag two buddies together to make a sum ≤10 (e.g. 3+2=5); blocks counted as they merge | new task | B start |
| 6 | Snap to a target sum ≤10 ("make 8") | target | B |
| 7 | **Slice:** pull a buddy ≤10 apart into two smaller ones (subtract) | new task | B |
| 8 | Snap and slice mixed, sums and differences ≤10 | mix | B |
| 9 | Snap and slice within 20 (e.g. 8+7, or slice 15 into 8+7) | range | B |
| 10 | Mixed + / − to 20 by snap and slice, from a spoken request | support | B |

### 4.2 `feed-the-plush` — age 2: start 1, min 1, max 4; age 5: start 5, min 4, max 10

The plush asks in French. Track A **drags** sweets in one by one (generous snap radius; tap-to-send only as a fallback; the age-2 drag exception in §3). Every sweet is counted aloud in French as it lands. Track B is centred on spoken simple + / − (`'sept moins trois'` / `'7 moins 3'`) within 10–20, and on building two-digit numbers like `'trente-deux'` from `tens-bar` and `ones-sweet`. There is **no regrouping**. Place-value building goes up to 100; two-digit written + / − with carry/borrow (e.g. 38+27, 52−18) is out of scope (a later stretch, not this proposal).

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | Drag in N ≤3 sweets one by one; each counted aloud in French | baseline | A |
| 2 | Drag in N ≤5 | range | A |
| 3 | Drag in N ≤10 | range | A |
| 4 | Give N ≤10 from a French noun request (`Donne-moi quatre bonbons`) | carrier | A |
| 5 | Add within 10: the plush already has *a*, drag in *b* more; spoken `'trois plus deux'` | new task | B start |
| 6 | Spoken + / − within 10 (`'sept moins trois'`, `'7 moins 3'`) | new task | B |
| 7 | Spoken + / − within 20, groups visible | range | B |
| 8 | Spoken + / − within 20, groups covered by a cloth after the question (tap to peek once, no timer) | support | B |
| 9 | **Place-value build:** `'trente-deux'` from tens-bars and ones-sweets (no regrouping) | new task | B |
| 10 | Place-value build to 100 (tens and ones, no regrouping) | range | B |

### 4.3 `number-train` — age 2: start 1, min 1, max 3; age 5: start 4, min 3, max 10

Track A is digit recognition 1–10 (`Touche le cinq!`). Track B is a train or hopping character that **visibly moves** along a scrolling or windowed 1–100 path. Every tile is at least 64 CSS px in both orientations (no static 10×10 grid). Missing numbers are filled along 1–20 → 1–50 → 1–100, then **separate** levels for skip-counting by 10s, 5s and 2s. Each hop or carriage is counted aloud in French.

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | Find digit 1–5 among 2 carriages: `'Touche le cinq!'` | baseline | A |
| 2 | Find digit 1–5 among 3 | choices | A |
| 3 | Find digit 1–10 among 4 | range | A |
| 4 | Missing number on the path 1–20; the engine or hopper moves along the track | new task | B start |
| 5 | Fill missing numbers 1–20, windowed path, tiles ≥ 64 CSS px | layout | B |
| 6 | Missing numbers 1–50, scrolling or windowed path | range | B |
| 7 | Missing numbers 1–100, scrolling or windowed path | range | B |
| 8 | Skip-counting by **10s** on the path (the hopper jumps; each landing counted) | new task | B |
| 9 | Skip-counting by **5s** | new task | B |
| 10 | Skip-counting by **2s** | new task | B |

### 4.4 `coin-shop` — Track B only; age 5: start 1, min 1, max 7

No age-2 track. The station and picker card are hidden for an age-2 profile. Coins: 1, 2, 5, 10 (no 20 or 50 in this proposal). Coin art shows its number big (font typography over image-model art); no real currency imagery. Every coin is counted aloud in French when it is paid. 3-item baskets and 50-coin complexity are out of scope.

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | Coin-value warm-up: which coin is worth more (size and digit); match a coin to its value | baseline | B |
| 2 | Pay exactly 1 item, price ≤10, any coins from the wallet | new task | B |
| 3 | Pay exactly 1 item, price ≤20 | range | B |
| 4 | Buy **2 items**, sum ≤10, pay exactly | new task | B |
| 5 | Buy **2 items**, sum ≤20, pay exactly | range | B |
| 6 | Simple change within 20 (price 7, pay 10, take the change) | new task | B |
| 7 | Small discount within 20 (was 12, now 2 less) or change after a two-item sum ≤20 | combine | B |

**Out of scope for this proposal:** two-digit regrouping in `feed-the-plush`; 3-item baskets and 20/50 coins in `coin-shop`; a static 10×10 hundred board in `number-train`.

Totals: **37 levels** across 4 games (younger child reaches 11 of them: 4 + 4 + 3; older child reaches all 37). `coin-shop` is 7 levels, Track B only. **Open decision for the owner:** one quick sketch per *screen layout* (about 12: count-blocks, compare, snap, slice, drag-in give, spoken +/−, place-value build, find-digit, windowed path, skip hops, pay 1 item, two-item / change) instead of per level (37)? Levels on the same layout differ only by numbers. Recommended: per layout; Maor's gate before a game's config merges.

## 5. Item pools and adaptivity

- **Items** are numbers (find/path) or quantities, tracked as `math.<kind>.<n>` so the Leitner scheduler retries a missed number in the same session and reviews it next day. A level drop serves a known item first.
- Up/down per the engine defaults. Mixed review: one trial of a round per game may come from the previous level.
- No parent setup needed; the parent's difficulty preference (`startingLevel`) and the French boost already lift started games (`liftStartedSkills`: raise only). `coin-shop` is never started on an age-2 profile.

## 6. Voice (primary: French numbers)

Pipeline = the existing `generate_voice.py` (Gemini flash-tts, Leda, free tier; the script defaults `--max-requests 8` under the ~10 requests/day free-tier cap) feeding `audio-manifest.json`; new lines would go into `scripts/tts/game-lines.json`. That file already lists 2,294 lines, and `src/content/audio-manifest.json` has 299 recorded clips. A full math launch of ~174 new clips plus a full letters launch of ~167 would be about 341 new clips on top of that queue — more than 2–3 free-tier days.

**Open decision for the owner (pending Maor's decision; he has not chosen device TTS):** the following **Pass 1 / Pass 2** plan is a **proposal** only. It is not decided.

- **Pass 1 (proposal):** games ship with **device TTS** plus any already-recorded clips (`he.praise.*`, `he.retry.*`, and any reusable number words). A game's config may merge without new clips (missing lines fall back to device TTS, as `docs/PROCESS.md` §3 already allows for Pass 1).
- **Pass 2, wave 1 (proposal):** French numbers **1–20** and the tens (30, 40, … 100), plus a minimal carrier pack (`Touche le`, `Donne-moi`, `plus`, `moins`, `égale`, and the countable nouns `bonbons`, `pommes`, and two other shop nouns).
- **Pass 2, wave 2 (proposal):** French 21–99 and the Hebrew helper lines (and the Hebrew number echo, if Maor still wants it).

The full wish list, for when recorded clips are approved, is:

| Pack | Content | Clips |
|---|---|---|
| French numbers | 1–100, one clip each (1–20 and the tens first, then 21–99) | 100 |
| French carriers | `Touche le`, `Trouve le`, `Combien ?`, `Donne-moi`, `plus`, `moins`, `égale`, `ça coûte`, `rends la monnaie`, `il en manque`, `bravo` ×3, and countable nouns (`bonbons`, `pommes`, plus two shop nouns) | ~18 |
| Hebrew echo (first exposure of each stage) | number words 1–20 (counting form, as in `number-bridge.json`) and tens 30–100 | 28 |
| Hebrew helper lines | one intro per game level kind, the five-rung hint ladder, shop story lines | ~28 |
| English | not at launch | 0 |
| **Wish-list total** | existing `he.praise.*` / `he.retry.*` are reused; no `"essaie encore"` pack | **~174 new clips** |

An English pack can be added later with no engine change. **Open decision for the owner:** French-only numbers with a Hebrew echo, as in the wish list, or Hebrew numbers first for the older child?

## 7. Art (image model only)

All slots are WebP, about 512 px on the long side, at most 60 KB, with transparent backgrounds except backgrounds and cards (existing backgrounds are 20-30 KB). Files live in `public/art/math/<id>.webp`, are precached, and are switched on through `src/content/mathAssets.json` (`delivered`), exactly as the Memory world does; an undelivered slot draws a plain placeholder. Style: soft pastel pink/purple, contemporary, flat shading, consistent with the existing game art (an earlier look-and-feel sample board was code-drawn SVG; it is a mood reference only and none of it ships).

Every visual quantity piece is an image-model sprite. Code only arranges or tiles those sprites (so a 7 is seven `unit-block`s, or the `buddy-7` character, never a code-drawn rectangle or dot). Digit glyphs may be font typography overlaid on buddies, coins, price tags and carriages (§3).

Collectible rewards reuse the 12 shop-item sprites; the only extra reward slot is the `collection-tray`.

| Group | Slot ids | Count |
|---|---|---|
| Backgrounds | `shop-bg`, `shop-counter-fg`, `train-station-bg` | 3 |
| Characters | `shopkeeper-idle`, `shopkeeper-happy`, `shopkeeper-think`, `plush-closed`, `plush-open` | 5 |
| Shop items (counted objects and collectible rewards) | `squishy-pink`, `squishy-lilac`, `lollipop`, `macaron`, `cupcake`, `jelly-bear`, `fashion-doll`, `plush-bunny`, `hair-clip`, `bow`, `sticker-star`, `bracelet` | 12 |
| Coins and props | `coin-1`, `coin-2`, `coin-5`, `coin-10`, `wallet`, `cash-register`, `price-tag`, `basket` | 8 |
| Number buddies (characters of 1–10 unit blocks, proportional length) | `buddy-1` … `buddy-10` | 10 |
| Quantity sprites (image-model; code only tiles or arranges them) | `unit-block`, `count-token`, `ten-frame-tray`, `tens-bar`, `ones-sweet`, `cloth` | 6 |
| Train and path | `train-engine`, `carriage-pink`, `carriage-lilac`, `carriage-mint`, `track-segment` | 5 |
| Shelf and collection | `shelf`, `collection-tray` | 2 |
| Picker cards and map | `card-number-buddies`, `card-feed-the-plush`, `card-number-train`, `card-coin-shop`, `world-building-math` | 5 |
| **Total** | | **56** |

Buttons reuse the existing `ui-*` faces; no new button art. There are no `coin-20` or `coin-50` slots in this proposal (out of scope, §4.4). The image-model quota is the bottleneck (the Memory art arrived over several quota windows), so the order is: buddy characters and `unit-block`, shop items, coins, quantity sprites, train and path, backgrounds, cards, tray.

## 8. Execution plan

| Lane | Work | Model / effort | Parallel with |
|---|---|---|---|
| **M-E1 engine kit** | Round plugin host, drag-in one-by-one (age-2 exception), snap/slice, number-clip sequencer, quantity-sprite layout (no content) | Claude Code Opus, high | art, VO, sketches |
| **M-E2 plugins** | `count-blocks`, `compare-length`, `snap`, `slice`, `give`, `find-digit` (buddies + plush L1–L4 + train Track A) | Claude Code Opus, high; after E1 merges | art, VO |
| **M-E3 plugins** | `equation`, `place-value-build`, `path-missing`, `path-skip`, `pay`, `total`, `change` | Claude Code Opus, high; after E1 | E2 |
| **M-C configs** | One PR per game: ladder JSON, `worlds.json`, `WORLD_GAMES` entry, Hebrew label, picker card (hidden on age 2 for `coin-shop`), `mathAssets.json`; extra rows in the existing sim tables only | Claude Code Sonnet, medium | next game's engine work |
| **M-A art** | The 56 slots, then `delivered` updates | Gemini or Grok image model | everything |
| **M-V voice** | Per the Pass 1 / Pass 2 **proposal** in §6, if Maor approves it | Gemini flash-tts (free tier) + Gemini listening review | everything |
| **M-R review** | Screenshots at 1280×800 and 800×1280, cross-review per PR | Gemini | after each PR |

Order and gates:
1. Maor approves this proposal and the world name, and decides the VO Pass 1 / Pass 2 question in §6.
2. Gemini makes one quick sketch per layout (§4); **Maor approves each sketch before that layout's config merges.**
3. E1 starts at once (no art needed). Pilot game: `number-buddies` (covers the younger child's counting and the older child's snap/slice); then `feed-the-plush`, `number-train`, `coin-shop`.
4. Art runs from day one. A game's config may merge when its art slots and its sketch approval are in (missing art degrades to placeholders). **New clips are not a merge gate**; missing lines use whatever Pass 1 fallback Maor has approved.
5. Per PR: CI selects the world's e2e only (docs-only PRs select none); Gemini reviews; the team lead merges.

Rough size: E1 L, E2 M, E3 M-L, each config PR S-M, art 56 slots over several quota windows, voice according to the approved pass plan.

## 9. Open questions for Maor

1. World name: חנות הנצנצים (recommended) or חנות הפינוקים?
2. Digit glyphs as font typography overlaid on image-model buddies, coins, price tags and carriages — and no code-drawn quantity art — OK (§3)?
3. One sketch per layout (about 12) or per level (37)?
4. French-only numbers with a Hebrew echo (wish list), or Hebrew numbers first?
5. Keep Number Garden as is, or move its math games into Sparkle Shop later?
6. Coins: values 1/2/5/10 only, with neutral coin art, OK? (20 and 50 are out of scope here.)
7. The shopkeeper: a new original character; should she look like a girl, an animal, or a robot like Bip?
8. **VO Pass 1 / Pass 2 (§6) is a proposal only, pending Maor's decision.** He has not chosen device TTS. Ship Pass 1 on device TTS plus reused clips, then record Wave 1 (French 1–20 + tens + minimal carriers) and Wave 2 (21–99 and Hebrew helper lines)? Or record a different first wave?
9. Collectible rewards: reuse the 12 shop items in a collection tray (proposed), or a separate sticker/charm set?

## Changelog

- 2026-12-04 — first draft (docs-only).
- 2026-12-04 — apply Gemini's PR #170 re-review (comment 7412556279): align the combined VO total with the letters wish list (~174 + ~167 = ~341).
- 2026-12-04 — apply Gemini's PR #170 review (comment 7412149947): snap/slice block buddies; feed-the-plush drag-in, spoken +/− and place-value build with no regrouping; number-train digit recognition + windowed 1–100 path and separate skip-count levels; coin-shop Track B only, two items; 3–5 minute session and collectible reward; count-aloud in every game; retry is `he.retry.*` and never a harsh SFX; quantity pieces are image-model sprites (56 slots); VO Pass 1 / Pass 2 marked as a proposal pending Maor's decision; `number-bridge` numbers are 1–20.

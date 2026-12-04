# Math world — design proposal ("Sparkle Shop")

Status: **draft — pending owner approval**

Written 2026-12-04 (docs-only; no code, art or audio in this PR). Theme approved by Maor on 2026-12-03 20:43: a modern shop of squishies, candies, sweets, dolls and pretty things, pink/purple pastel, contemporary objects, with coins. Adaptive, no timer, no fail sound, no on-screen reading needed.

Policy notes that apply to everything below:
- **No new automated tests for now** (Maor's standing rule). Level data is verified by adding rows to existing tables only; the plan below has no test lane. Once Maor approves this proposal, each game still gets its own `docs/specs/<game-id>.md` (docs/PROCESS.md) before code.
- **No paid APIs, accounts or spending.** Any paid TTS or image tool needs Maor's approval first. Free Gemini TTS (flash-tts, voice Leda) is already approved for voice lines.
- **Children are never named in the repo**: "the younger child (2.5)" and "the older child (5)". Track A = younger child, Track B = older child.
- All art is image-model generated (Gemini or Grok), never SVG or code-drawn.

## 1. Summary

A new world, **Sparkle Shop**, holds four small math games. Each game is one station on the world's trail (like the Memory world) and one adaptive ladder, with an age-2 track and an age-5 track:

| Game id | Mechanic (Gemini's idea, re-skinned) | Teaches |
|---|---|---|
| `number-buddies` | Number buddies: each digit is a squishy buddy with a face | digits, digit ↔ quantity, order, bonds to 10/20 |
| `feed-the-plush` | Feed the monster, now a hungry pastel plush at the counter | counting out, then + / − to 20, 50, 100 |
| `number-train` | 1-100 number train: a pastel tram with numbered carriages | order, missing number, skip counting, 1-100 |
| `coin-shop` | Coin shop: price tags, a wallet and coins | coin values, paying exactly, totals, change |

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
| Starts at | find a digit among 2-3, count objects to 3-5 | **+ / − up to 20 with pictures**, not count-to-20 drills |
| Reaches | digits 1-10, count/give up to 10, more/less, order 1-5 | + / − to 100, tens and ones, missing number, coins, change |
| Never | reading, a clock, a score on screen | a timer, a fail sound |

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
| Number words he/en/fr 0-20 | `numbers` block of `number-bridge.json` (copy into a shared data file) |
| Digits drawn as font text on the canvas (isolated LTR glyphs, no BiDi problem) | `picnicArt.ts` (Noto Sans) |

New engine work (one "round kit", built once, used by all four games and later by the Letters world, see `docs/specs/letters/design.md`):

| New piece | What it is |
|---|---|
| **Round plugin host** | A generic scene reads `adaptive.levels[i].extra.kind` and loads a plugin: pure `buildRound(level, item, rng)` and `judge(input)` (unit-testable like `monsterMachine.ts`) plus a thin Phaser view. A level is data; a new level type is a plugin, not a new scene. |
| **Tap/drag-to-container** | Items go from a shelf into a basket, plush mouth or wallet with a snap radius, a count-out-loud on every drop, and tap-to-add for the younger child (no precise drag needed). |
| **Number-clip sequencer** | Plays French numbers 0-100 from clips ("soixante-dix-sept") and sequences carrier + number ("Trouve le" + "sept"). |
| **Quantity renderers** | Counting dots, ten-frame, tens bars + ones sweets, number line ticks, covered group ("peek" cloth). These are layout primitives. |
| **Item kinds (plugins)** | `find`, `give`, `match-qty`, `compare`, `order`, `bond`, `equation`, `missing`, `train-missing`, `train-skip`, `grid-find`, `pay`, `total`, `change`. |

**Open decision for the owner:** digits, counting dots, ten-frames and number-line ticks are drawn by code, as Number Bridge and Picnic Train already do, because an image model cannot draw a correct digit or an exact count. Everything with a picture on it (items, buddies, coins, characters, backgrounds) is image-model art. OK to treat digit glyphs and counting primitives as typography/UI, not art?

Layout notes: the UI is RTL but **digits and the number train run left to right** (numbers are LTR in Hebrew too). Hebrew sentences never render on the canvas (`docs/ARCHITECTURE.md` rule): all help is spoken, no on-screen reading.

## 4. Games and levels

Each table is the `adaptive.levels[]` list of that game. "Knob" = what changes from the level before (one per level). Adaptive engine defaults apply (`upCleanStreak` 3, `downMisses` 2 in 3, 3 trials per round, at most one level change per round). Age 2: level changes only between rounds, no speed scoring. A wrong answer is a gentle wobble, a reused Hebrew retry line (`he.retry.*`), and the same request again; it is never a sound or a lost star. Hint ladder (existing `hintMode`): younger child "demonstrate after 6 s", older child "repeat, then demonstrate after 8 s"; the shopkeeper glows the right item last.

Track columns: **A** = younger child (2.5) level range, **B** = older child (5). Age-2 `start/min/max` and age-5 `start/min/max` are the engine track values.

### 4.1 `number-buddies` — age 2: start 2, min 1, max 6; age 5: start 7, min 6, max 10

| L | Level (what the child does) | Knob | Track |
|---|---|---|---|
| 1 | Find digit 1-3 among 2 buddies (French number spoken, buddy has matching dots) | baseline | A |
| 2 | Find digit 1-5 among 3 | range, choices | A |
| 3 | Digit → quantity ≤5: a buddy shows a digit, tap the shelf group with that many (2 groups, far apart) | new task | A |
| 4 | Same, 3 groups, near counts (differ by 1) | distractors | A |
| 5 | Order 1-3: buddies in a mixed row, tap/drag to slots with ghost digits | new task | A |
| 6 | Order 1-5, ghost slots | range | A |
| 7 | Find digit 1-10 among 4, audio-only (no dots; French number only) | support | B warm-up |
| 8 | Digit → quantity ≤10, groups scattered, near counts | range, layout | B |
| 9 | Bonds to 10: two buddies hug to make 10; one is shown, pick the partner (dots visible) | new task | B |
| 10 | Bonds to 10 audio-only, then to 20 (10 + ? and 20 − ?) | support, range | B |

The more/less task (which shelf has more) is `compare`, folded into L4 and L8 as a second trial kind.

### 4.2 `feed-the-plush` — age 2: start 1, min 1, max 4; age 5: start 6, min 5, max 12

The plush asks in French ("Donne-moi sept bonbons !"); the child puts candies in its mouth, the count is said out loud on every drop.

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | Give N ≤3 (tap a candy to send it; plush says each number) | baseline | A |
| 2 | Give N ≤5 | range | A |
| 3 | Give N ≤10, counted out loud | range | A |
| 4 | Digit request: the speech bubble shows the digit only plus the French number | support | A |
| 5 | Add within 10: the plush has a, give b more; both groups visible | new task | B warm-up |
| 6 | **Add within 20**, groups visible (e.g. 9 + 6) | range | B start |
| 7 | Subtract within 20: the plush eats b of a (take away) | new task | B |
| 8 | Add / subtract within 20, groups covered by a cloth after the question (tap to peek once, no timer) | support | B |
| 9 | Missing addend within 20: a + ? = n | new task | B |
| 10 | Crossing ten with a ten-frame ghost (8 + 5, 14 − 6) | strategy | B |
| 11 | Add / subtract to 50 with tens bars and ones (23 + 14, no carry) | range | B |
| 12 | Add / subtract to 100 with regrouping (38 + 27, 52 − 18): ten ones snap into a bar | carry | B |

### 4.3 `number-train` — age 2: start 1, min 1, max 3; age 5: start 5, min 4, max 10

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | Order 1-3: drag/tap carriages onto the track in order | baseline | A |
| 2 | Order 1-5 | range | A |
| 3 | Which carriage is missing (1-5), 3 choices | new task | A |
| 4 | Missing number 1-10 | range | B warm-up |
| 5 | Missing number 1-20, 4 choices | range | B |
| 6 | What comes after / before ≤20 (the train waits at n) | new task | B |
| 7 | Skip counting: missing number in 2s, 5s, 10s (to 100) | new task | B |
| 8 | 1-100 board: find 47 by tens and ones (rows of 10 carriages) | new layout | B |
| 9 | Missing number to 100, audio-only, random positions | support | B |
| 10 | 10 more / 10 less on the board, then neighbours | new task | B |

### 4.4 `coin-shop` — age 2: start 1, min 1, max 2; age 5: start 3, min 2, max 10

Coins: 1, 2, 5, 10 (then 20 and 50). Coin art shows its number big; no real currency imagery.

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | Match a coin to its twin (2-3 coins, different sizes) | baseline | A |
| 2 | Pay: the item costs N ≤3, give N 1-coins | new task | A |
| 3 | Which coin is worth more (size and digit), then pay with one coin | value | B start |
| 4 | Pay exactly ≤10 with any coins from the wallet | new task | B |
| 5 | Pay exactly ≤20 with 1/2/5/10 | range | B |
| 6 | Total of two items ≤20, then pay | new task | B |
| 7 | Enough money? Wallet vs price, more/less | new task | B |
| 8 | Change: price 7, pay 10, take the change | new task | B |
| 9 | Pay and change to 50 with the 20-coin | range | B |
| 10 | Basket of 3 items to 50, pay, take change | combine | B |

Totals: 42 levels across 4 games (younger child reaches ~15 of them, older child ~29, with warm-ups below her start). **Open decision for the owner:** one quick sketch per *screen layout* (about 14: find, qty groups, order, give, add, subtract with cloth, tens/ones, train order, train missing, board, pay, total, change, bonds) instead of per level? Levels on the same layout differ only by numbers. Recommended: per layout; Maor's gate before a game's config merges.

## 5. Item pools and adaptivity

- **Items** are numbers (find/train) or quantities, tracked as `math.<kind>.<n>` so the Leitner scheduler retries a missed number in the same session and reviews it next day. A level drop serves a known item first.
- Up/down per the engine defaults. Mixed review: one trial of a round per game may come from the previous level.
- No parent setup needed; the parent's difficulty preference (`startingLevel`) and the French boost already lift started games (`liftStartedSkills`, raise only).

## 6. Voice (primary: French numbers)

Pipeline = the existing `generate_voice.py` (Gemini flash-tts, Leda, free tier; roughly 10 requests a day, so a batch of about 10 clips per request) feeding `audio-manifest.json`; new lines go into `scripts/tts/game-lines.json`. Missing clips fall back to device TTS. Every new clip is listened to (Gemini review lane) before it ships.

| Pack | Content | Clips |
|---|---|---|
| French numbers | 0-100, one clip each (1-20 first, then 30/40/…, then the rest) | 101 |
| French carriers | "Trouve le", "Combien ?", "Donne-moi", "plus", "moins", "égale", "ça coûte", "rends la monnaie", "il en manque", "bravo" ×3, "essaie encore" ×2 | ~16 |
| Hebrew echo (first exposure of each stage) | number words 0-20 (counting form, as in `number-bridge.json`) and tens 30-100 | 29 |
| Hebrew helper lines | one intro per game level kind, the five-rung hint ladder, shop story lines | ~28 |
| English | not at launch | 0 |
| **Launch total** | | **~174 new clips** (existing `he.praise.*` / `he.retry.*` are reused) |

That is about 17 requests, roughly 2-3 free-tier days. An English pack (~117 clips) can be added later with no engine change. **Open decision for the owner:** French-only numbers with a Hebrew echo, as proposed, or Hebrew numbers first for the older child?

## 7. Art (image model only)

All slots are WebP, about 512 px on the long side, at most 60 KB, with transparent backgrounds except backgrounds and cards (existing backgrounds are 20-30 KB). Files live in `public/art/math/<id>.webp`, are precached, and are switched on through `src/content/mathAssets.json` (`delivered`), exactly as the Memory world does; an undelivered slot draws a plain placeholder. Style: soft pastel pink/purple, contemporary, flat shading, consistent with the existing game art (an earlier look-and-feel sample board was code-drawn SVG; it is a mood reference only and none of it ships).

| Group | Slot ids | Count |
|---|---|---|
| Backgrounds | `shop-bg`, `shop-counter-fg`, `train-station-bg` | 3 |
| Characters | `shopkeeper-idle`, `shopkeeper-happy`, `shopkeeper-think`, `plush-closed`, `plush-open` | 5 |
| Shop items (the things we count) | `squishy-pink`, `squishy-lilac`, `lollipop`, `macaron`, `cupcake`, `jelly-bear`, `fashion-doll`, `plush-bunny`, `hair-clip`, `bow`, `sticker-star`, `bracelet` | 12 |
| Coins and props | `coin-1`, `coin-2`, `coin-5`, `coin-10`, `coin-20`, `coin-50`, `wallet`, `cash-register`, `price-tag`, `basket`, `gift-bag` | 11 |
| Number buddies (faces; the digit is font text on top) | `buddy-1` … `buddy-10` | 10 |
| Place value | `tens-bar`, `ones-sweet` | 2 |
| Train | `train-engine`, `carriage-pink`, `carriage-lilac`, `carriage-mint`, `track-strip` | 5 |
| Shelf | `shelf`, `cloth` | 2 |
| Picker cards and map | `card-number-buddies`, `card-feed-the-plush`, `card-number-train`, `card-coin-shop`, `world-building-math` | 5 |
| **Total** | | **55** |

Buttons reuse the existing `ui-*` faces; no new button art. The image-model quota is the bottleneck (the Memory art arrived over several quota windows), so the order is: characters and buddies, items, coins, train, backgrounds, cards.

## 8. Execution plan

| Lane | Work | Model / effort | Parallel with |
|---|---|---|---|
| **M-E1 engine kit** | Round plugin host, drag/tap-to-container, number-clip sequencer, quantity renderers; no content | Claude Code Opus, high | art, VO, sketches |
| **M-E2 plugins** | `find`, `give`, `match-qty`, `compare`, `order`, `bond` (buddies + plush L1-L4) | Claude Code Opus, high; after E1 merges | art, VO |
| **M-E3 plugins** | `equation`, `missing`, train and board kinds, `pay`, `total`, `change` | Claude Code Opus, high; after E1 | E2 |
| **M-C configs** | One PR per game: ladder JSON, `worlds.json`, `WORLD_GAMES` entry, Hebrew label, picker card, `mathAssets.json`; extra rows in the existing sim tables only | Claude Code Sonnet, medium | next game's engine work |
| **M-A art** | The 55 slots, then `delivered` updates | Gemini or Grok image model | everything |
| **M-V voice** | 101 French numbers first, then carriers, Hebrew echo and helper lines | Gemini flash-tts (free tier) + Gemini listening review | everything |
| **M-R review** | Screenshots at 1280×800 and 800×1280, cross-review per PR | Gemini | after each PR |

Order and gates:
1. Maor approves this proposal and the world name.
2. Gemini makes one quick sketch per layout (§4); **Maor approves each sketch before that layout's config merges.**
3. E1 starts at once (no art needed). Pilot game: `number-buddies` (smallest, covers the younger child); then `feed-the-plush`, `number-train`, `coin-shop`.
4. Art and French numbers run from day one; a game's config merges only when its art slots, its sketch approval and its clips are in (missing clips degrade to device TTS, missing art to placeholders, so nothing blocks a PR from building).
5. Per PR: CI selects the world's e2e only (docs-only PRs select none); Gemini reviews; the team lead merges.

Rough size: E1 L, E2 M, E3 M-L, each config PR S-M, art 55 slots over several quota windows, voice 2-3 days.

## 9. Open questions for Maor

1. World name: חנות הנצנצים (recommended) or חנות הפינוקים?
2. Digits and counting primitives as font/UI, not art (§3)?
3. One sketch per layout (about 14) or per level (42)?
4. French-only numbers with a Hebrew echo (proposed), or Hebrew numbers first?
5. Keep Number Garden as is, or move its math games into Sparkle Shop later?
6. Coins: shekel values 1/2/5/10, then 20/50, with neutral coin art OK?
7. The shopkeeper: a new original character; should she look like a girl, an animal, or a robot like Bip?

## Changelog

- 2026-12-04 — first draft (docs-only).

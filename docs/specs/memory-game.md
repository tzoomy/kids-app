# `memory-game` — Memory Game (a new world: the Memory World)

Status: **approved** (Maor asked for this world and fixed its levels directly in chat on 2026-12-03, see the owner decisions below).
Pass in progress: **1** (read by `npm run check:ac`).

## Summary

A simple pairs game. A grid of face-down cards; the child turns two cards at a time and keeps the pair when the two cards belong together. There is **no timer and no failure**: two cards that do not match simply turn face down again after a moment, and every pair found gets a gentle reward (a sparkle burst, a soft sound, and the names of the pictures in Hebrew and French). Eight levels, with more cards each time. The first five levels use **identical** pairs (two cards with the same picture); the last three use **related** pairs, two different pictures that belong together (car and wheel, sea and fish, ...). The game is its own world, the **Memory World** (`memory-world`), a new building in the games room that opens the game directly.

## Owner decisions

- **Decided by the owner (2026-12-03):** a new world with a simple memory-match game for both daughters (ages 5 and 2).
- **Decided by the owner (2026-12-03):** the number of pairs grows with the level, from 4 pairs (8 cards) up to 16 pairs (32 cards). Levels 1-5 use identical pairs (4, 6, 8, 10, 12 pairs); levels 6-8 use related pairs (12, 14, 16 pairs).
- **Decided by the owner (2026-12-03):** related pairs: car + wheel, sea + fish, rain + umbrella, cow + milk, bee + honey, key + lock, bird + nest, dog + bone, sun + sunglasses, flower + (bee), ship + anchor, pen + paper, foot + shoe, plate + fork, train + tracks, bread + butter, and so on. The bee already belongs to bee + honey (an item belongs to exactly one pair, so a card has exactly one partner), so the flower's partner is the watering can.
- **Decided by the owner (2026-12-03):** no timer, no fail, a gentle reward per matched pair; progress per child profile; card art in the game's own art style; buttons in the game's art style (the chrome kit's back button and Bip); no 72 px minimum.

## Learning goals

- **Age 2:** matching two identical pictures (levels 1-2), the names of animals and foods in Hebrew, hearing French.
- **Age 5:** memory span (up to 16 pairs), and "things that go together" (levels 6-8); the French names (she understands spoken French).

## World and why

- **World:** the **Memory World** (`memory-world`, Hebrew name עולם הזיכרון), a new open building in the games room (`MapScene`) with exactly one game, so a tap on the building opens the game directly (`worldEntry` kind `direct`). It earns leisure like the other learning worlds (the economy itself is paused behind `TIME_ECONOMY_ENABLED`).
- **Why:** Maor asked for a new world for a memory game.

## Mechanic

- **Round:** `buildDeck(content, level, seed)` makes the shuffled cards of a level. The child taps a face-down card (it flips) and then a second one. If the two cards are partners they stay face up with a sparkle and the pair is "kept" (a soft pop of the pair); if not they stay visible for about a second and turn face down again. Taps on a card that is already face up, on a kept card, or while a miss is turning back are ignored. When every pair is found the level is cleared: a short celebration, the level is saved as cleared, and two big buttons appear: **next level** (when there is one) and **play again**.
- **Levels** (content `src/content/games/memory-game.json`):

| Level | Pairs | Cards | Pairs are |
|---|---|---|---|
| 1 | 4 | 8 | identical |
| 2 | 6 | 12 | identical |
| 3 | 8 | 16 | identical |
| 4 | 10 | 20 | identical |
| 5 | 12 | 24 | identical |
| 6 | 12 | 24 | related |
| 7 | 14 | 28 | related |
| 8 | 16 | 32 | related |

- **Deck:** identical levels draw their pictures from a pool of 24 (12 foods, 12 animals); related levels draw their pairs from the pool of 16 related pairs. A picture is never used twice in a deck. A fixed seed gives a fixed deck (shuffle determinism); the scene uses a fresh random seed per round.
- **Unlock:** level 1 is always open; clearing level n opens level n+1. A fresh visit opens the first level not yet cleared (the last level once all are cleared). The level strip under the top bar shows the 8 levels: cleared ones with a tick, the open ones tappable, the locked ones dimmed with a lock. Replaying a lower level never locks a higher one.
- **Progress:** per child profile, on its own storage key `kids-app-memory:<profileId>` = `{ "v": 1, "cleared": <highest cleared level> }` (device only). The parent "איפוס התקדמות" clears this key too. No migration of older saves.
- **Voice (Pass 1, no new recordings):** when a pair is found the Hebrew name of the picture is spoken, then the French name (unless the profile's learning language is English only), both with device TTS (the line ids are `memory.<item>.he` and `memory.<item>.fr`). A related pair names both pictures. Voice never blocks play: a new tap interrupts the line.
- **Input mode:** tap only, both ages.
- **Chrome:** the shared chrome kit (back to the games room in the top-left, Bip in the bottom-right; `docs/specs/home-h2.md`) and the kit HUD (star pill). No speech bubble. Clearing a level adds one star.

## Art (Pass 1)

**Hard rule (owner, 2026-12-03):** all art is image-model generated (Gemini/Grok), never hand-coded SVG/vector. Raster assets ship as WebP ~512px, <=60KB each, under `public/art/memory/`, precached for offline (see CLAUDE.md "Art").

This pass ships **art slots, no art**. A face/back/building file loads from `public/art/memory/<id>.webp` once its id is listed in `src/content/memoryAssets.json` (`delivered`); until then a plain placeholder is drawn: a rounded coloured card with no drawing (the Hebrew name on faces). Each face WebP is a whole card (cream frame included), style: flat colour, thick dark outline, as the foods/items/props.

- **Reused art (existing textures, no new file):** the foods (`food-*`), `item-umbrella`, `item-sunglasses`, `item-shoes`, `prop-sun`, `prop-watering-can`, `prop-float-key`, `clue-icon-honeycomb`, `clue-icon-bone`; shown on a plain cream card.
- **Slots expected (25 faces):** `memory-cat`, `memory-dog`, `memory-elephant`, `memory-bee`, `memory-cow`, `memory-car`, `memory-wheel`, `memory-sea`, `memory-rain`, `memory-milk`, `memory-lock`, `memory-bird`, `memory-nest`, `memory-flower`, `memory-ship`, `memory-anchor`, `memory-pen`, `memory-paper`, `memory-foot`, `memory-plate`, `memory-fork`, `memory-train`, `memory-tracks`, `memory-bread`, `memory-butter` (file `<name>.webp`, e.g. `cat.webp`); plus `memory-card-back` (`card-back.webp`) and `memory-world-building` (`world-building.webp`, not wired yet: the map uses the default house).
- The picker card `picker-card-memory-game` is a CSS placeholder.
- **No paid assets or APIs.**

## Layout

Game sizes are 1280x800 and 800x1280 (a tablet at 768x1024 is the portrait size scaled). The cards are squares; the grid picks the column count that gives the biggest card and centres itself in the free area: below the kit's back-button row and the level strip, above Bip in portrait, and left of Bip's column in landscape. 32 cards fit as a compact grid in both orientations and at canvas widths from 360 to 1280 CSS px; no card overlaps another card, the kit buttons or the level strip. There is no minimum card size rule (Maor dropped the 72 px rule); the unit test only requires the cards to stay usable (at least 40 CSS px at the narrowest phone).

## Leisure

Learning-time screen like the other learning games (the shared learning session, one session per visit; nothing accrues while time earning is off, which is the default). A miss never reduces the balance.

## Player journey from the map

Profile → workshop → door → games room → tap the Memory World building → the game opens at the first level not yet cleared → solve it → next level → back (kit) → games room.

- Map building hit target: `getBuildingHit('memory-world')`
- `data-testid`s: none (the board and the level strip are drawn in the canvas; the hook below returns their rectangles).
- Hooks under `?e2e=1`: `getMemoryInfo()` (read only: level, ready flag, per-card pair id, status and page rectangle, the level strip's rectangles and states, matched pairs, reward count, unlocked level, kit rectangles), `seedMemoryProgress(cleared)` (writes the profile's storage key only).
- Scene key: `MemoryScene`; screen id `memory-game`.

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | Full real-tap journey: profile → workshop door → games room → Memory World building (direct entry, no picker) → `MemoryScene` at level 1 → kit back → games room; the building opens only this game | 2 | e2e | both | `getBuildingHit`, `getActiveScenes`, `getMemoryInfo` |
| AC-02 | The level table is 1-5 identical with 4, 6, 8, 10, 12 pairs and 6-8 related with 12, 14, 16 pairs (8 to 32 cards); the content schema rejects a broken table | 1 | unit | @single-orientation | |
| AC-03 | Deck generation: every level has exactly `2 x pairs` cards, every pair id appears on exactly two cards, identical pairs show the same picture on both cards, related pairs show two different pictures, and no picture is used twice in a deck | 1 | unit | @single-orientation | |
| AC-04 | Shuffle determinism: the same seed gives the same deck order, a different seed gives a different order, and the shuffle never changes its input | 1 | unit | @single-orientation | |
| AC-05 | Match logic: two different cards of one pair match (identical and related); two cards of different pairs do not; a card never matches itself | 1 | unit | @single-orientation | |
| AC-06 | Board rules: a miss leaves both cards face up until `settle()` and then turns them down; picks while settling, on a face-up card or on a kept card are ignored; a miss counts nothing against the child; the last match completes the level | 1 | unit | @single-orientation | |
| AC-07 | Progress per profile: saved and loaded under `kids-app-memory:<profileId>`, independent per profile, garbage (negative, fractional, text, wrong version, broken JSON) reads as nothing cleared, a lower level replayed never lowers it, and the value is capped at the last level | 1 | unit | @single-orientation | |
| AC-08 | Unlock: level 1 is open with no progress; clearing level n opens n+1; the last level stays the last; a fresh visit resumes at the first level not yet cleared; resetting a profile clears only that profile | 1 | unit | @single-orientation | |
| AC-09 | Grid layout: for every level at 1280x800 and 800x1280 and canvas widths 360, 768 and 1280 CSS px the cards lie inside the free area, overlap no other card, the level strip or the kit buttons, and 32 cards stay at least 40 CSS px wide at the narrowest phone | 1 | unit | @single-orientation | |
| AC-10 | Solve level 1 by real taps (pairs read from `getMemoryInfo`): every found pair gives a reward, the level clears, level 2 is unlocked (the strip shows it open), and the progress survives a reload | 2 | e2e+seed | @single-orientation | `getMemoryInfo`, `seedMemoryProgress` |
| AC-11 | A miss by real taps: two non-matching cards turn face down again, no star or balance is lost and play continues | 2 | e2e | @single-orientation | `getMemoryInfo` |
| AC-12 | Level 8 (seeded): all 32 cards are on screen, inside the viewport, non-overlapping and clear of the kit buttons, in both orientations and at 768x1024 | 2 | e2e+seed | both | `getMemoryInfo`, `seedMemoryProgress` |
| AC-13 | World wiring: `memory-world` is an open world with the one game `memory-game` (a direct entry), the game is in the picker registry, and every card art key of the content is a registered texture or a drawn `memory-*` icon (no unresolved key) | 1 | unit | @single-orientation | |
| AC-14 | Voice names: a found pair names the Hebrew word first, then the French one unless the learning language is English only | 1 | unit | @single-orientation | |
| AC-15 | The parent "איפוס התקדמות" also clears the Memory Game progress of that child | 1 | unit | @single-orientation | |
| AC-16 | Device check on the tablet: the cards read clearly in both orientations, flipping and the pair reward feel gentle, the French and Hebrew names are audible, the 32-card level is still easy to tap | 1 | device | both | |

## Out of scope (Pass 2)

Polished card art and the building art from Gemini, recorded (Leda) clips for the names and the Bip hint, adaptive difficulty, card themes chosen by the child, two-player mode.

## Changelog

- 2026-12-03: first version (Maor's levels and related pairs; Pass 1 with procedural placeholder art).

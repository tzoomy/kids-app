# `memory-game` — Memory Game (a new world: the Memory World)

Status: **approved** (Maor asked for this world on 2026-12-03; the pair picker and the 50-pair catalog are owner follow-ups on 2026-12-04).
Pass in progress: **1** (read by `npm run check:ac`).

## Summary

A simple pairs game. The visit starts on a **pair picker**: the child chooses how many pairs to play (4, 6, 8, 10, 12, 14 or 16) and which pairs, then starts a round. A grid of face-down cards; the child turns two cards at a time and keeps the pair when the two cards belong together. There is **no timer and no failure**: two cards that do not match simply turn face down again after a moment, and every pair found gets a gentle reward (a sparkle burst, a soft sound, and the French names of the pictures). The catalog mixes **identical** pairs (two cards with the same picture) and **related** pairs (two different pictures that belong together). Pair ids live only in `src/content/memory-pairs.json`. The game is its own world, the **Memory World** (`memory-world`), a new building in the games room that opens the game directly.

## Owner decisions

- **Decided by the owner (2026-12-03):** a new world with a simple memory-match game for both daughters (ages 5 and 2).
- **Decided by the owner (2026-12-03):** no timer, no fail, a gentle reward per matched pair; progress per child profile; card art in the game's own art style; buttons in the game's art style (the chrome kit's back button and Bip); no 72 px minimum.
- **Decided by the owner (2026-12-04):** the fixed 8 levels are replaced by a pair picker. Pair-count choices stay 4, 6, 8, 10, 12, 14 and 16 (Maor's range). The picker offers every pair in the catalog; **התחלה** is enabled only at exactly N selected; **הפתעה** re-randomizes. An identical pair shows one image; a related pair shows both, side by side. A selected pair has a clear glow and a check mark. The last count and selection are remembered per child.
- **Decided by the owner (2026-12-04):** every related image has exactly one obvious partner, and no item is repeated in any other pair. The catalog (v6) has 30 identical + 20 related pairs; ids live only in the data file and may still change.
- **Decided by the owner (2026-12-05):** French-first. Kid-facing game content is French for both age tracks (names on the cards, spoken names, end praise). The picker buttons (כמה זוגות?, התחלה, הפתעה, בחירה) stay Hebrew as menu chrome. English is dropped for now.
- **Decided by the owner (2026-12-05):** Memory-only exception to French-first: every card that turns face up says its name in French, then in Hebrew. A found related pair adds one short French sentence about the two pictures (`relationFr`); an identical pair adds nothing. The end praise stays French.
- **Decided by the owner (2026-12-05):** two modes on the existing picker, «זוגות זהים» (identical pairs) and «זוגות ששייכים» (related pairs), as two Hebrew mode cards at the top of the pair picker (no new screen, no extra back level). The mode filters the picker grid, the count pool, **התחלה** and **הפתעה**; the last mode is remembered per child, and the first visit is identical.
- **Hard rule (owner, 2026-12-03, confirmed 2026-12-04):** all art is image-model generated, never hand-coded SVG/vector. Face WebPs are the subject only, on a transparent background; the cream rounded frame and dark outline are drawn in code.

## Learning goals

- **Age 2:** matching two identical pictures and hearing the names of the pictures in French, then in Hebrew; a short count (4 or 6 pairs) is a gentle start. Age 2 follows the same language rules as age 5 (French-first).
- **Age 5:** memory span (up to 16 pairs), and "things that go together" (a found related pair says why in a short French sentence); the names in French, then in Hebrew (she understands spoken French).

## World and why

- **World:** the **Memory World** (`memory-world`, Hebrew name עולם הזיכרון), a new open building in the games room (`MapScene`) with exactly one game, so a tap on the building opens the game directly (`worldEntry` kind `direct`). It earns leisure like the other learning worlds (the economy itself is paused behind `TIME_ECONOMY_ENABLED`).
- **Why:** Maor asked for a new world for a memory game.

## Mechanic

- **Modes:** two Hebrew mode cards sit in a compact row at the top of the picker, under the kit back button: «זוגות זהים» (identical, on the right in RTL) and «זוגות ששייכים» (related, on the left). The active mode has a glow. Only the pairs of the active mode (`kind` in the pairs file) are shown and can be selected; the count chips (still 4-16), **התחלה** and **הפתעה** work inside that mode's pool. Switching mode keeps the count and refills the selection from the new pool. The mode cards are parent-facing picker chrome (Hebrew); the card content stays French.
- **Picker:** the entry screen offers the pair counts as buttons in the game's art style, then a grid of every pair, sized so that every row is visible. Tapping a pair toggles it. The grid is pre-filled with a random N (or the child's last selection when it is still valid). Changing the count fills or trims the selection to that count. Hebrew UI: "כמה זוגות?", "התחלה", "הפתעה". Kit back on the picker returns to the games room; kit back during a round returns to the picker.
- **Round:** `buildDeck(pairs, selectedIds, seed)` deals the chosen 2N cards face-down and shuffled. The child taps a face-down card (it flips) and then a second one. If the two cards are partners they stay face up with a sparkle and the pair is "kept"; if not they stay visible for about a second and turn face down again. Taps on a card that is already face up, on a kept card, or while a miss is turning back are ignored. When every pair is found: a short celebration, one star, and two big buttons: **play again** (same pairs, a new shuffle) and **בחירה** (back to the picker).
- **Catalog:** pair ids and Hebrew (and French) names live only in `src/content/memory-pairs.json`. Identical pairs use the same face twice; related pairs use two different faces. An item belongs to exactly one pair, so a card has exactly one partner.
- **Progress:** per child profile, on its own storage key `kids-app-memory:<profileId>` = `{ "v": 3, "mode": "identical"|"related", "pairCount": <4|6|8|10|12|14|16>, "selected": [<pair ids>] }` (device only). A valid v2 save (no mode) migrates as mode `identical`. A v1 `{ "cleared" }` save, or garbage, reads as an empty selection in the identical mode (the picker randomizes). Saved ids outside the active mode are dropped on load. The parent "איפוס התקדמות" clears this key too.
- **Voice:** every card that turns face up says its name in French, then in Hebrew (`memory.<item>.fr`, then `memory.<item>.he`, one after the other). When a related pair is found its French sentence (`relationFr` in the pairs file, line `memory.<pairId>.relation.fr`) is queued after the second card's names; the names are not repeated on a match, and an identical match adds nothing. End-of-round praise is French (`memory.praise.fr`), queued after the last line. Source chain: a recorded clip (`audio-manifest.json`), else device `fr-FR` / `he-IL` speech; the lines are listed in `scripts/tts/game-lines.json` for a later recording batch. Voice never blocks play: a new flip interrupts the line and drops any queued Hebrew name or relation sentence.
- **Input mode:** tap only, both ages.
- **Chrome:** the shared chrome kit (back in the top-left, Bip in the bottom-right; `docs/specs/home-h2.md`) and the kit HUD (star pill). No speech bubble. Completing a round adds one star.

## Art (Pass 1)

**Hard rule (owner, 2026-12-03):** all art is image-model generated (Gemini/Grok), never hand-coded SVG/vector. Raster assets ship as WebP ~512px, <=60KB each, under `public/art/memory/`, precached for offline (see CLAUDE.md "Art").

This pass ships **art slots**. A file loads once its id is listed in `src/content/memoryAssets.json` (`delivered`); until then a plain placeholder is drawn: a rounded cream card with the French name and no drawing. Face WebPs are the **subject only**, on a transparent background, at `public/art/memory/memory-<item>.webp`; the cream rounded frame and dark outline are drawn in code. The card back (`card-back.webp`) and the map building (`world-building.webp`) are full images. Style: flat colour, thick dark outline, as the foods/items/props.

- **Slots:** every face id in `memory-pairs.json` as `memory-<item>` (including `memory-magic-wand` for the wand). Plus `memory-card-back` (file `card-back.webp`) and `memory-world-building` (file `world-building.webp`, not wired yet: the map uses the default house). The face list is not repeated here; the data file is the single source of ids.
- The picker card `picker-card-memory-game` is a CSS placeholder.
- **No paid assets or APIs. No hand-drawn SVG. No reuse of food-\*, item-\*, prop-\* or clue-\* textures on these cards.**

## Layout

Game sizes are landscape only, at least 1280x800 with the screen's aspect (game-shell AC-33). The play cards are squares; the grid picks the column count that gives the biggest card and centres itself in the free area: below the kit's back-button row and the DOM top bar with the star pill (measured, since the bar is CSS sized and reaches lower than the back button on a small canvas scale), and left of Bip's column. No card overlaps another card, the kit buttons or the star pill, and there is no minimum card size rule (Maor dropped the 72 px rule). The picker has one row beside the back button and its DOM chips (pair counts and the two mode cards; with the time chips on, the counts drop to a second row), the prompt, a full-width pair grid whose column count and cell size follow the width and the height, so that every row is fully visible, and **התחלה** and **הפתעה** clear of Bip.

## Leisure

Learning-time screen like the other learning games (the shared learning session, one session per visit; nothing accrues while time earning is off, which is the default). A miss never reduces the balance.

## Player journey from the map

Profile → workshop → door → games room → tap the Memory World building → the pair picker (last mode, count and selection, or identical with a random N) → optionally switch mode → **התחלה** → the shuffled grid → solve it → play again or **בחירה** → kit back from the picker → games room.

- Map building hit target: `getBuildingHit('memory-world')`
- `data-testid`s: none (the board and the picker are drawn in the canvas; the hook below returns their rectangles).
- Hooks under `?e2e=1`: `getMemoryInfo()` (read only: phase, mode, pair count, selection, ready flag, per-card pair id, status and page rectangle, matched pairs, reward count, kit rectangles, start/surprise/again/choose buttons, the two mode-card rectangles `modeCards`), `seedMemoryProgress(pairCount, selected, mode?)` (writes the profile's storage key only; `mode` defaults to `identical`).
- Scene key: `MemoryScene`; screen id `memory-game`.

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | Full real-tap journey: profile → workshop door → games room → Memory World building (direct entry, no game-picker) → `MemoryScene` on the pair picker → start a 4-pair round → kit back to the picker → kit back → games room; the building opens only this game | 2 | e2e | both | `getBuildingHit`, `getActiveScenes`, `getMemoryInfo` |
| AC-02 | The catalog mixes identical and related pairs and the offered counts are 4, 6, 8, 10, 12, 14 and 16; the content schema rejects a broken pairs file (duplicate pair ids, a reused face, a broken identical pair) | 1 | unit | @single-orientation | |
| AC-03 | Deck generation: a selection of N pairs deals exactly 2N cards, every pair id appears on exactly two cards, identical pairs show the same picture on both cards, related pairs show two different pictures, and no picture is used twice in a deck | 1 | unit | @single-orientation | |
| AC-04 | Shuffle determinism: the same seed gives the same deck order, a different seed gives a different order, and the shuffle never changes its input | 1 | unit | @single-orientation | |
| AC-05 | Match logic: two different cards of one pair match (identical and related); two cards of different pairs do not; a card never matches itself | 1 | unit | @single-orientation | |
| AC-06 | Board rules: a miss leaves both cards face up until `settle()` and then turns them down; picks while settling, on a face-up card or on a kept card are ignored; a miss counts nothing against the child; the last match completes the round | 1 | unit | @single-orientation | |
| AC-07 | Progress per profile: the last mode, pair count and selection are saved and loaded under `kids-app-memory:<profileId>` (v3), independent per profile; garbage, a wrong version and a v1 cleared-level save read as an empty selection | 1 | unit | @single-orientation | |
| AC-08 | A missing save is the identical mode, 4 pairs and no selection (the picker randomizes); resetting a profile clears only that profile | 1 | unit | @single-orientation | |
| AC-09 | Layout at 1280x800, 1334x800 and 1280x853: for every pair count the cards lie inside the free area and overlap no other card or the kit buttons, and on every fixed device no play card is under the DOM star pill or top bar while the cards stay at the minimum tap size; the picker's scroll area spans the width, its top row sits beside the back button, only the action row avoids Bip, and the grid of each mode picks its column count from the width and the height so that every row lies inside the scroll area on every fixed device | 1 | unit | @single-orientation | |
| AC-10 | Start a 4-pair round by real taps (pairs read from `getMemoryInfo`): every found pair gives a reward, the round completes, and the last count and selection survive a reload | 2 | e2e+seed | @single-orientation | `getMemoryInfo`, `seedMemoryProgress` |
| AC-11 | A miss by real taps: two non-matching cards turn face down again, no star or balance is lost and play continues | 2 | e2e | @single-orientation | `getMemoryInfo` |
| AC-12 | A 16-pair round (seeded): all 32 cards are on screen, inside the viewport, non-overlapping and clear of the kit buttons, in both orientations and at 768x1024 | 2 | e2e+seed | both | `getMemoryInfo`, `seedMemoryProgress` |
| AC-13 | World wiring: `memory-world` is an open world with the one game `memory-game` (a direct entry), the game is in the picker registry, and every card art key of the content is a `memory-*` art slot that appears in the pairs file | 1 | unit | @single-orientation | |
| AC-14 | Voice names: every card that turns face up names its item in French, then in Hebrew (`memory.<item>.fr`, then `memory.<item>.he`; both age tracks; English is dropped) | 1 | unit | @single-orientation | |
| AC-15 | The parent "איפוס התקדמות" also clears the Memory Game progress of that child | 1 | unit | @single-orientation | |
| AC-16 | Device check on the tablet: the picker and the cards read clearly in both orientations, flipping and the pair reward feel gentle, the French then Hebrew names and the relation sentences are audible and never overlap, the 32-card round is still easy to tap | 1 | device | both | |
| AC-17 | Two modes: the pool of each mode holds only its kind (identical or related) and Start/Surprise/count changes never pull the other kind; progress v3 saves and loads the mode, a v2 save migrates as identical, a first visit or reset is identical; the two mode cards lie under the kit back and clear of the count chips and Start/Surprise | 1 | unit | @single-orientation | |
| AC-18 | Relation sentence: every related pair has a non-blank French `relationFr`, no identical pair has one (the schema rejects it), and a found related pair speaks only `memory.<pairId>.relation.fr` after the names | 1 | unit | @single-orientation | |

## Out of scope (Pass 2)

Polished card art and the building art from Gemini (and wiring the building slot on the map), recorded (Leda) clips for the names and the Bip hint, a WebP size-budget test, e2e for the picker and a full round, adaptive difficulty, two-player mode.

## Changelog

- 2026-12-09: the play area starts below the DOM top bar (star pill) as well as the back button, so the pill covers no card; cards are slightly smaller on the Fold devices (AC-09).
- 2026-12-09: the picker grid fits every row into the scroll area (column count and cell size from the width and the height), so no card row is cut off (AC-09).
- 2026-12-05: two modes (identical / related) as Hebrew mode cards on the existing picker; the mode filters the grid, counts, Start and Surprise; progress v3 stores the mode (v2 migrates as identical); `seedMemoryProgress` takes an optional mode; `getMemoryInfo` reports `mode` and `modeCards`; AC-17.
- 2026-12-05: Memory-only exception to French-first: names in French, then in Hebrew, on every flip (AC-14); French relation sentences for related pairs (`relationFr`, AC-18); praise queued after the last line.
- 2026-12-05: French-first: spoken names, on-card labels and end praise are French only; picker buttons stay Hebrew; age 2 follows the same language rules as age 5.
- 2026-12-04: pair picker replaces the 8 levels; 50-pair catalog (ids only in `memory-pairs.json`); face WebPs are the subject only; progress v2 stores the last count and selection.
- 2026-12-03: first version (Maor's levels and related pairs; Pass 1 with placeholder art).
- 2026-12-08: landscape only (game-shell AC-33). The picker uses the full width with its mode and count row beside back and picks its columns from the width; the portrait layouts are gone (AC-09).

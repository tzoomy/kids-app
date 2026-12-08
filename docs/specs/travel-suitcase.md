# `travel-suitcase` — Travel Suitcase

Status: **draft — pending owner approval**
Pass in progress: **1**

> Written by the Gemini expert under the team lead's continuous-development mode (2026-11-14): build without stopping, take reversible defaults, and list them as pending owner decisions. The idea is in `docs/WORLDS.md` (Language House, 2. Travel Suitcase, stage P1). This spec and every default below still need Maor's approval; see [Open decisions for the owner](#open-decisions-for-the-owner) and `docs/PENDING-DECISIONS.md`.

> **French-first (2026-12-05, Maor via the team lead; supersedes every English / Hebrew statement below).** All kid-facing speech and on-screen text is French, for both age tracks. English is dropped for now: the round language is always `fr` (the scene passes `FRENCH_ONLY` to `nextRoundLanguage`; the parent language setting is no longer read), the skill key is `language-house.travel-suitcase.fr`, and the English item names and frames stay in `travel-suitcase.json` unused. The Hebrew narrator lines became French lines from `src/games/languageHouse/frenchLines.ts`, with no clip yet (device `fr-FR` TTS): intro `suitcase.intro.fr`, closing `suitcase.closed.fr`, help-card text `suitcase.help.fr`, praise `lh.praise.0.fr`. The `linesHe` block of the content file is no longer played. The parent area and the menus stay Hebrew and are outside this spec. Read `suitcase.intro.he`, `suitcase.closed.he`, `suitcase.help.he` and `he.praise.0` below as those French ids.
>
> Bip help ladder (#183): help tap 1 speaks `vo-fr-game-travel-suitcase-hint` (catalog `helpTextFr`), tap 2 `vo-fr-game-travel-suitcase-hint-2` (`helpTextFr2`), tap 3 and later the Hebrew clip `vo-he-game-travel-suitcase-hint`; `suitcase.help.fr` is the help-card text and is spoken only if that Hebrew clip is missing.

## Summary

An open suitcase waits in the Language House, with travel items laid out next to it. A voice asks in French ("Mets le chapeau dans la valise !"). The child taps (or, at age 5, drags) the item, and it flies into the case. When the case is full it hops shut with a celebration, and a new trip starts. There is **no failure state**: another item is named, wiggles, stays out, and the request is repeated.

## Learning goals

- **Age 2:** clothes and object words in French, and understanding "put the…".
- **Age 5:** two items in one request, colour descriptions ("the blue hat") and negation ("a hat, but not the red one"), as `docs/WORLDS.md` suggests for the advanced stage. From 2026-11-23 the ceiling is a kindergarten-plus **packing list**: three items in one spoken request (with colours, then with one negation), on a shelf of 6 and then 8, and finally audio-only. From 2026-12-06 (T-79) age 5 also **counts**: "Mets trois serviettes dans la valise !" (2–5 copies of one item), then quantity packing lists with one spare copy, so stopping at the right number is tested. Age 2 is untouched.

## World and why

- **World:** Language House (`language-house`), the world `docs/WORLDS.md` names. It is reached through the Language House game picker as a third card, after Animal Restaurant and Kitchen Orchestra.
- **Why:** Language House is for understanding words and requests in French (English dropped, 2026-12-05) (`docs/WORLDS.md`, Language House, 2. Travel Suitcase).
- **Language:** French only (French-first, 2026-12-05); the intro, praise and help are French too. Hebrew is used only for the navigation shell and menus.

## Mechanic

**Scene.** The Language House background (`language-house-bg-landscape` / `-portrait`), the existing open suitcase in two layers (`suitcase-back` behind the packed items, `suitcase-front` in front) and `extra.choiceCount` items on the floor next to it (in portrait, under it). Every item is a tap target of at least 64 CSS px in both orientations.

**Items** (content `items`, each with Hebrew, English and French names including the article; 24 items, 34 art keys): hat, shoes, sunglasses, ball, book, coat, shirt, socks, bottle, toothbrush, teddy, umbrella, and from T-79 pants (le pantalon), dress (la robe), pajamas (le pyjama), swimsuit (le maillot de bain), scarf (l'écharpe), mittens (les moufles), sandals (les sandales), towel (la serviette), toothpaste (le dentifrice), hairbrush (la brosse à cheveux), pillow (l'oreiller) and car (la petite voiture, art `item-toy-car`). Five come in three colours (art variants): hat (red, yellow, blue), shoes (blue, red, yellow), ball (yellow, red, blue), coat (yellow, red, blue), shirt (red, yellow, blue). Item ids never contain `-` or `~` (choice ids split on them).

- **Countable items** have `fr.many` (the bare plural after a number) and `fr.g` (gender of the counted unit): 20 of them. **Pair items** (`pair: true`: socks, shoes, sandals, mittens, whose art shows a pair) are counted as "paires de …" (feminine). Never counted: sunglasses, toothbrush, toothpaste, hairbrush.

**Requests** (per level, `extra.request`):

- `noun`: "Put the hat in the suitcase!" One target among the choices.
- `two`: "Put the hat and the socks in the suitcase!" Two targets in either order; the request is done when both are in.
- `attribute`: "Put the blue hat in the suitcase!" The choices are the item's three colours plus one other item.
- `negation`: "Put a hat in the suitcase, but not the red one!" The choices are the item's three colours plus one other item; either other colour is right.
- **Set requests** (`extra.setSize: 3` on an `attribute` or `negation` level; machine kind `set`): one spoken request to pack **three** items, packed in any order. The three items come from a curated list `sets` in the content (8 themed packing lists, each with an attribute and a negation wording, so the voice catalogue stays finite). Each set has at least one colour item and a disjoint partner set, so a case of 2 requests packs 6 different items and packed items stay off the floor.
  - Attribute set (L6): "Put the red hat, the sunglasses and the bottle in the suitcase!" (coloured items name their colour). The shelf holds the three targets plus up to two **near distractors** (another colour of a named coloured item) plus plain fillers.
  - Negation set (L7, L8): "Put the sunglasses, the bottle and a hat in the suitcase, but not the red one!" The negated item shows all three colours: either other colour fills that slot, the excluded colour stays out as a wrong choice. Plain fillers complete the shelf (6 at L7, 8 at L8).
  - A slot that is already filled gives `busy` for its sibling colour (no miss). The machine generalises `needed` to `groups.length`: `groups` has one array of acceptable choice ids per slot. Kind `two` still means exactly two noun targets.
- **Quantity requests (age 5 only, T-79).** Copies of one item are separate choices with ids `<itemId>~<k>` (`towel~3`), drawn as a **pile** in one shelf cell; a tap (or, at age 5, a drag) anywhere on the cell takes the top copy. The machine has per-group `counts` (copies to pack, 1 for every other slot; `needed` is their sum).
  - `count` (L5): "Mets trois serviettes dans la valise !" The shelf shows a pile of exactly *q* copies (2–3, `extra.countMin` / `extra.countMax`) plus three single items. Each copy that lands says its French number: the recorded Picnic Train clip `picnic.number.<n>.fr`, or `suitcase.num.une.fr` ("une") for the first copy of a feminine unit (serviette, robe, paire…). The last copy also says the done line ("Trois serviettes !"). The request completes at *q*, so over-packing is impossible.
  - `list` (L7 with 2 slots, L10 and L12 with 3): "Mets trois serviettes et le chapeau dans la valise !" One counted slot plus plain items, from 12 curated `lists` (each with a disjoint partner, the same rule as `sets`). With `extra.spare` each pile holds *q* + 1 copies; a tap on the full pile gives **`enough`**: the copy hops back, the voice says "Ça suffit ! On en a assez." and repeats the request. The try is counted (not clean), nothing is lost.
  - Pair items say "deux paires de chaussettes" in every quantity line.
  - Packed copies **stack** in one pack slot (one slot per distinct item, each copy offset by +12, −8 case units, up to 5); counted piles take the bottom-row slots first. The busiest case packs 6 distinct items, so the 6 slots are enough.

**State machine** (pure, `src/games/travelSuitcase/suitcaseMachine.ts`, no Phaser): phases `asking` and `closing`. **There is no failure phase.** `pick(choiceId)`:

- A target that is not packed yet: `packed`. The item flies into the case and is named in the learning language. When it is the last target of the request: `request-done`, then the next request, or `closing` after the case's last request (`extra.requestsPerCase`).
- Any other choice: `other`. It wiggles, is named in the learning language, stays out, and the request is repeated. The try is counted; nothing is lost.
- One more copy of a counted slot that is already full: `enough` ("Ça suffit !"), then the request again. The try is counted; nothing is packed or lost.
- An item that is already packed, or any pick while `closing`: `busy`.

**Input.** Age 2 taps; precise dragging is never required (`docs/WORLDS.md`). Age 5 can tap or drag an item onto the case; dropping anywhere over the case counts as a pick.

**Stars.** One star for each full case. The case hops shut (a squash and hop of both layers; no new closed-case art in Pass 1), and a new case starts with new items. A request never repeats the previous one.

**Adaptive trials.** Each request is one trial (`itemId` = the requested item id, with its colour for attribute and negation; `count:<item>.<n>` and `list:<listId>` for quantity), `firstTryCorrect` = no `other` or `enough` pick on that request, `hinted` = the idle hint fired.

**Idle hint.** After the track's `hintDelayMs` without input: on `picture-audio` levels a right item (the top copy of a pile) pulses and the request is repeated; on `audio-only` levels only the request is repeated.

**Help.** The hud-help pill keeps going through `homeGameHintRequest('travel-suitcase', …)`, so the FR, FR, HE help ladder (#183) applies to quantity levels with no game change. A help text that mentions counting is deferred to a follow-up (PR-B).

**Layout (AC-25).** One shelf safe zone per orientation and one grid fitter (`src/games/travelSuitcase/suitcaseLayout.ts`): cells of 150 game px, up to 3 columns and 3 rows, each row centred. Landscape zone x 615–1100, y 200–760 (right of the case, below the HUD, left of the plant and lamp, above the bottom-right Bip corner); portrait zone y 640–1150 under the case. The keep-out rectangles (`SUITCASE_KEEP_OUT`) cover the plant and lamp of both today's SVG background and the coming WebP background, plus the Bip corner. Piles keep quantity from adding cells, so the busiest shelf is 8 cells.

**Leave.** The HUD back button returns to the map at any time.

## Difficulty curve

| L | request | shelf cells | requests per case | support | count | was |
|---|---|---|---|---|---|---|
| 1 | noun | 2 | 3 | picture-audio | – | L1 |
| 2 | noun | 3 | 3 | picture-audio | – | L2 |
| 3 | two | 4 | 2 | picture-audio | – | L3 |
| 4 | attribute | 4 | 3 | picture-audio | – | L4 |
| 5 | **count** (exact pile + 3 single items) | 4 | 3 | picture-audio | 2–3 | new |
| 6 | negation | 4 | 3 | audio-only | – | L5 |
| 7 | **list**, 2 slots (counted + noun, spare copy) | 5 | 2 | picture-audio | 2–4 | new |
| 8 | attribute set (3 items, `setSize` 3) | 6 | 2 | picture-audio (near-colour distractors) | – | L6 |
| 9 | negation set (3 items, `setSize` 3) | 6 | 2 | picture-audio | – | L7 |
| 10 | **list**, 3 slots (counted + 2 nouns, spare copy) | 7 | 2 | picture-audio | 2–5 | new |
| 11 | negation set (3 items, `setSize` 3) | 8 | 2 | audio-only | – | L8 |
| 12 | **list**, 3 slots (spare copy) | 8 | 2 | audio-only | 2–5 | new |

- **Age 2:** start L1, min 1, **max L2** (one item out of two, then three, by touch). Pinned by a unit test: `{ start: 1, min: 1, max: 2 }`.
- **Age 5:** start L3, min 1, max **12** (was 8; 5 before 2026-11-23). Quantity starts at L5, two steps above the start, so early levels stay single items. Saved age-5 levels are not migrated (D5): old L5–L8 now mean L6, L8, L9 and L11; the engine re-settles within about one case. The start stays L3 on purpose: the implemented L1–L5 do not match the original 8-level design table in `docs/adaptive-engine.md` (our L5 is already audio-only negation, harder than the design's L5), so the design's "start L5" is not used (pending Maor decision).
- `setSize` is `extra.setSize` (default 1). Choice counts: single attribute and negation (L4, L6) stay exactly 4; set levels need at least setSize + 1 (attribute) or setSize + 2 (negation). `choiceCount` counts **shelf cells** (a pile is one cell).
- Quantity levels (`count`, `list`) are rejected inside the age-2 track range (schema), counts lie within 2–5, and a list level needs `extra.listSize` matching curated lists with disjoint partners.
- **Adaptive rules:** engine defaults.

## Leisure

Same learning-session rules as the other learning games: taps, drags, listening and celebrations count; nothing ever reduces the balance. `earnsLeisure: true`.

## Player journey from the map

Profile → tap the Language House building → picker (Travel Suitcase card) → play → HUD back → map. Handles:

- Map: `getBuildingHit('language-house')`; picker: `game-picker-travel-suitcase`, `game-picker-close`
- HUD: `hud-back`, `hud-help`, `star-count`, `leisure-balance`
- Hooks under `?e2e=1`: `seedSuitcaseLevel(level)`, `getSuitcaseInfo()` (phase, request kind including `count` / `list`, level, language, the right choice ids, `lastEvent` including `enough`, and the page rectangles of the choices and the case; `choices[].pile` marks the copies of one pile, which share the cell's rect on the shelf and step up inside the case).

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | Full real-tap journey: profile → Language House → picker card → pack the asked-for item → back to the map | 1 | e2e | both | `getBuildingHit`, `getSuitcaseInfo` |
| AC-02 | Noun request: the asked-for item is packed and named in the learning language; another item is named, stays out, keeps the request and never reduces stars or the balance | 1 | unit, e2e+seed | @single-orientation | `getSuitcaseInfo`, `getSpokenLines` |
| AC-03 | Two-item request: both targets in either order complete it; a packed item cannot be packed again | 1 | unit, e2e+seed | @single-orientation | `seedSuitcaseLevel`, `getSuitcaseInfo` |
| AC-04 | Attribute and negation: only the named colour is right for an attribute request; any other colour of the item is right for a negation request | 1 | unit | @single-orientation | |
| AC-05 | No failure state: only `asking` and `closing`; every pick sequence keeps the case completable and never removes a packed item or a star; a full case gives one star | 1 | unit, e2e+seed | @single-orientation | `getSuitcaseInfo` |
| AC-06 | Adaptive steps: a request is clean only with no other pick and no hint; age 2 stays within L1–L2, age 5 starts at L3 | 1 | unit | @single-orientation | |
| AC-07 | Language: requests, names, intro, closing line and help are French (French-first); English is dropped | 1 | unit, e2e+seed | @single-orientation | `seedLanguageSetting`, `getSpokenLines` |
| AC-08 | Content validates: every item has art, and Hebrew, English and French names; every colour variant has art and EN/FR phrases; every level is satisfiable | 1 | unit | @single-orientation | |
| AC-09 | Dragging an item onto the case packs it (age 5) | 1 | e2e+seed | @single-orientation | `getSuitcaseInfo` |
| AC-10 | Item and case targets are at least 64 CSS px and on screen in both orientations (L1 and L6) | 1 | e2e | both | `getSuitcaseInfo` |
| AC-11 | Device check: touch, rotation mid-game, audible device-TTS voice, visuals | 1 | device | both | |
| AC-12 | Ceiling curve: set levels at L8, L9, L11 (were L6–L8), `tracks.age2` pinned to `{1,1,2}`, `tracks.age5` start 3 / max 12, set levels may use 6 and 8 choices while single attribute / negation stay at 4 | 1 | unit | @single-orientation | |
| AC-13 | L8 attribute set: three requested items (at least one with its colour) in any order, near-colour distractor on a 6-item shelf, spoken in FR | 1 | unit | @single-orientation | |
| AC-14 | L9/L11 negation set: one negation slot accepts either other colour, the excluded colour is on the shelf and stays out, sibling colour is `busy`, L11 has 8 choices and is audio-only; a 2-request case packs 6 different items | 1 | unit | @single-orientation | |
| AC-15 | L8 journey with real taps: wrong item stays out, three items in reverse order, second request, one star per case | 1 | e2e+seed | @single-orientation | `seedSuitcaseLevel`, `getSuitcaseInfo`, `getSpokenLines` |
| AC-16 | L9 journey: the excluded colour does not pack; either other colour does | 1 | e2e+seed | @single-orientation | `seedSuitcaseLevel`, `getSuitcaseInfo` |
| AC-17 | Shelves of 6 (L8) and 8 (L11) items: every target at least 64 CSS px, on screen and not overlapping, in both orientations | 1 | e2e+seed | both | `seedSuitcaseLevel`, `getSuitcaseInfo` |
| AC-18 | L11 in French speaks a French 3-item set request and shows 8 items | 1 | e2e+seed | @single-orientation | `seedLanguageSetting`, `seedSuitcaseLevel`, `getSpokenLines` |
| AC-19 | Voice catalogue: every line id the game can speak (including all set requests, names and redirects) is enumerated with non-empty text | 1 | unit | @single-orientation | |
| AC-20 | 12 new items (pants, dress, pajamas, swimsuit, scarf, mittens, sandals, towel, toothpaste, hairbrush, pillow, car) with French article, gender and plural (`fr.many`, `fr.g`, `pair`), manifest keys `item-*` loading WebPs of at most 60 KB from `public/art/language-house/items/`; the 22 existing keys and the case art are unchanged | 1 | unit | @single-orientation | |
| AC-21 | Quantity machine (age 5 only): `count` and `list` requests with per-group `counts` and copy ids `<item>~k`; a pile completes at *q*; quantity levels never lie inside the age-2 range, age 2 stays L1–L2 nouns | 1 | unit, e2e+seed | @single-orientation | `seedSuitcaseLevel`, `getSuitcaseInfo` |
| AC-22 | Each packed copy says its French number (`picnic.number.<n>.fr`, or `suitcase.num.une.fr` for the first feminine copy), the last one the done line `suitcase.count.<item>.<n>.fr`; requests are French ("Mets trois serviettes…", pairs "deux paires de…") | 1 | unit, e2e+seed | @single-orientation | `seedSuitcaseLevel`, `getSpokenLines` |
| AC-23 | Piles: one shelf cell per distinct item, its copies share the cell's rect; a tap or a drag takes one copy; list piles hold one spare copy | 1 | unit, e2e+seed | @single-orientation | `seedSuitcaseLevel`, `getSuitcaseInfo` |
| AC-24 | Packed copies stack in one pack slot (offset per copy, up to 5) and stay inside the case | 1 | unit, e2e+seed | @single-orientation | `getSuitcaseInfo` |
| AC-25 | Layout zone: for shelves of 2–8 cells (L1, L5, L8, L10, L11, L12) every target is at least 64 CSS px, on screen, apart, and clear of the case, the plant and lamp of the Language House background and the bottom-right Bip corner, in both orientations | 1 | unit, e2e+seed | both | `seedSuitcaseLevel`, `getSuitcaseInfo` |
| AC-26 | A tap on a full pile (the spare copy) gives `enough`: "Ça suffit ! On en a assez.", nothing more is packed, the request stays, the try is counted, no star or balance is lost | 1 | unit, e2e+seed | @single-orientation | `seedSuitcaseLevel`, `getSuitcaseInfo`, `getSpokenLines` |

## Art, animation, and audio

### Pass 1 — working game

- **Art:** `suitcase-back`, `suitcase-front` and the 22 item keys (the 12 first items and their colour variants) under `public/art/items/` / `public/art/props/` (WebP since #196); the 12 T-79 items as Grokker WebPs (320×320, drawn at 150 px, at most 60 KB each) under `public/art/language-house/items/`, precached by the `art/language-house/items/*.webp` glob in `vite.config.ts`; the Language House background, the `packAndBounce` motion and `ANIM_PROFILE.suitcase` (`src/anim/sortPackMotion.ts`, made for this game), the `caseLeather` palette, HUD, Juice bursts, and the existing praise clip.
- **No characters.** Nobody is on screen; the request is a voice. A packing character from the existing cast is Pass 2 (pending decision).
- **Animation:** basic tweens only (`pressSquash`, `packAndBounce`, a wiggle, `popIn`, the case hop at the end, Juice bursts).
- **Voice** (device TTS via `AudioManager.play({ lineId, lang, text })`; no new recordings):

| lineId | lang | Text | Trigger |
|---|---|---|---|
| `suitcase.intro.fr` | fr | Faisons la valise pour le voyage ! | First request of a visit |
| `suitcase.req.<kind>.<id>.fr` | fr | Mets le chapeau dans la valise ! | Each request, hint |
| `suitcase.req.set.<setId>-attr.fr` | fr | Mets le chapeau rouge, les lunettes de soleil et la bouteille dans la valise ! | L8 request, hint |
| `suitcase.req.set.<setId>-not.fr` | fr | Mets les lunettes de soleil, la bouteille et un chapeau dans la valise, mais pas le rouge ! | L9, L11 request, hint |
| `suitcase.help.fr` | fr | Écoute ce qu'il faut ranger, puis touche le bon objet pour le mettre dans la valise. | Help pill |
| `suitcase.name.<id>.fr` | fr | Le chapeau ! | `packed` |
| `suitcase.other.<id>.fr` | fr | Oh, le ballon ! | `other` (then the request again) |
| `suitcase.req.count.<item>.<n>.fr` | fr | Mets trois serviettes dans la valise ! | L5 request, hint |
| `suitcase.req.list.<listId>.fr` | fr | Mets trois serviettes et le chapeau dans la valise ! | L7, L10, L12 request, hint |
| `picnic.number.<n>.fr` (shared, recorded) / `suitcase.num.une.fr` | fr | un, deux… / une | Each packed copy |
| `suitcase.count.<item>.<n>.fr` | fr | Trois serviettes ! / Deux paires de chaussettes ! | Last copy of a counted slot |
| `suitcase.enough.fr` | fr | Ça suffit ! On en a assez. | `enough` (then the request again) |
| `suitcase.closed.fr` | fr | La valise est prête ! En route pour le voyage ! | Full case |
| `lh.praise.0.fr` | fr | Bravo ! | Full case (star) |

Every line id above is enumerated by `src/content/voiceCatalog.ts` (also read by `scripts/tts/generate_voice.py` `collect_lines()`); the `picnic.number.*.fr` ids stay catalogued under Picnic Train and play their recorded clips. No clip exists for the other lines yet, so device fr-FR TTS speaks them (a slight voice mismatch between "une" and the recorded numbers until a later free-quota render).

### Pass 2 — polish

Only after Maor approves Pass 1: a packing character from the existing cast, a closed-case frame and latch animation, trip themes (beach, snow, picnic), the picker card art and recorded Leda clips.

## Out of scope

- Destination stories, the intro card and Bip (on hold, PR-C), sorting items by type, characters, timers.

## Open decisions for the owner

- **Open decision for the owner:** approve this spec (built under continuous-development mode before approval).
- **Open decision for the owner:** placement in the Language House picker as a third card (the world `docs/WORLDS.md` names).
- **Open decision for the owner:** no character on screen in Pass 1 (the voice asks); a packing character from the existing cast in Pass 2.
- **Open decision for the owner:** the item list and colours, all reused art, with no new drawings.
- **Open decision for the owner:** age 2 stays within one-of-two and one-of-three by touch (L1–L2); age 5 starts on two-item requests (L3), then colour, then negation.
- **Open decision for the owner:** another item is named and stays out (no "wrong" sound); one star per full case; the case "closes" with a hop rather than new closed-case art.
- **Open decision for the owner:** the Hebrew card name "מזוודת הטיול" and a placeholder card; the picker sizes its cards by the number of games (the same change as Word Train #78).

## Changelog

- `2026-12-06` — T-79 PR-A (Maor's answers D1–D6): 12 new items and their WebP art (`public/art/language-house/items/`, manifest `item-*`, precache glob); `fr.many` / `fr.g` / `pair` on the 20 countable items. Age-5 quantity: request kinds `count` and `list`, content `framesFr` and 12 curated `lists`, levels L5/L7/L10/L12 inserted (old L5–L8 move to L6, L8, L9, L11; no saved-level migration), `tracks.age5.max` 8 → 12, age 2 unchanged. Machine: per-group `counts`, copy ids `<item>~k`, event `enough`, `packed` gains `groupIndex` / `nth` / `groupDone`. Scene: piles (one cell per distinct item), stacked packed copies, spoken FR number per copy and the done line. Layout: one safe zone per orientation plus one grid fitter (`suitcaseLayout.ts`) replacing the per-count cases, clear of the plant, lamp and Bip corner. Info fields: `request` `count` / `list`, `lastEvent` `enough`, `choices[].pile` (minor, no new hooks). New ACs AC-20 to AC-26; AC-10 and AC-12 to AC-18 re-seeded to the new level numbers. Deferred to PR-B: a counting help text (`helpTextFr2`), the help-ladder check on a quantity level, and the French-only catalogue cleanup after #187. — substantive
- `2026-12-08` — merged with French-first (#187): the French-only catalogue cleanup is done. No English or Hebrew Travel Suitcase lines are catalogued or requested; the quantity levels use the French closing line `suitcase.closed.fr` and praise `lh.praise.0.fr`. Items, piles, levels and French lines are unchanged. — minor

- `2026-11-23` — Elli ceilings (approved by Maor via the team lead): L6–L8 appended (3-item attribute set at 6 items, negation set at 6, negation set audio-only at 8), `tracks.age5.max` 5 → 8 with `start` kept at 3, `tracks.age2` pinned `{1,1,2}` (unchanged). New content: `sets` (8 curated packing lists), frames `set` / `setNot` (EN/FR), `extra.setSize`. Machine: `groups` per request, kind `set`, `remainingTargets()`. `getSuitcaseInfo().request` can now be `set`; `rightIds` lists only unfilled slots. Shelf: landscape 7–8 items use four tighter columns; two extra packed-item slots. New ACs AC-12 to AC-19. No new hooks. — substantive
- `2026-11-14` — created (draft, Pass 1 built under continuous-development mode) — substantive
- 2026-12-05 — scene backgrounds replaced by image-model WebPs (approved by the owner, T-75): `language-house/bg-{landscape,portrait}.webp`; manifest keys unchanged, display code scales the art to the canvas — minor
- 2026-12-06 — landscape background framed from its bottom-left corner with a small zoom, so the potted plant at the right edge of `language-house/bg-landscape.webp` sits off-screen and never sits under the right-hand column of the 6- and 8-item grids (T-75 screenshot check); item positions unchanged — minor

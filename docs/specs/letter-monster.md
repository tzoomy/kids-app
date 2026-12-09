# `letter-monster` — Letter Monster

Status: **draft — pending owner approval**
Pass in progress: **1**

> Written by the Gemini expert under the team lead's continuous-development mode (2026-11-14): build without stopping, take reversible defaults, and list them as pending owner decisions. The idea itself is owner-approved (`docs/WORLDS.md`, Language House §4 Letter Monster, 2026-11-13). This spec and every default below still need Maor's approval; see [Open decisions for the owner](#open-decisions-for-the-owner) and `docs/PENDING-DECISIONS.md`.

> **French-first (2026-12-05, Maor via the team lead; supersedes every English / Hebrew statement below).** All kid-facing speech and on-screen text is French, for both age tracks. English is dropped for now: the round language is always `fr` (the scene passes `FRENCH_ONLY` to `nextRoundLanguage`; the parent language setting is no longer read), the skill key is `language-house.letter-monster.fr`, and the English words stay in `letter-monster.json` unused. The Hebrew narrator lines became French lines (`src/games/languageHouse/frenchLines.ts` for the fixed ones, `monsterRound.ts` for the color ask), with no clip yet (device `fr-FR` TTS): `monster.intro.fr`, `monster.askColor.<color>.fr` ("Le monstre veut quelque chose de rouge."), `monster.askLetter.fr`, `monster.askEnding.fr`, `monster.askWord.fr`, `monster.notThis.fr`, help-card text `monster.help.fr` and the fed praise `lh.praise.0.fr`. The `linesHe` block of the content file is no longer played. The parent area and the menus stay Hebrew and are outside this spec. Read every `monster.*.he` id and `he.praise.0` below as the French id above.
>
> Bip help ladder (#183): help tap 1 speaks `vo-fr-game-letter-monster-hint` (catalog `helpTextFr`), tap 2 `vo-fr-game-letter-monster-hint-2` (`helpTextFr2`), tap 3 and later the Hebrew clip `vo-he-game-letter-monster-hint`; `monster.help.fr` is the help-card text and is spoken only if that Hebrew clip is missing.

## Summary

A friendly, hungry monster sits behind the Language House counter. It asks for a food, and the child feeds it by tapping the matching food on the table. The food flies into its mouth, it munches and cheers, and the next request comes. **No failure state:** a food that does not match makes the monster shake its head gently ("hmm, not this one"), the food hops back to the table, and the same request stays until it is fed. Age 2 feeds by color; age 5 feeds by the first letter of the food's word in English or French.

## Learning goals

- **Age 2:** colors, and food words heard in the learning language.
- **Age 5:** the initial sound and letter of a word in French (letter name, then a word that starts with it). From 2026-11-23 the ceiling is kindergarten-plus: the **ending** letter of a word, then **reading a short written word** and matching it to its picture (L5–L8). Age 2 is untouched.

## World and why

- **World:** Language House (`language-house`), a third card in the Language House game picker.
- **Why:** Language House teaches words in the learning language through play; `docs/WORLDS.md` §4 Letter Monster.

## Monster (pending Maor decision)

The monster is a **simple prop**, not a new main character and not one of the approved characters: one round, fuzzy, friendly shape in the flat prop style, with two simple dot eyes and a mouth, drawn as two SVGs (`monster-closed`, `monster-open`). It has no name and does not appear outside this game. Whether to keep it, replace it with an approved character, or turn it into a character is **pending Maor**.

## Mechanic

**Scene.** The Language House look with an image-model backdrop (`letter-monster-bg-*`: warm wall, counter). The monster in the middle-top, and a row of foods on the counter under it (one row for 2–4 foods; for 5–6 foods one row in landscape, standing on the counter's top surface, and two rows of up to three in portrait). A sign next to the monster shows the request: a color dot (color levels) or the big letter (letter levels with picture support). Foods and the monster are tap targets of at least 64 CSS px.

**Foods** (reused art `public/art/foods/*.webp` and names from `animal-restaurant.json`): apple (red), banana (yellow), carrot (orange), grapes (purple), strawberry (red), broccoli (green), pear (green), orange (orange), cheese (yellow), cookie (brown), egg (white), fish (blue). Each food has its English and French word and its initial letter per language (content `foods`), for example banana B / banane B, fish F / poisson P, egg E / œuf O.

**Rounds.** Each request offers `extra.choices` foods (2 or 3 on L1–L4, 4 or 6 on L5–L8; the schema allows 2–6). Exactly one food matches the request; the others never match (different color, or a different initial / ending letter, or a different word, in the round's language). The same request is never asked twice in a row. Each food also has an `ending` letter per language (the last letter of its word, validated in the schema; French œuf ends in F, while its initial stays O). French ending rounds use only foods whose final written letter is pronounced (`frenchFinalLetterIsPronounced`): brocoli I, œuf F, pizza A, kiwi I, miel L, ananas S, maïs S (ananas and maïs are listed exceptions: their final s is pronounced; the model line elides to "d'ananas"). Silent-final words (pomme, banane, carotte, fraise, poire, orange, fromage: silent e; raisin, poisson: nasal n; biscuit: silent t) stay in the catalog for color, initial-letter and word rounds but are never asked or offered in a French ending round. The match, the distractors and the spoken model word all come from that pool; the schema validates French ending levels against it.

**Request kinds** (`extra.request`): `color`, `letter` (initial), `ending` (last letter; sign shows "…T"), `word` (reading: the written word of the food is on the sign, which widens; only words of up to 6 letters are asked, 10 of 12 in English and 7 of 12 in French; all foods can be distractors, and no distractor has the same word).

**State machine** (pure, `src/games/letterMonster/monsterMachine.ts`, no Phaser):

- Phases: `asking` (waiting for a food) and `eating` (the matched food is being eaten). **There is no failure phase.**
- Tap the matching food → event `fed` (phase `eating`); then `next` starts a new request.
- Tap another food → event `not-this-one` (phase stays `asking`, the try count rises; nothing is lost).
- Taps while `eating` → `busy`.

**Adaptive trials.** One trial per request: `itemId` = the request (`color:red`, `letter:B`, `ending:T` or `word:apple`), `firstTryCorrect` = fed on the first tap, `hinted` = the idle hint fired.

**Idle hint.** After the track's `hintDelayMs` without a tap the request is repeated; on `picture-audio` levels the matching food also wiggles once.

**Voice.** Requests in French followed by the key word, also French; on letter levels the letter name and a French model word. Every fed food is named in French ("Une banane !"), then a short French praise.

## Difficulty curve

| L | request | choices | support |
|---|---|---|---|
| 1 | color | 2 | picture-audio (color dot on the sign; the match wiggles on the hint) |
| 2 | color | 3 | picture-audio |
| 3 | first letter | 3 | picture-audio (the big letter on the sign; the match wiggles on the hint) |
| 4 | first letter | 3 | audio-only (no letter on the sign; the request is only spoken) |
| 5 | first letter | 4 | picture-audio |
| 6 | ending letter | 4 | picture-audio (sign shows "…T") |
| 7 | ending letter | 6 | audio-only |
| 8 | short-word reading | 6 | picture-audio (the written word is on the sign) |

- **Age 2:** start L1, min 1, **max 2** (color only). Pinned by a unit test: `{ start: 1, min: 1, max: 2 }`.
- **Age 5:** start L3, min 2, max **8** (was 4).
- **Adaptive rules:** engine defaults.

## Leisure

Same learning-session rules as the other learning games: taps, listening and celebrations count; nothing ever reduces the balance. `earnsLeisure: true`. A star every fed request.

## Player journey from the map

Profile → Language House building → picker → `game-picker-letter-monster` → play → HUD back → map. Handles:

- Picker: `game-picker-animal-restaurant`, `game-picker-kitchen-orchestra`, `game-picker-letter-monster`, `game-picker-close`
- HUD: `hud-back`, `hud-help`, `star-count`, `leisure-balance`
- Hooks under `?e2e=1`: `seedLetterMonsterLevel(level)`, `getLetterMonsterInfo()` (phase, request, level, language, offered foods and which one matches, tries, stars, ready, page rectangles of each food and the monster).

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | Full real-tap journey: profile → Language House → picker card → feed the monster once → back to the map | 1 | e2e | both | `getLetterMonsterInfo` |
| AC-02 | Every round has exactly one matching food; the distractors never match in the round's language; no request repeats twice in a row | 1 | unit | @single-orientation | |
| AC-03 | No failure state: the machine has only `asking` and `eating`; any tap sequence reaches `fed` | 1 | unit | @single-orientation | |
| AC-04 | Age 2 color levels: the request names the color in French (ask + color word); feeding names the food in French (speech spy) | 1 | unit, e2e+seed | @single-orientation | `seedLetterMonsterLevel`, `getSpokenLines` |
| AC-05 | Age 5 letter levels: a wrong food gives "not this one", keeps the request, never reduces stars or the balance; the right food is eaten and gives a star | 1 | unit, e2e+seed | @single-orientation | `seedLetterMonsterLevel`, `getLetterMonsterInfo` |
| AC-06 | Adaptive steps: first-tap feeds are clean, retries are not; age 2 stays within L1-L2; age 5 starts at L3 | 1 | unit | @single-orientation | |
| AC-07 | Content validates; every food has a non-empty English and French word whose first letter matches its `initial` | 1 | unit | @single-orientation | |
| AC-08 | Food and monster tap targets are at least 64 CSS px in both orientations | 1 | e2e | both | `getLetterMonsterInfo` |
| AC-09 | Device check: touch, rotation mid-game, audible device-TTS voice, visuals | 1 | device | both | |
| AC-10 | Ceiling curve: L5–L8 appended (L1–L4 unchanged), `tracks.age2` pinned `{1,1,2}`, `tracks.age5` start 3 / min 2 / max 8, schema accepts `ending` and `word` requests and 2–6 choices | 1 | unit | @single-orientation | |
| AC-11 | Ending and word rounds: every `ending` is the last letter of its word (œuf → F, initial O kept); L5–L7 and word rounds are satisfiable with exactly one match over many seeded draws in both languages (including 6-choice French E endings) | 1 | unit | @single-orientation | |
| AC-12 | Voice for ending and word requests: French lead + French line; adaptive item ids `ending:<L>` / `word:<food>` | 1 | unit | @single-orientation | |
| AC-13 | L6 ending request journey: lines spoken, wrong food keeps the request, right food earns a star | 1 | e2e+seed | @single-orientation | `seedLetterMonsterLevel`, `getLetterMonsterInfo`, `getSpokenLines` |
| AC-14 | L8 word reading journey in French: written word on the sign, six foods, word line spoken, right food earns a star | 1 | e2e+seed | @single-orientation | `seedLanguageSetting`, `seedLetterMonsterLevel`, `getLetterMonsterInfo`, `getSpokenLines` |
| AC-15 | 4 and 6 foods are at least 64 CSS px, on screen and not overlapping in both orientations | 1 | e2e+seed | both | `seedLetterMonsterLevel`, `getLetterMonsterInfo` |
| AC-16 | Voice catalogue: every line id the game can speak (colors, letters, endings, words, foods, help) is enumerated with non-empty text | 1 | unit | @single-orientation | |

## Art, animation, and audio

### Pass 1 — working game

- **Reused:** food art `public/art/foods/*` (already in the manifest; all image-model WebPs; broccoli, pizza, kiwi, honey, pineapple and corn are the ending-foods files `brocoli`, `pizza`, `kiwi`, `miel`, `ananas`, `mais`.webp, 512px; egg is the shared white `egg.webp`, matching its colour `white` shown at the food size with `setDisplaySize`, precached offline). No vector fallback: until a texture loads, a food is a plain rounded card in its colour, HUD, Juice bursts, the French praise line `lh.praise.0.fr`.
- **New art** (gemini-4-hydrogen-medium, flat prop style): `public/art/props/monster-closed.svg` and `monster-open.svg` (`prop-monster-closed`, `prop-monster-open`). Procedural fallback. Same SVG contract as the other props.
- **Animation:** basic tweens only (`pressSquash`, a fly arc from the counter into the mouth, a munch squash, a gentle head shake, a hop back, Juice bursts).
- **Voice** (device TTS via `AudioManager.play({ lineId, lang, text })`; no new recordings):

| lineId | lang | Text | Trigger |
|---|---|---|---|
| `monster.intro.fr` | fr | Le monstre a faim ! Donnons-lui à manger. | First request of a visit |
| `monster.askColor.<color>.fr` | fr | Le monstre veut quelque chose de <couleur>. | Color request |
| `monster.color.<color>.fr` | fr | e.g. Rouge ! | After the French color request (the `en` rows are no longer requested) |
| `monster.askLetter.fr` | fr | Le monstre veut quelque chose qui commence par cette lettre. | Letter request |
| `monster.letter.<L>.<lang>` | en / fr | e.g. B... like banana! / B... comme banane ! | After the French letter request |
| `monster.askEnding.fr` | fr | Le monstre veut quelque chose qui finit par cette lettre. | Ending request |
| `monster.ending.<L>.<lang>` | en / fr | e.g. T... at the end of carrot! / T... à la fin de biscuit ! | After the French ending request |
| `monster.askWord.fr` | fr | Le monstre veut le mot... | Word-reading request |
| `monster.word.<food>.<lang>` | en / fr | e.g. apple! / pomme ! | After the French word request |
| `monster.help.fr` | fr | Le monstre demande à manger : une couleur, la première lettre, la dernière lettre ou un mot écrit. Écoute et choisis le bon aliment. Tu peux toucher le monstre pour réécouter. | Help pill |
| `monster.food.<food>.<lang>` | en / fr | e.g. A banana! / Une banane ! | Each fed food |
| `monster.notThis.fr` | fr | Hmm, pas celui-là. On réessaie ? | A non-matching food |
| `lh.praise.0.fr` | fr | Bravo ! | Each fed request |

### Pass 2 — polish

Only after Maor approves Pass 1: a decision on the monster (keep, replace with an approved character, or make it a character), polished art and munch animation, the picker card art and recorded Leda clips.

## Out of scope

- Shapes (age 2 feeds by color only in Pass 1), letter tracing, drag to feed, more foods (17 foods since 2026-12-05), sentences, spelling.

## Open decisions for the owner

- **Open decision for the owner:** approve this spec (built under continuous-development mode before approval).
- **Open decision for the owner:** the monster is a simple unnamed prop (not a character); keep it, replace it with an approved character, or make it a character.
- **Open decision for the owner:** age 2 feeds by color only in Pass 1 (shapes later).
- **Open decision for the owner:** letter requests use the initial letter of the food's word in the round's language (French œuf counts as O).
- **Open decision for the owner:** a non-matching food gets a gentle "not this one" and the request stays; it is a non-clean adaptive trial.
- **Open decision for the owner:** Letter Monster is a third card in the Language House picker; Hebrew card name "מפלצת האותיות".

## Changelog

- `2026-11-23` — Elli ceilings (approved by Maor via the team lead): L5–L8 appended (initial letter ×4, ending letter ×4, ending letter ×6 audio-only, short-word reading ×6), `tracks.age5.max` 4 → 8 (start 3, min 2 kept), `tracks.age2` pinned `{1,1,2}` (unchanged). Content: `foods[].ending`, `linesHe.askEnding` / `askWord`, `endingFrames`; `extra.request` also `ending` | `word`; `extra.choices` 2–6. The sign shows "…T" for endings and a wider board with the written word for reading; foods lay out in one row (≤4) or two rows (5–6). `getLetterMonsterInfo().request` can be `{ kind: 'ending', letter }` or `{ kind: 'word', foodId, word }`. New ACs AC-10 to AC-16. No new hooks. — substantive
- `2026-11-14` — created (draft, Pass 1 built under continuous-development mode) — substantive
- `2026-11-24` — voice-text hygiene: `monster.askLetter.he` is now a complete sentence, `המפלצת רוצה משהו שמתחיל באות הזו.` (was a trailing `ב...`); the letter model line follows as before — minor
- `2026-11-24` — voice-text hygiene: `monster.askEnding.he` is now a complete sentence matching `askLetter`, `המפלצת רוצה משהו שמסתיים באות הזו.` (was a trailing `ב...`) — minor
- `2026-12-05` — French ending rounds (lead default, Maor may override): only foods whose final written letter is pronounced are eligible in French (match, distractors, model word, schema check). Five foods added: pizza, kiwi, honey (miel), yogurt (yaourt), corn (maïs); vector placeholder art. `elideFrenchDe` no longer elides before a y + vowel ("de yaourt"). — minor
- `2026-12-05` — Ending-foods art (#187): the seven pronounced-final foods (brocoli, œuf, pizza, kiwi, miel, ananas, maïs) show image-model WebPs (œuf: the shared white `egg.webp` from #201, because egg is the only `white` food and the ending-foods egg art is brown); the `drawFoodIcon` vector fallback is gone from Letter Monster (plain colour card until the texture loads) and broccoli uses `brocoli.webp`. `yogurt` (yaourt) is swapped for `pineapple` (ananas, yellow, he אננס, initial A, ending S in French): French T has no ending model word any more, S uses ananas ("S... à la fin d'ananas !"). — minor
- 2026-12-09 — scene background is an image-model WebP (`art/scenes/letter-monster/bg-*.webp`); counter line unchanged — minor
- `2026-12-09` — Fold layout: in landscape the foods stand on the counter's top surface of `bg-landscape.webp` (food bottom at 0.655 of the height, coaster no taller than the surface; was `foodY` 0.74h / rows 0.66h on the front panel), 5–6 foods share one row, and on short canvases the monster is lifted so it stays clear of the foods' tap boxes (y = min(295, …)); portrait unchanged — minor

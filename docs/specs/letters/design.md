# Letters world — design proposal ("Letter Treehouse")

Status: **draft — pending owner approval**

Written 2026-12-04 (docs-only; no code, art or audio in this PR). Direction from Maor: **Hebrew letters first**; English and French are added later only if he so decides, on the **same engine**, with the letter set and the voice pack as data. Adaptive, no timer, no fail sound, no on-screen reading needed for the younger child. Revised the same day to apply Gemini's review of PR #170 (comment 7412149947).

Policy notes that apply to everything below:
- **No new automated tests for now** (Maor's standing rule). Level data is verified by adding rows to existing tables only; the plan below has no test lane. Once Maor approves this proposal, each game still gets its own `docs/specs/<game-id>.md` (copied from `docs/specs/TEMPLATE.md`, per `docs/PROCESS.md`) before code. Those per-game specs should state the 64 CSS px minimum tap target, leisure accrual (`earnsLeisure: true`; mistakes never reduce the balance), and, when they set `Pass in progress: 1`, they will still need `check:ac` coverage.
- **No paid APIs, accounts or spending.** Any paid TTS or image tool needs Maor's approval first. Free Gemini TTS (flash-tts, voice Leda) is already approved for voice lines.
- **Children are never named in the repo**: "the younger child (2.5)" and "the older child (5)". Track A = younger child, Track B = older child. No game uses a child's name; see the open question about an optional on-device name word.
- All art is image-model generated (Gemini or Grok), never SVG or code-drawn.

## 1. Summary

A new world, **Letter Treehouse**, holds three small Hebrew-letter games, each a station on the world's trail and each one adaptive ladder with an age-2 track and an age-5 track:

| Game id | Mechanic | Teaches |
|---|---|---|
| `letter-doors` | Every letter lives behind a door in the treehouse; open it to meet the letter, find the letter, match sounds and first letters | letter names and shapes, letter sounds, first/last letter of a word, final forms |
| `letter-trace` | Trace a big letter with a finger; a star shows the way | letter shape and stroke feel |
| `word-workshop` | Wooden tiles on a workbench: match, build and read words, with nikud syllables | visual letter match, first letter, building 2–4 letter words, syllables with nikud, reading |

A friendly helper character, an **owl** (new original character, no name yet), gives the Hebrew help. Tapping her repeats the request (the "tap the helper for help" rule, `src/content/gameHints.ts`).

**World name proposals** (the child sees the Hebrew):
1. **בית העץ של האותיות** (Letter Treehouse) — recommended; a place with a door per letter.
2. **עיר האותיות** (Letter Town).

**Open decision for the owner:** pick the name (or give another). The pastel/visual theme is not yet approved: proposed warm treehouse with leaf-green and honey-yellow, to look different from Sparkle Shop (pink/purple).

Relation to Language House: Letter Monster and Word Train (English/French, Latin letters) stay as they are for now. This world's engine is data-driven (`LetterSet` + VO pack), so an EN/FR pack could be added later without a new engine — but that would **duplicate** first/last-letter, reading and word-building across two worlds. **Open decision for the owner:** Letter Treehouse stays Hebrew-only, or it later replaces or absorbs those Language House games. See §9.

Every play session is a finite **3–5 minute** arc (untimed: there is still no clock on screen), in the same spirit as the Math world. Leisure accrual is stated in the later per-game specs.

## 2. Who plays and what they know

| | Track A: younger child (2.5) | Track B: older child (5) |
|---|---|---|
| Knows | recognises some letters; understands Hebrew and French | letters and many sounds; kindergarten level |
| Starts at | find a letter among 2–3, hear its name, trace big, match a letter card to the matching letter tile by **shape** | first letter with look-alike distractors, building 2–3 letter words |
| Reaches | the first letter groups by name/sound, first letter of a picture word (no look-alikes), big-letter tracing, a visual letter match | final forms, nikud syllables, building and reading 2–4 letter words, a two-word phrase |
| Never | look-alike first-letter drills, reading words, a timer, a score on screen | a fail sound |

Age is the default track; ability is tracked per game (the adaptive engine stores a level per game, per profile, per language). The language of a round is the letter set in use: `he` now.

## 3. How it fits the engine (what is reused, what is new)

Same architecture as the Math world (`docs/specs/math/design.md` §3): a **round plugin host** (a generic scene that loads a plugin per level from `adaptive.levels[i].extra.kind`; pure `buildRound` and `judge`, thin Phaser view) built once and shared by both worlds. The Math lane builds it first; Letters is its second consumer, so Letters engine work starts after the kit merges.

| Reused as is | Where |
|---|---|
| Adaptive engine (levels, up/down rules, Leitner scheduler, per-profile persistence) | `src/core/adaptive/`, `docs/adaptive-engine.md` |
| World + game registry, station trail with stars, picker cards | `worlds.json`, `WORLD_GAMES` in `pickerModel.ts` |
| WebP slot registry (`delivered` list, placeholder when missing) | `memoryAssets.json` pattern |
| Existing word pictures already delivered in the Memory world (`public/art/memory/`) | see §7; 31 of the planned words reuse Memory art |
| Rules of Letter Monster (initial letter, ending letter, word reading) and Word Train (letter tiles into ghost slots, distractor letters, word-bank levels) | `monsterMachine.ts`, `wordTrainRound.ts`, `docs/specs/letter-monster.md`, `word-train.md` |
| Buttons, chrome kit, helper tap = hint, replay button, speaker bob | `makeButton`, `chromeKit.ts`, `gameHints.ts`, `gameReplayButton.ts` |
| Voice pipeline | `scripts/tts/generate_voice.py`, `audio-manifest.json`, `voice-lines-he.json` |

New engine work specific to Letters:

| New piece | What it is |
|---|---|
| **LetterSet data** | `src/content/letter-sets/he.json` (and later `en.json` / `fr.json` only if Maor chooses that path): letters (`id`, glyph, name clip, sound clip, `group` of 4, `looksLike` ids), final-form map, vowel marks, words (tiles, picture id, first/last letter, clip), direction `rtl`. Plugins read it; nothing is hard-coded to a script. This replaces the a-z assumptions of Letter Monster and Word Train for the new games only. |
| **Tile layout without BiDi** | Hebrew sentences never render on the canvas (`docs/ARCHITECTURE.md`). A written word is a row of single-glyph tiles placed right to left by code; a nikud letter (e.g. בָּ) is one glyph cluster in one tile. No bidirectional text object is ever created. |
| **Trace input** | Pointer path vs stroke waypoints, with an assist that completes the stroke when most of it is covered (never a failure). Stroke data is 27 polylines (22 letters + 5 finals) authored as JSON from the font outlines. |
| **Letter pool scheduler** | Letters are introduced in groups of 4 (22 letters = 6 groups, 2 in the last). The pool opens the next group when the current group reaches the Leitner "mastered" box, so level and pool grow independently. |
| **Item kinds (plugins)** | `meet`, `find-letter`, `find-sound`, `first-letter`, `last-letter`, `final-form`, `hunt`, `sort-by-first`, `trace`, `match-shape`, `match-first`, `build`, `syllable`, `read-pick`, `read-phrase`. |

**Open decision for the owner:** big letters and nikud marks are font text (Noto Sans Hebrew, free OFL, already used in the Memory world; to be checked for nikud rendering, with any other free OFL Hebrew font as fallback), not art, because an image model cannot be trusted to draw an exact letter. Everything with a picture on it is image-model art. Stroke guides are typography over the trace board, not drawn letter-art. OK to treat font glyphs and stroke guides as typography, not art?

## 4. Games and levels

Each table is the `adaptive.levels[]` list of that game. Adaptive engine defaults apply (`upCleanStreak` 3, `downMisses` 2 in 3, 3 trials per round, at most one level change per round). Age 2: level changes only between rounds, no speed scoring. A wrong tap is a gentle wobble, a reused Hebrew retry line (`he.retry.*`) and the same request again; never a harsh error SFX or a lost star. Hint ladder: younger child "demonstrate after 6 s", older child "repeat, then demonstrate after 8 s"; the owl points last. Distractors prefer look-alikes only from level 6 on (ב/כ, ד/ר, ח/ה/ת, ו/ז/ן, ע/צ).

### 4.1 `letter-doors` — age 2: start 2, min 1, max 5; age 5: start 6, min 5, max 12

Track A **caps at L5**, below look-alike first-letter matching (L6) and the letter hunt (L7). Those levels are Track B only.

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | **Meet**: tap any door of the open group (4 letters); the owl says name, sound and a word ("ב, בֶּ, בובה"). No wrong answer | baseline | A |
| 2 | Find the letter by its name, 2 doors, far shapes | new task | A |
| 3 | Find by name, 3 doors, pool grows (next group when mastered) | choices | A |
| 4 | Find by **sound** (the owl says "בֶּ") among 3 | new task | A |
| 5 | **First letter** of a picture word, 2 letters, picture + audio (no look-alikes) | new task | A |
| 6 | First letter, 3 letters with look-alikes | distractors | B |
| 7 | **Letter hunt**: letters hidden in the treehouse scene, tap the named one | layout | B |
| 8 | **Last letter** of a picture word, 3 letters | new task | B |
| 9 | **Final forms**: match ך ם ן ף ץ to the regular twin, then hear the sound (4 choices) | new letters | B |
| 10 | First letter, audio-only (no picture), 4 letters | support | B |
| 11 | **Missing letter** in a picture word (first, then middle tile), 4 choices | new task | B |
| 12 | **Sort**: send 6 pictures through 3 doors by first letter | new task | B |

### 4.2 `letter-trace` — age 2: start 1, min 1, max 3; age 5: start 4, min 3, max 8

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | Big letter with a ghost outline; a star travels the stroke; wide tolerance; assist completes the stroke | baseline | A |
| 2 | Ghost outline, no travelling star | support | A |
| 3 | Ghost outline, tight tolerance, stroke start dot only | tolerance | A |
| 4 | Trace the letter the owl names (faint ghost) | support | B |
| 5 | Trace by sound, start dot only | support | B |
| 6 | Final forms (ך ם ן ף ץ) | new letters | B |
| 7 | A syllable: letter, then trace the nikud mark as a dot or stroke | new task | B |
| 8 | Trace two letters into two slots to write a 2-letter word from its picture | new task | B |

Stroke order and direction are soft (the star shows the usual one) and never judged for the younger child.

### 4.3 `word-workshop` — age 2: start 1, min 1, max 2; age 5: start 3, min 2, max 13

Track A starts on a **visual letter / picture-match** (shape only, no phoneme), then one first-letter step. First-letter phonemic matching with 3 tiles, and everything after, is Track B.

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | **Visual match:** a card that shows a big letter is dropped onto the matching letter tile (2 tiles). Shape only; the owl does not ask for a sound | baseline | A |
| 2 | First letter of a picture word, 2 tiles | new task | A |
| 3 | First letter, 3 tiles | choices | B start |
| 4 | **Build a 2-letter word** (דג, שן) from its picture; ghost letters in the slots | new task | B |
| 5 | Build a 3-letter word (קוף, ירח), ghost letters, 1 distractor tile | length | B |
| 6 | Build a 3-letter word, no ghost, 2 distractors | support | B |
| 7 | **Syllables**: a consonant tile + vowel tile (קָמָץ/פַּתָּח) says "בָּ"; hear and pick | new task | B |
| 8 | Five vowel sounds (a, e, i, o, u) with **6 consonants** (6 × 5 = 30 syllables); build the syllable from audio | new task | B |
| 9 | Build a 2-syllable word from syllable tiles (אַבָּא, אִמָּא) | combine | B |
| 10 | **Read** a 2–3 letter word with nikud, pick the picture of 2 | new task | B |
| 11 | Read with nikud, 3 pictures with near-miss words (כלב / כבל) | distractors | B |
| 12 | Read common 2–3 letter words **without** nikud | support | B |
| 13 | Read a 2-word mini phrase (**אבא בא**) and pick the matching scene (`scene-aba-ba`) | new task | B |

Totals: **33 levels** across 3 games (younger child reaches 10 of them: doors 5 + trace 3 + workshop 2; older child reaches all 33). **Open decision for the owner:** one quick sketch per *screen layout* (12: meet door, find doors, picture + letter doors, hunt scene, sort doors, trace board, visual letter match, tile bench first-letter, build, syllable, read-and-pick, phrase scene) instead of per level (33)? Recommended: per layout; Maor's gate before a game's config merges.

## 5. Item pools and adaptivity

- **Items** are letters (`letters.he.<id>`) and words (`words.he.<id>`), tracked per language so the Leitner scheduler retries a missed letter in the same session and reviews it next day. A level drop serves a known item first.
- Letter pool: **6 groups of 4 (2 in the last)** , opened in an order that mixes visually distinct letters (proposal: א ב ד מ / ל ש ה נ / ת י ר ס / ח כ ע ו / ג פ ק ט / ז צ). The older child starts with the first three groups open; the younger child starts with group 1. Final forms open after the pool is complete.
- Names and sounds are taught as the Hebrew names (אלף, בית …) plus the consonant sound; ב/כ/פ use their hard sound first.
- Nikud starts with kamatz/patach (a), then tzere/segol (e), chirik (i), cholam (o), shuruk/kubutz (u).
- Words: only picturable nouns, 2–4 letters in the build/read games; the word bank is in §7. L11 uses the near-miss pair כלב / **כבל** (both in the bank). L13 uses the phrase **אבא בא** with its own scene art and clip.
- No parent setup needed. The parent's overall difficulty preference (`startingLevel`) still lifts started games (`liftStartedSkills`: raise only). The **French boost does not apply** to Hebrew letter skills (it only lifts French-language skills).
- English and French later are **not assumed**. If Maor chooses to add them on this engine, that is a new `LetterSet` file and clip pack with no engine change (Latin sets use `dir: ltr`, uppercase/lowercase pairs in `looksLike`). Nikud and final-form kinds simply would not appear in those sets' ladders. That path would overlap Letter Monster and Word Train; the owner question in §9 must be answered first. Word Train's recorded English clips are load/name carriers, not a letter-name or sound pack, and that spec still treats recorded English word clips as Pass 2 — they are **not** reused here.

## 6. Voice (primary: Hebrew)

Pipeline = the existing `generate_voice.py` (Gemini flash-tts, Leda, free tier; the script defaults `--max-requests 8` under the ~10 requests/day free-tier cap) feeding `audio-manifest.json`; new lines would go into `scripts/tts/game-lines.json`. That file already lists 2,294 lines, and `src/content/audio-manifest.json` has 299 recorded clips. A full letters launch of ~167 new clips plus a full math launch of ~174 would be about 341 new clips on top of that queue. Single letters, sounds and nikud syllables are the risky part for TTS (the text is sent pointed, with nikud), and **every new clip would be listened to** by the Gemini review lane before it ships (`verified-splits.json` for bad cuts). Device Hebrew voices are unreliable on tablets, which is why a first recorded wave of names and sounds is the priority *if* recording is approved.

**Open decision for the owner (pending Maor's decision; he has not chosen device TTS):** the following **Pass 1 / Pass 2** plan is a **proposal** only. It is not decided.

- **Pass 1 (proposal):** games ship with **device TTS** plus any already-recorded Hebrew guidance (`he.praise.*`, `he.retry.*`). A game's config may merge without new clips.
- **Pass 2, wave 1 (proposal):** **22 letter names + 22 letter sounds** (44 clips), first, because tablet Hebrew voices are unreliable for isolated letters.
- **Pass 2, wave 2 (proposal):** the 54 word clips, the helper lines, and the phrase `אבא בא`. The **30 launch syllables** (6 consonants × 5 vowels, matching L8) may be deferred to a later wave; a later expansion to 10 × 5 = 50 is optional and not in the launch budget.

The full wish list, for when recorded clips are approved, is:

| Pack | Content | Clips |
|---|---|---|
| Letter names | 22 letters + 5 final forms ("כף סופית") | 27 |
| Letter sounds | 22 consonant sounds + 3 alternates (ב/כ/פ soft) | 25 |
| Words | first-letter words, final-form words, build/read words, and the near-miss **כבל** | 54 |
| Phrase | `אבא בא` | 1 |
| Syllables (launch) | 6 consonants × 5 vowels (matches L8); 10 × 5 = 50 is a later expansion, deferred if needed | 30 |
| Helper lines | one intro per level kind, the five-rung hint ladder, carriers ("איפה האות", "איזו אות מתחילה את המילה", "בואי נבנה מילה") | ~30 |
| **Hebrew wish-list total** | existing `he.praise.*` and `he.retry.*` are reused | **~167 new clips** at launch (50-syllable expansion would add 20 more) |
| French / English pack (later, each, only if Maor chooses that path) | letter names 26, sounds 26, ~40 words, ~10 helper lines. Word Train English word clips are **not** assumed reusable | ~100 each |

## 7. Art (image model only)

All slots are WebP, about 512 px on the long side, at most 60 KB, with transparent backgrounds except backgrounds, cards and the phrase scene. Files live in `public/art/letters/<id>.webp`, are precached, and are switched on through `src/content/lettersAssets.json` (`delivered`), as the Memory world does; an undelivered slot draws a plain placeholder. Word pictures that already exist in `public/art/memory/` are reused by id (no copy) and are not slots. Labels below match `src/content/memory-pairs.json` (so `memory-chicken` is **תרנגולת**, and umbrella is **מטרייה**), with one exception: Letters reuses `memory-rocket` under the word **טיל**. That overrides the Memory label **חללית**, which starts with ח, not ט. The reuse list was audited against `memoryAssets.json` `delivered` for this draft; a pending Memory slot would count as new before the art lane starts. Parents are drawn as generic figures, not family portraits.

| Group | Slot ids | Count |
|---|---|---|
| Backgrounds | `treehouse-bg`, `door-closed`, `door-open`, `trace-board` | 4 |
| Owl helper | `owl-idle`, `owl-happy`, `owl-think`, `owl-point` | 4 |
| Tiles | `tile-base`, `tile-vowel`, `tile-slot` | 3 |
| Trace | `trace-star` | 1 |
| Phrase scene (L13) | `scene-aba-ba` | 1 |
| Picker cards and map | `card-letter-doors`, `card-letter-trace`, `card-word-workshop`, `world-building-letters` | 4 |
| New word pictures | the 23 words marked **new** below (13 first-letter + 5 final-form + 4 build/read + **כבל**) | 23 |
| **Total** | | **40** |

Word bank — first-letter words (two per letter). "memory-x" means the delivered Memory picture is reused:

| Letter | Word 1 | Art | Word 2 | Art |
|---|---|---|---|---|
| א | אריה | memory-lion | ארנב | memory-rabbit |
| ב | בובה | memory-doll | ביצה | memory-egg |
| ג | גזר | memory-carrot | גשם | memory-rain |
| ד | דג | memory-fish | דבורה | memory-bee |
| ה | הר | **new** | הליקופטר | **new** |
| ו | ורד | **new** | וילון | **new** |
| ז | זברה | **new** | זנב | **new** |
| ח | חתול | memory-cat | חלב | memory-milk |
| ט | טיל | memory-rocket | טלפון | **new** |
| י | ירח | memory-moon | יונה | **new** |
| כ | כלב | memory-dog | כתר | memory-crown |
| ל | לב | **new** | לימון | **new** |
| מ | מפתח | memory-key | מטרייה | memory-umbrella |
| נ | נעל | memory-shoe | נסיכה | memory-princess |
| ס | ספינה | memory-ship | סוס | **new** |
| ע | עיפרון | memory-pencil | עוגן | memory-anchor |
| פ | פרפר | memory-butterfly | פיל | memory-elephant |
| צ | צב | memory-turtle | צפרדע | memory-frog |
| ק | קוף | memory-monkey | קשת | **new** |
| ר | רכבת | memory-train | רגל | memory-foot |
| ש | שרביט | memory-magic-wand | שמש | **new** |
| ת | תרנגולת | memory-chicken | תינוק | memory-baby |

That is **13 new** first-letter pictures and **31 reused** Memory faces (22 letters × 2 = 44 first-letter words). Add 5 words for final forms (מלך ך, לחם ם, גן ן, כף ף, עץ ץ), 4 for build/read (אבא, אמא, ספר, שן), and the L11 near-miss **כבל**, all **new**: 13 + 5 + 4 + 1 = **23 new word pictures**. Plus the L13 scene `scene-aba-ba`. (שרביט is stored as `memory-magic-wand`, Hebrew label "שרביט קסמים" in `memory-pairs.json`; the short name is fine on the tile. `memory-rocket` is used as **טיל** here, overriding the Memory label **חללית**.) The image-model quota is the bottleneck (the Memory art arrived over several quota windows); order: owl and tiles, doors, the 13 first-letter words, then the rest, then the phrase scene.

## 8. Execution plan

| Lane | Work | Model / effort | Parallel with |
|---|---|---|---|
| **L-E0 shared kit** | The round plugin host (Math lane M-E1); Letters waits for it | Claude Code Opus, high | — |
| **L-E1 letter engine** | `LetterSet` loader, tile layout (RTL, no BiDi), letter pool scheduler, `meet`, `find-*`, `first/last-letter`, `final-form`, `hunt`, `sort-by-first` | Claude Code Opus, high | art, VO, sketches |
| **L-E2 trace + build** | Trace input and stroke data, `trace`, `match-shape`, `match-first`, `build`, `syllable`, `read-pick`, `read-phrase` | Claude Code Opus, high; after L-E1 starts | L-E1 tail |
| **L-C configs** | One PR per game: ladder JSON, `he.json` letter set, `worlds.json`, `WORLD_GAMES` entry, Hebrew label, picker card, `lettersAssets.json`; extra rows in existing sim tables only | Claude Code Sonnet, medium | next game's engine work |
| **L-A art** | 40 slots, then `delivered` updates | Gemini or Grok image model | everything |
| **L-V voice** | Per the Pass 1 / Pass 2 **proposal** in §6, if Maor approves it | Gemini flash-tts (free tier) + Gemini listening review | everything |
| **L-R review** | Screenshots at 1280×800 and 800×1280, cross-review per PR | Gemini | after each PR |

Order and gates:
1. Maor approves this proposal and the world name, and decides the VO Pass 1 / Pass 2 question in §6 and the Hebrew-only vs absorb question in §9.
2. Gemini makes one quick sketch per layout (§4); **Maor approves each sketch before that layout's config merges.**
3. Math's kit merges first. Pilot game: `letter-doors` (Track A stops at L5); then `word-workshop` L1–L6, `letter-trace`, then syllables and reading.
4. Art runs from day one. A game's config may merge when its art and sketch approval are in (placeholders keep PRs buildable). **New clips are not a merge gate**; missing lines use whatever Pass 1 fallback Maor has approved.
5. Per PR: CI selects the world's e2e only (docs-only PRs select none); Gemini reviews; the team lead merges.
6. English and French packs are not scheduled until Maor answers §9 question 6.

Rough size: L-E1 L, L-E2 L, each config PR S-M, art 40 slots over several quota windows, voice according to the approved pass plan.

## 9. Open questions for Maor

1. World name: בית העץ של האותיות (recommended) or עיר האותיות? Is a treehouse theme OK?
2. Font glyphs, nikud and stroke guides as typography, not art (§3)?
3. One sketch per layout (12) or per level (33)?
4. An optional name word typed by the parent in the profile and kept only on the device (letters shown as tiles, no clip), or no name features at all? Nothing about the girls' names ever goes into the repo.
5. Letter order and the 4-letter groups of §5 — OK, or should the older child's known letters come from you?
6. **Letter Treehouse stays Hebrew-only, or it later replaces or absorbs Letter Monster and Word Train?** Shipping later EN/FR `LetterSet` packs while leaving those games unchanged would duplicate first/last-letter, reading and word-building across two worlds. (If it stays Hebrew-only, the "after Hebrew has been played" vs "in parallel" timing question does not arise.)
7. **VO Pass 1 / Pass 2 (§6) is a proposal only, pending Maor's decision.** He has not chosen device TTS. Ship Pass 1 on device TTS plus reused clips, then record Wave 1 (22 letter names + 22 sounds) and Wave 2 (words, helper lines, phrase; syllables deferred if needed)? Or record a different first wave?

## Changelog

- 2026-12-04 — first draft (docs-only).
- 2026-12-04 — apply Gemini's PR #170 re-review (comment 7412556279): ט row uses טיל with `memory-rocket` (Letters overrides the Memory label חללית); art counts unchanged; 54 word clips; VO totals ~167 / ~341; meet/build examples use bank words (בובה, דג, שן); layout count is 12.
- 2026-12-04 — apply Gemini's PR #170 review (comment 7412149947): VO Pass 1 / Pass 2 marked as a proposal pending Maor's decision, merge gate on clips removed, syllable budget aligned to L8 (6 × 5 = 30), Word Train English clips not assumed reusable; Track A word-workshop starts on visual shape-match and letter-doors caps at L5; L11 adds כבל and L13 adds the אבא בא scene and clip; owner question on Hebrew-only vs absorbing Letter Monster / Word Train; letter groups "2 in the last"; more Memory reuse (egg, princess, pencil, anchor, magic-wand, baby) and labels aligned to `memory-pairs.json`; French boost does not apply to Hebrew letter skills; 40 art slots.

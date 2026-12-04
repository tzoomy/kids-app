# Letters world — design proposal ("Letter Treehouse")

Status: **draft — pending owner approval**

Written 2026-12-04 (docs-only; no code, art or audio in this PR). Direction from Maor: **Hebrew letters first**; English and French are added later on the **same engine**, with the letter set and the voice pack as data. Adaptive, no timer, no fail sound, no on-screen reading needed for the younger child.

Policy notes that apply to everything below:
- **No new automated tests for now** (Maor's standing rule). Level data is verified by adding rows to existing tables only; the plan below has no test lane. Once Maor approves this proposal, each game still gets its own `docs/specs/<game-id>.md` (docs/PROCESS.md) before code.
- **No paid APIs, accounts or spending.** Any paid TTS or image tool needs Maor's approval first. Free Gemini TTS (flash-tts, voice Leda) is already approved for voice lines.
- **Children are never named in the repo**: "the younger child (2.5)" and "the older child (5)". Track A = younger child, Track B = older child. No game uses a child's name; see the open question about an optional on-device name word.
- All art is image-model generated (Gemini or Grok), never SVG or code-drawn.

## 1. Summary

A new world, **Letter Treehouse**, holds three small Hebrew-letter games, each a station on the world's trail and each one adaptive ladder with an age-2 track and an age-5 track:

| Game id | Mechanic | Teaches |
|---|---|---|
| `letter-doors` | Every letter lives behind a door in the treehouse; open it to meet the letter, find the letter, match sounds and first letters | letter names and shapes, letter sounds, first/last letter of a word, final forms |
| `letter-trace` | Trace a big letter with a finger; a star shows the way | letter shape and stroke feel |
| `word-workshop` | Wooden tiles on a workbench: match, build and read words, with nikud syllables | first letter, building 2-4 letter words, syllables with nikud, reading |

A friendly helper character, an **owl** (new original character, no name yet), gives the Hebrew help. Tapping her repeats the request (the "tap the helper for help" rule, `src/content/gameHints.ts`).

**World name proposals** (the child sees the Hebrew):
1. **בית העץ של האותיות** (Letter Treehouse) — recommended; a place with a door per letter.
2. **עיר האותיות** (Letter Town).

**Open decision for the owner:** pick the name (or give another). The pastel/visual theme is not yet approved: proposed warm treehouse with leaf-green and honey-yellow, to look different from Sparkle Shop (pink/purple).

Relation to Language House: Letter Monster and Word Train (English/French, Latin letters) stay as they are. Letters world shares their *rules*, not their code (both are pinned to a-z).

## 2. Who plays and what they know

| | Track A: younger child (2.5) | Track B: older child (5) |
|---|---|---|
| Knows | recognises some letters; understands Hebrew and French | letters and many sounds; kindergarten level |
| Starts at | find a letter among 2-3, hear its name, trace big | first letter with look-alike distractors, building 2-3 letter words |
| Reaches | ~10-12 letters by name/sound, first letter of a picture word, big-letter tracing | final forms, nikud syllables, building and reading 2-4 letter words |
| Never | reading words, a timer, a score on screen | a fail sound |

Age is the default track; ability is tracked per game (the adaptive engine stores a level per game, per profile, per language). The language of a round is the letter set in use: `he` now.

## 3. How it fits the engine (what is reused, what is new)

Same architecture as the Math world (`docs/specs/math/design.md` §3): a **round plugin host** (a generic scene that loads a plugin per level from `adaptive.levels[i].extra.kind`; pure `buildRound` and `judge`, thin Phaser view) built once and shared by both worlds. The Math lane builds it first; Letters is its second consumer, so Letters engine work starts after the kit merges.

| Reused as is | Where |
|---|---|
| Adaptive engine (levels, up/down rules, Leitner scheduler, per-profile persistence) | `src/core/adaptive/`, `docs/adaptive-engine.md` |
| World + game registry, station trail with stars, picker cards | `worlds.json`, `WORLD_GAMES` in `pickerModel.ts` |
| WebP slot registry (`delivered` list, placeholder when missing) | `memoryAssets.json` pattern |
| Existing word pictures: 25 of the planned 53 words already have WebP art in the Memory world (`public/art/memory/`) | see §7 |
| Rules of Letter Monster (initial letter, ending letter, word reading) and Word Train (letter tiles into ghost slots, distractor letters, word-bank levels) | `monsterMachine.ts`, `wordTrainRound.ts`, `docs/specs/letter-monster.md`, `word-train.md` |
| Buttons, chrome kit, helper tap = hint, replay button, speaker bob | `makeButton`, `chromeKit.ts`, `gameHints.ts`, `gameReplayButton.ts` |
| Voice pipeline | `scripts/tts/generate_voice.py`, `audio-manifest.json`, `voice-lines-he.json` |

New engine work specific to Letters:

| New piece | What it is |
|---|---|
| **LetterSet data** | `src/content/letter-sets/he.json` (later `en.json`, `fr.json`): letters (`id`, glyph, name clip, sound clip, `group` of 4, `looksLike` ids), final-form map, vowel marks, words (tiles, picture id, first/last letter, clip), direction `rtl`. Plugins read it; nothing is hard-coded to a script. This replaces the a-z assumptions of Letter Monster and Word Train for the new games only. |
| **Tile layout without BiDi** | Hebrew sentences never render on the canvas (`docs/ARCHITECTURE.md`). A written word is a row of single-glyph tiles placed right to left by code; a nikud letter (e.g. בָּ) is one glyph cluster in one tile. No bidirectional text object is ever created. |
| **Trace input** | Pointer path vs stroke waypoints, with an assist that completes the stroke when most of it is covered (never a failure). Stroke data is 27 polylines (22 letters + 5 finals) authored as JSON from the font outlines. |
| **Letter pool scheduler** | Letters are introduced in groups of 4 (22 letters = 6 groups). The pool opens the next group when the current group reaches the Leitner "mastered" box, so level and pool grow independently. |
| **Item kinds (plugins)** | `meet`, `find-letter`, `find-sound`, `first-letter`, `last-letter`, `final-form`, `hunt`, `sort-by-first`, `trace`, `match-first`, `build`, `syllable`, `read-pick`. |

**Open decision for the owner:** big letters and nikud marks are font text (Noto Sans Hebrew, free OFL, already used in the Memory world; to be checked for nikud rendering, with any other free OFL Hebrew font as fallback), not art, because an image model cannot be trusted to draw an exact letter. Everything with a picture on it is image-model art. OK to treat font glyphs and stroke guides as typography, not art?

## 4. Games and levels

Each table is the `adaptive.levels[]` list of that game. Adaptive engine defaults apply (`upCleanStreak` 3, `downMisses` 2 in 3, 3 trials per round, at most one level change per round). Age 2: level changes only between rounds, no speed scoring. A wrong tap is a gentle wobble, a reused Hebrew retry line (`he.retry.*`) and the same request again; no sound, no lost star. Hint ladder: younger child "demonstrate after 6 s", older child "repeat, then demonstrate after 8 s"; the owl points last. Distractors prefer look-alikes only from level 6 on (ב/כ, ד/ר, ח/ה/ת, ו/ז/ן, ע/צ).

### 4.1 `letter-doors` — age 2: start 2, min 1, max 7; age 5: start 6, min 5, max 12

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | **Meet**: tap any door of the open group (4 letters); the owl says name, sound and a word ("ב, בֶּ, בלון"). No wrong answer | baseline | A |
| 2 | Find the letter by its name, 2 doors, far shapes | new task | A |
| 3 | Find by name, 3 doors, pool grows (next group when mastered) | choices | A |
| 4 | Find by **sound** (the owl says "בֶּ") among 3 | new task | A |
| 5 | **First letter** of a picture word, 2 letters, picture + audio | new task | A |
| 6 | First letter, 3 letters with look-alikes | distractors | A stretch / B |
| 7 | **Letter hunt**: letters hidden in the treehouse scene, tap the named one | layout | A stretch / B |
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

### 4.3 `word-workshop` — age 2: start 1, min 1, max 2; age 5: start 3, min 2, max 12

| L | Level | Knob | Track |
|---|---|---|---|
| 1 | Drag/tap a picture onto its **first-letter** tile (2 tiles) | baseline | A |
| 2 | Same, 3 tiles | choices | A |
| 3 | **Build a 2-letter word** (דג, אב) from its picture; ghost letters in the slots | new task | B |
| 4 | Build a 3-letter word (קוף, ירח), ghost letters, 1 distractor tile | length | B |
| 5 | Build a 3-letter word, no ghost, 2 distractors | support | B |
| 6 | **Syllables**: a consonant tile + vowel tile (קָמָץ/פַּתָּח) says "בָּ"; hear and pick | new task | B |
| 7 | Five vowel sounds (a, e, i, o, u) with 6 consonants; build the syllable from audio | new task | B |
| 8 | Build a 2-syllable word from syllable tiles (אַבָּא, אִמָּא) | combine | B |
| 9 | **Read** a 2-3 letter word with nikud, pick the picture of 2 | new task | B |
| 10 | Read with nikud, 3 pictures with near-miss words (כלב / כבל) | distractors | B |
| 11 | Read common 2-3 letter words **without** nikud | support | B |
| 12 | Read a 2-word mini phrase (אבא בא) and pick the scene | new task | B |

Totals: 32 levels across 3 games (younger child ~12, older child ~25). **Open decision for the owner:** one quick sketch per *screen layout* (about 10: meet door, find doors, picture + letter doors, hunt scene, sort doors, trace board, tile bench match, build, syllable, read-and-pick) instead of per level (32)? Recommended: per layout; Maor's gate before a game's config merges.

## 5. Item pools and adaptivity

- **Items** are letters (`letters.he.<id>`) and words (`words.he.<id>`), tracked per language so the Leitner scheduler retries a missed letter in the same session and reviews it next day. A level drop serves a known item first.
- Letter pool: 6 groups of 4 (3 in the last), opened in an order that mixes visually distinct letters (proposal: א ב ד מ / ל ש ה נ / ת י ר ס / ח כ ע ו / ג פ ק ט / ז צ). The older child starts with the first three groups open; the younger child starts with group 1. Final forms open after the pool is complete.
- Names and sounds are taught as the Hebrew names (אלף, בית …) plus the consonant sound; ב/כ/פ use their hard sound first.
- Nikud starts with kamatz/patach (a), then tzere/segol (e), chirik (i), cholam (o), shuruk/kubutz (u).
- Words: only picturable nouns, 2-4 letters in the build/read games; the full 53-word bank is in §7.
- No parent setup needed; the parent's difficulty preference and the French boost still lift started games (raise only).
- English and French later: a new `LetterSet` file and clip pack; the plugins are unchanged. Latin sets use `dir: ltr`, uppercase/lowercase pairs in `looksLike`, and Letter Monster's existing a-z word banks as the starting word list. Nikud/final-form kinds simply do not appear in those sets' ladders.

## 6. Voice (primary: Hebrew)

Pipeline = the existing `generate_voice.py` (Gemini flash-tts, Leda, free tier; about 10 requests a day, so about 10 clips per request) feeding `audio-manifest.json`; new lines go into `scripts/tts/game-lines.json`. Missing clips fall back to device TTS, but device Hebrew voices are unreliable on tablets, so Hebrew clips are the priority. Single letters, sounds and nikud syllables are the risky part for TTS: the text is sent pointed (with nikud), and **every new clip is listened to** by the Gemini review lane before it ships (`verified-splits.json` for bad cuts).

| Pack | Content | Clips |
|---|---|---|
| Letter names | 22 letters + 5 final forms ("כף סופית") | 27 |
| Letter sounds | 22 consonant sounds + 3 alternates (ב/כ/פ soft) | 25 |
| Words | 44 first-letter words + 5 final-form words + 4 build/read words | 53 |
| Syllables | 10 consonants × 5 vowels | 50 |
| Helper lines | one intro per level kind, the five-rung hint ladder, carriers ("איפה האות", "איזו אות מתחילה את המילה", "בואי נבנה מילה") | ~30 |
| **Hebrew launch total** | existing `he.praise.*` and `he.retry.*` are reused | **~185 new clips** |
| French / English pack (later, each) | letter names 26, sounds 26, ~40 words, ~10 helper lines (English word clips from Word Train partly reusable) | ~100 each |

About 19 requests for Hebrew, roughly 2-3 free-tier days.

## 7. Art (image model only)

All slots are WebP, about 512 px on the long side, at most 60 KB, with transparent backgrounds except backgrounds and cards. Files live in `public/art/letters/<id>.webp`, are precached, and are switched on through `src/content/lettersAssets.json` (`delivered`), as the Memory world does; an undelivered slot draws a plain placeholder. Word pictures that already exist in `public/art/memory/` are reused by id (no copy) and are not slots.

| Group | Slot ids | Count |
|---|---|---|
| Backgrounds | `treehouse-bg`, `door-closed`, `door-open`, `trace-board` | 4 |
| Owl helper | `owl-idle`, `owl-happy`, `owl-think`, `owl-point` | 4 |
| Tiles | `tile-base`, `tile-vowel`, `tile-slot` | 3 |
| Trace | `trace-star` | 1 |
| Picker cards and map | `card-letter-doors`, `card-letter-trace`, `card-word-workshop`, `world-building-letters` | 4 |
| New word pictures | the 28 words marked **new** below | 28 |
| **Total** | | **44** |

Word bank (44 first-letter words, two per letter; "memory-x" means the picture already exists):

| Letter | Word 1 | Art | Word 2 | Art |
|---|---|---|---|---|
| א | אריה | memory-lion | ארנב | memory-rabbit |
| ב | בובה | memory-doll | בלון | **new** |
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
| מ | מפתח | memory-key | מטריה | memory-umbrella |
| נ | נעל | memory-shoe | נחש | **new** |
| ס | ספינה | memory-ship | סוס | **new** |
| ע | עכבר | **new** | עוגה | **new** |
| פ | פרפר | memory-butterfly | פיל | memory-elephant |
| צ | צב | memory-turtle | צפרדע | memory-frog |
| ק | קוף | memory-monkey | קשת | **new** |
| ר | רכבת | memory-train | רגל | memory-foot |
| ש | שמש | **new** | שעון | **new** |
| ת | תרנגול | memory-chicken | תפוח | **new** |

That is 19 new pictures in the 44; add 5 words for final forms (מלך ך, לחם ם, גן ן, כף ף, עץ ץ) and 4 for build/read (אבא, אמא, ספר, שן), all **new**: 19 + 5 + 4 = **28 new word pictures**; 25 of the 53 words reuse Memory art. The reuse list must be audited against `memoryAssets.json` before the art lane starts (a pending Memory slot counts as new). Parents are drawn as generic figures, not family portraits. The image-model quota is the bottleneck (the Memory art arrived over several quota windows); order: owl and tiles, doors, the 19 first-letter words, then the rest.

## 8. Execution plan

| Lane | Work | Model / effort | Parallel with |
|---|---|---|---|
| **L-E0 shared kit** | The round plugin host (Math lane M-E1); Letters waits for it | Claude Code Opus, high | — |
| **L-E1 letter engine** | `LetterSet` loader, tile layout (RTL, no BiDi), letter pool scheduler, `meet`, `find-*`, `first/last-letter`, `final-form`, `hunt`, `sort-by-first` | Claude Code Opus, high | art, VO, sketches |
| **L-E2 trace + build** | Trace input and stroke data, `trace`, `match-first`, `build`, `syllable`, `read-pick` | Claude Code Opus, high; after L-E1 starts | L-E1 tail |
| **L-C configs** | One PR per game: ladder JSON, `he.json` letter set, `worlds.json`, `WORLD_GAMES` entry, Hebrew label, picker card, `lettersAssets.json`; extra rows in existing sim tables only | Claude Code Sonnet, medium | next game's engine work |
| **L-A art** | 44 slots, then `delivered` updates | Gemini or Grok image model | everything |
| **L-V voice** | Letter names and sounds first, then words, syllables and helper lines | Gemini flash-tts (free tier) + Gemini listening review | everything |
| **L-R review** | Screenshots at 1280×800 and 800×1280, cross-review per PR | Gemini | after each PR |

Order and gates:
1. Maor approves this proposal and the world name.
2. Gemini makes one quick sketch per layout (§4); **Maor approves each sketch before that layout's config merges.**
3. Math's kit merges first. Pilot game: `letter-doors` (covers the younger child); then `word-workshop` L1-L5, `letter-trace`, then syllables and reading.
4. Art and Hebrew letter/sound clips run from day one; a game's config merges when its art, sketch approval and clips are in (placeholders and device TTS keep PRs buildable).
5. Per PR: CI selects the world's e2e only (docs-only PRs select none); Gemini reviews; the team lead merges.
6. English and French: after the Hebrew games are played at home, one `LetterSet` file and clip pack each, no engine change; needs Maor's go-ahead.

Rough size: L-E1 L, L-E2 L, each config PR S-M, art 44 slots over several quota windows, voice 2-3 days.

## 9. Open questions for Maor

1. World name: בית העץ של האותיות (recommended) or עיר האותיות? Is a treehouse theme OK?
2. Font glyphs, nikud and stroke guides as typography, not art (§3)?
3. One sketch per layout (about 10) or per level (32)?
4. An optional name word typed by the parent in the profile and kept only on the device (letters shown as tiles, no clip), or no name features at all? Nothing about the girls' names ever goes into the repo.
5. Letter order and the 4-letter groups of §5 — OK, or should the older child's known letters come from you?
6. English/French letters: after Hebrew has been played for a while, or in parallel once the kit is merged?

## Changelog

- 2026-12-04 — first draft (docs-only).

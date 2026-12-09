# `sink-or-float` — Sink or Float

Status: **draft — pending owner approval**
Pass in progress: **1**

> Written by the Gemini expert under the team lead's continuous-development mode (2026-11-14): build without stopping, take reversible defaults, and list them as pending owner decisions. The idea itself is owner-approved (`docs/WORLDS.md`, Science World, Sink or Float, 2026-11-13). This spec and every default below still need Maor's approval; see [Open decisions for the owner](#open-decisions-for-the-owner) and `docs/PENDING-DECISIONS.md`.

## French-first (2026-12-05)

**This section overrides any older text below that says a kid-facing line is Hebrew or English, or that it follows the English/French/both language setting.** Decided by Maor on 2026-12-05 (lane H of the French-first rollout):

- Every kid-facing spoken or displayed line of this game is **French only**, on both age tracks (age 2 and age 5): intro, ask, hint, help, wrong, success, praise, retry and leisure-earned. English is dropped from play (the EN assets stay in place, unused). The round language is forced to `fr` (`frenchOnly(languageSetting())` in `src/games/natureScience/frLines.ts`).
- Specific to this game: `extra.naming` is now `"learning"` (the result is named by its French phrase only; `"he+learning"` is gone), `resultHe` is removed and `linesHe` becomes `linesFr` (`letsSee`).
- Hebrew stays only in the shell: the parent area, picker and menu labels, and robot Bip's help on the 3rd help (ladder FR, FR, Hebrew).
- French lines have new ids with a `.fr` suffix where the text is new, so no recorded clip hash is invalidated. Until clips are recorded (lane J), they play on the device `fr-FR` voice.
- Shared French praise, retry and leisure-earned lines live in `src/games/natureScience/frLines.ts` (`nature.praise.<i>.fr`, `nature.retry.<i>.fr`, `nature.leisureEarned.fr`).

## Summary

A water tank stands on the lab table with a shelf of everyday objects next to it. The child taps an object, it drops into the water, and it either floats on top or sinks to the bottom, and the result is named. There is **no failure state**: every drop is watched and celebrated. Age 2 drops freely. Age 5 first predicts ("will it float or sink?") with two big buttons, then watches; a wrong guess is never punished: the scene says "let's see" and names what really happened.

## Learning goals

- **Age 2:** cause and effect (drop it and watch), and the words "floats" and "sinks" in Hebrew and the learning language.
- **Age 5:** predict, then check (a first step of the scientific method); light and hollow things float, heavy solid things sink; the words in English or French.

## World and why

- **World:** Science World (`science-world`, separate map area: pending Maor decision).
- **Why:** Science World is for simple experiments with cause and effect and no failure (`docs/WORLDS.md`, Science World, Sink or Float).

## Mechanic

**Scene.** An image-model lab wall and table (`sink-or-float-bg-*`), a glass water tank layout area in the middle (at least 64 CSS px, non-interactive), and a row of three objects next to it (in portrait: under the tank). Every object and both prediction buttons are tap targets of at least 64 CSS px.

**Objects** (Pass 1, content `objects`, each with Hebrew, English and French names and `floats: true|false`):

| id | floats | Hebrew | English | French |
|---|---|---|---|---|
| ball | yes | כדור | ball | ballon |
| leaf | yes | עלה | leaf | feuille |
| apple | yes | תפוח | apple | pomme |
| stone | no | אבן | stone | caillou |
| key | no | מפתח | key | clé |
| spoon | no | כפית | spoon | cuillère |

Each round offers three objects with at least one floater and one sinker, never the same set twice in a row.

**State machine** (pure, `src/games/sinkFloat/sinkFloatMachine.ts`, no Phaser):

- Phases: `choosing` (pick an object), `predicting` (request mode only: pick float or sink) and `watching` (the object drops and settles). **There is no failure phase.**
- Free mode: tap an object → `dropped` (outcome `floats` or `sinks`) → watching → back to choosing.
- Predict mode: tap an object → `asked` (predicting) → tap a prediction button → `revealed` with `correct: true|false` → watching → choosing. A wrong prediction is named and praised the same way ("let's see... it floats!"); nothing is lost.
- Pick modes (`odd`, `find`; 2026-12-07): the round speaks a target outcome (`target`: `floats` or `sinks`) and the child taps one object: `choosing` → `watching` (the object drops), emitting `revealed` with `guess` = the target and `correct` = the object's real outcome equals the target. There is no `predicting` phase and no prediction buttons. A wrong pick gets `letsSee` and then the naming; a right pick gets the naming and then praise. There is no failure phase and nothing is lost.
  - `odd`: the target is the minority outcome of the three offered objects (one floater → `floats`, otherwise `sinks`), so exactly one object qualifies.
  - `find`: the target is a coin flip, and the offer always contains at least one object with that outcome.
- The two prediction buttons show only in predict mode.
- Taps during `watching` are ignored (`busy`). An object already in the tank goes back to the shelf at the next round.

**Adaptive trials.** Free mode: each drop is one trial (`itemId` = object id), always clean (exposure). Predict mode: each prediction is one trial (`itemId` = object id, `firstTryCorrect` = prediction was right, `hinted` = idle hint fired). Pick mode: each pick is one trial (`itemId` = object id, `firstTryCorrect` = the pick matched the target, `hinted` = idle hint fired).

**Idle hint.** After the track's `hintDelayMs` without a tap: free mode pulses one object; predict mode on `picture-audio` repeats the question and pulses both buttons; on `audio-only` only the question is repeated. Pick mode: the idle hint repeats the spoken target question and, when the level's `hintPulse` is true, pulses one correct object.

**Naming** (`extra.naming: "learning"`, French only since 2026-12-05; the older Hebrew-plus-learning-language description that follows is superseded by the French-first section above): (superseded text:) the object name and the result in Hebrew ("התפוח צף!"), then the result word in the round's learning language ("It floats!" / "Ça flotte !"). Pending decision: Hebrew plus the active learning language, not all three.

**Stars.** Free mode: a star every `extra.dropsPerStar` drops (default 3). Predict mode: a star every 3 predictions, right or wrong (no-fail rule).

**Leave.** The HUD back button returns to the map at any time.

## Difficulty curve

| L | mode | support | hint pulse |
|---|---|---|---|
| 1 | free | picture-audio | yes |
| 2 | odd | picture-audio | yes (one correct object) |
| 3 | predict | picture-audio (buttons show a floating / sunk icon; the hint pulses both) | yes |
| 4 | find | picture-audio | no (the question is repeated only) |
| 5 | predict | audio-only (the question is only spoken; buttons stay but do not pulse) | no |
| 6 | odd | audio-only | no |

- **Age 2:** start L1, max L1 (free dropping only).
- **Age 5:** start 2, min 1, max 6.
- **Adaptive rules:** `upCleanStreak 2`; the other rules stay at the engine defaults.

## Leisure

Same learning-session rules as the other learning games: taps, listening and celebrations count; nothing ever reduces the balance. `earnsLeisure: true`.

## Player journey from the map

Profile → tap the Science World building → Science World picker (Sink or Float card) → play → HUD back → map. Handles:

- Map: `getBuildingHit('science-world')`; picker: `game-picker-sink-or-float`, `game-picker-close`
- HUD: `hud-back`, `hud-help`, `star-count`, `leisure-balance`
- Hooks under `?e2e=1`: `goToScreen('sink-or-float')` (screenshot scripts only), `seedSinkFloatLevel(level)`, `getSinkFloatInfo()` (phase, mode, `target` (the pick-mode target outcome, `null` in free and predict), level, language, `audioOnly`, offered objects, last outcome, stars, `ready`, `hinted`, page rectangles of the objects, the tank layout area and the two prediction buttons).

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | Full real-tap journey: profile → Science World → picker card → drop one object → back to the map | 1 | e2e | both | `getBuildingHit`, `getSinkFloatInfo` |
| AC-02 | Every object has a fixed outcome; each round offers 3 objects with at least one floater and one sinker | 1 | unit | @single-orientation | |
| AC-03 | No failure state: the machine has only `choosing`, `predicting` and `watching`; every tap sequence returns to `choosing` | 1 | unit | @single-orientation | |
| AC-04 | Free mode (age 2): each drop names the outcome in Hebrew and in the learning language (speech spy) | 1 | unit, e2e+seed | @single-orientation | `seedSinkFloatLevel`, `getSpokenLines` |
| AC-05 | Predict mode (age 5): a right and a wrong prediction both reveal and name the real outcome; a wrong one never reduces stars or the balance | 1 | unit, e2e+seed | @single-orientation | `seedSinkFloatLevel`, `getSinkFloatInfo` |
| AC-06 | Adaptive steps: free drops are clean trials; predictions are clean only when right; age 2 stays at L1, age 5 starts at L2 and rises and drops with the engine rules | 1 | unit | @single-orientation | |
| AC-07 | Content validates; every object has non-empty Hebrew, English and French names | 1 | unit | @single-orientation | |
| AC-08 | Object and prediction-button tap targets (and the tank layout area) are at least 64 CSS px in both orientations | 1 | e2e | both | `getSinkFloatInfo` |
| AC-09 | Device check: touch, rotation mid-game, audible device-TTS voice, visuals | 1 | device | both | |
| AC-10 | Odd-one-out (L2): the question names the minority outcome; exactly one object qualifies; a right and a wrong pick both drop and name the real outcome; a wrong one never reduces stars | 1 | unit, e2e+seed | @single-orientation | `seedSinkFloatLevel`, `getSinkFloatInfo` |
| AC-11 | Find (L4): the target outcome is present in every offer; right and wrong picks both reveal and name | 1 | unit | @single-orientation | |
| AC-12 | Ladder: 6 levels; age 2 stays at L1; age 5 starts at L2 and rises after 2 clean trials (`upCleanStreak 2`) up to L6 | 1 | unit | @single-orientation | |
| AC-13 | Device check: success FX look right and stay smooth on the tablet | 1 | device | both | |

## Art, animation, and audio

### Pass 1 — working game

- **Reused:** HUD, Juice bursts, existing praise clip.
- **New art** (gemini-4-hydrogen-medium, flat map style, no faces or characters): `public/art/props/water-tank.svg` (`prop-water-tank`) and six object props under `public/art/props/float-*.svg` (`prop-float-ball`, `prop-float-leaf`, `prop-float-apple`, `prop-float-stone`, `prop-float-key`, `prop-float-spoon`). Procedural fallback for each. Same SVG contract as the other props (outline `#3B2A22` about 6 px, no gradients, filters, text or rasters, under 15 KB).
- **Animation:** basic tweens only (`pressSquash`, a drop tween into the tank, a slow sink or a bob on the surface, a splash with Juice bursts).
- **Success FX** (2026-12-07, procedural, no new assets, `src/games/sinkFloat/sinkFloatFx.ts`): on every drop, `splash` draws splash rings and droplets at the waterline; `celebrate` adds rising bubbles, a tank squash-and-bounce and a sparkle burst; when the drop earns a star it also adds a confetti, star and heart burst. Reduced motion (`isReducedMotion()`) uses fewer, shorter effects.
- **Voice** (device TTS via `AudioManager.play({ lineId, lang, text })`; no new recordings):

| lineId | lang | Text | Trigger |
|---|---|---|---|
| `sinkFloat.intro.free.he` | he | בואי נבדוק מה צף ומה שוקע! לחצי על חפץ. | First drop of a visit, free |
| `sinkFloat.intro.predict.he` | he | בואי ננחש: זה יצוף או ישקע? | First prediction of a visit |
| `sinkFloat.ask.he` | he | מה את חושבת? יצוף או ישקע? | Each object in predict mode |
| `sinkFloat.result.<object>.he` | he | e.g. התפוח צף! / האבן שוקעת! | Each outcome |
| `sinkFloat.result.<floats\|sinks>.<lang>` | en / fr | It floats! / It sinks! · Ça flotte ! / Ça coule ! | Each outcome, after the Hebrew |
| `sinkFloat.letsSee.he` | he | בואי נראה... | Wrong prediction, before the outcome |
| `sinkFloat.intro.odd.fr` | fr | Un seul objet n'est pas comme les autres. Trouve-le ! | First pick of a visit, odd (pending lane J recording; device fr-FR TTS until then) |
| `sinkFloat.intro.find.fr` | fr | Écoute bien, et trouve le bon objet ! | First pick of a visit, find (pending lane J recording; device fr-FR TTS until then) |
| `sinkFloat.odd.floats.fr` | fr | Un seul objet va flotter. Lequel ? | Odd question when the target is `floats` (pending lane J recording; device fr-FR TTS until then) |
| `sinkFloat.odd.sinks.fr` | fr | Un seul objet va couler. Lequel ? | Odd question when the target is `sinks` (pending lane J recording; device fr-FR TTS until then) |
| `sinkFloat.find.floats.fr` | fr | Trouve un objet qui flotte ! | Find question when the target is `floats` (pending lane J recording; device fr-FR TTS until then) |
| `sinkFloat.find.sinks.fr` | fr | Trouve un objet qui coule ! | Find question when the target is `sinks` (pending lane J recording; device fr-FR TTS until then) |
| `sinkFloat.help.he` | he | בחרי חפץ והפילי אותו למים כדי לגלות אם הוא צף או שוקע. בגן של הגדולות מנחשים קודם אם החפץ יצוף או ישקע. | Help button (`hud-help`) |
| `he.praise.0` | he | existing clip | Star |

### Pass 2 — polish

Only after Maor approves Pass 1: polished art, water ripples, picker card art and recorded Leda clips.

## Out of scope

- Dragging objects, objects that half-sink, adding salt, characters.

## Open decisions for the owner

- **Open decision for the owner:** approve this spec (built under continuous-development mode before approval).
- **Open decision for the owner:** the six Pass 1 objects and their outcomes (the apple floats).
- **Open decision for the owner:** naming in Hebrew plus the active learning language, not all three.
- **Open decision for the owner:** age 2 stays in free dropping (max L1); age 5 starts on predictions (L2).
- **Open decision for the owner:** a wrong prediction is never marked wrong to the child ("let's see..."), but it is a non-clean adaptive trial.
- **Open decision for the owner:** a star every 3 drops or predictions.
- **Open decision for the owner:** the new 6-level ladder for age 5 (free, odd, predict, find, audio-only predict, audio-only odd; `upCleanStreak 2`) and the odd/find pick modes.

## Changelog

- `2026-11-14` — created (draft, Pass 1 built under continuous-development mode) — substantive
- `2026-11-14` — sync Pass 1 spec notes (`sinkFloat.help.he`, `hinted`/`audioOnly`, `goToScreen('sink-or-float')`, tank as layout area) and add tap-race regression tests
- `2026-11-14` — defer visit-start intro speech to `Phaser.Scenes.Events.CREATE` so first-entry intro plays, with e2e intro tests
- `2026-11-24` — Wave 2 French-first: age-5 (profile track `age5`) intro and predict question (`sinkFloat.intro.*`, `sinkFloat.ask.*` `.en/.fr`) are spoken in the round's learning language (`fr`/`en`) with no Hebrew prefix; age 2 stays Hebrew; letsSee, result naming and help lines stay Hebrew on both tracks (reversible default, `docs/PENDING-DECISIONS.md`). New EN/FR ids only; no new hooks — minor
- 2026-12-05 — French-first (lane H): all lines French only; `extra.naming` is `learning`, `resultHe` removed, `linesHe` becomes `linesFr` — substantive
- 2026-12-09 — scene background is an image-model WebP (`art/scenes/sink-or-float/bg-*.webp`); table line unchanged — minor

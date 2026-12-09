# `potion-lab` — Potion Lab

Status: **draft — pending owner approval**
Pass in progress: **1**

> Written by the Gemini expert under the team lead's continuous-development mode (2026-11-13): build without stopping, take reversible defaults, and list them as pending owner decisions. The idea itself is owner-approved (`docs/WORLDS.md`, Science World, 2026-11-13). This spec and every default below still need Maor's approval; see [Open decisions for the owner](#open-decisions-for-the-owner) and `docs/PENDING-DECISIONS.md`.

## French-first (2026-12-05)

**This section overrides any older text below that says a kid-facing line is Hebrew or English, or that it follows the English/French/both language setting.** Decided by Maor on 2026-12-05 (lane H of the French-first rollout):

- Every kid-facing spoken or displayed line of this game is **French only**, on both age tracks (age 2 and age 5): intro, ask, hint, help, wrong, success, praise, retry and leisure-earned. English is dropped from play (the EN assets stay in place, unused). The round language is forced to `fr` (`frenchOnly(languageSetting())` in `src/games/natureScience/frLines.ts`).
- Specific to this game: `extra.naming` is now `"learning"` (the result colour is named in French only; `"he+learning"` is gone) and `linesHe` is removed from the content.
- Hebrew stays only in the shell: the parent area, picker and menu labels, and robot Bip's help on the 3rd help (ladder FR, FR, Hebrew).
- French lines have new ids with a `.fr` suffix where the text is new, so no recorded clip hash is invalidated. Until clips are recorded (lane J), they play on the device `fr-FR` voice.
- Shared French praise, retry and leisure-earned lines live in `src/games/natureScience/frLines.ts` (`nature.praise.<i>.fr`, `nature.retry.<i>.fr`, `nature.leisureEarned.fr`).

## Summary

A big mixing bowl stands on a lab table with three to five paint pots (red, yellow, blue, and at higher levels white and black). The child taps two or three pots, the colours splash into the bowl, the brew swirls with rising bubbles, steam, and a pop, and the new colour appears and is named in French (21 possible colours). There is **no failure state**: every mix makes a colour and is celebrated. The 2.5-year-old (age 2 track) mixes freely (L1–L2). The 5-year-old (age 5 track) starts at L3 with a colour request ("Peux-tu faire du vert ?") and mixes until the bowl shows it; a different colour is still named and celebrated, and the request stays.

## Learning goals

- **The 2.5-year-old (age 2):** cause and effect ("mixing colours makes a new colour") and French colour words.
- **The 5-year-old (age 5):** secondary colours, tints (with white), shades (with black), grey/brown, 2- and 3-ingredient planning toward a goal, and French colour words.

## World and why

- **World:** Science World (`science-world`, separate map area: pending Maor decision).
- **Why:** Science World is for simple experiments with cause and effect and no failure (`docs/WORLDS.md`, Science World, Potion Lab).

## Mechanic

**Scene.** A lab background (image-model WebP `potion-lab-bg-*`: a pale blue wall and a wooden table), the mixing bowl in the middle, `plan.ingredients` small ingredient pips above the bowl (empty outlines before pouring, filled with each poured colour as it lands, cleared on reset), and 3 to 5 paint pots from `plan.pots`. In landscape (`w >= h`) up to 5 pots sit in one centred row at `y = 0.77h`; in portrait (`w < h`) up to 3 pots sit per row across two centred rows (`0.72h` and `0.86h`). Pot size is `176` when spacing allows, shrinking down to `spacing - 24` (minimum `140`). Every pot and the bowl is a tap target of at least 64 CSS px. White and black pots use the procedural fallback pot (with a thin dark outline on the white paint surface).

**Colors & mixing rule.** 21 potion colours (`ALL_POTION_COLORS`): the 6 base colours (`red`, `yellow`, `blue`, `orange`, `green`, `purple`) plus 15 extra colours (`white`, `black`, `grey`, `brown`, `pink`, `peach`, `lightyellow`, `lightblue`, `lightgreen`, `lilac`, `darkred`, `olive`, `darkblue`, `darkgreen`, `darkpurple`). Order-independent total rule `mixAll(pots)` over the 5 pot colours (`red`, `yellow`, `blue`, `white`, `black`):

- **Hues only (no white/black):** 1 primary → itself; 2 primaries → secondary (`red+yellow → orange`, `red+blue → purple`, `yellow+blue → green`); all 3 primaries → `brown`.
- **No hue:** `white` → `white`; `black` → `black`; `white+black` → `grey`.
- **Hue(s) + both `white` and `black`:** `grey`.
- **Hue(s) + `white` (tint):** `red → pink`, `yellow → lightyellow`, `blue → lightblue`, `orange → peach`, `green → lightgreen`, `purple → lilac` (`brown+white → brown`).
- **Hue(s) + `black` (shade):** `red → darkred`, `yellow → olive`, `blue → darkblue`, `orange → brown`, `green → darkgreen`, `purple → darkpurple` (`brown+black → brown`).

**State machine** (pure, `src/games/potionLab/potionMachine.ts`, no Phaser):

- State: `phase` (`'pouring' | 'mixed'`), `poured: readonly PotColor[]`, `bowlColor: PotionColor | null`, `request: RequestColor | null`, `tries: number`, `ingredients: 2 | 3`. **There is no failure phase.**
- While `poured.length < ingredients`, tapping a pot emits `poured` with the running `bowlColor = mixAll(poured)` (rendered immediately in the bowl and pips).
- On the final ingredient (`poured.length === ingredients`), `result = mixAll(poured)`: in free mode emits `mixed`; in request mode emits `matched` if `result === request`, else `mixed-other` (named and praised, then `tryAgain` repeats the request and `tries` increments).
- Taps during the brew/naming sequence are ignored (`busy`). After the hold, the bowl empties and pips reset.

**Free mode** (`extra.mode: "free"`): every mix is celebrated and named; a star every `extra.mixesPerStar` mixes (default 3).
**Request mode** (`extra.mode: "request"`): `nextRequest(prev, rng, plan.targets)` chooses a target from the level's `targets` (within the 11 `REQUEST_COLORS`: `orange`, `green`, `purple`, `pink`, `lightblue`, `lightgreen`, `lilac`, `grey`, `brown`, `darkblue`, `darkgreen`), never repeating the previous target when `targets.length > 1`. A `matched` mix awards a star, celebrates, and advances to the next request.

**Adaptive trials.** Free mode: each mix is one trial, `itemId` = the result color, always clean (exposure). Request mode: each request is one trial, `itemId` = the requested color, `firstTryCorrect` = matched on the first mix (`tries === 1`), `hinted` = the hint fired.

**Idle hint.** After the track's `hintDelayMs` with no tap: in free mode one unpoured pot pulses; in request mode when `plan.hintPulse` is true, the distinct pots of `recipeFor(request, plan.pots, plan.ingredients)` pulse and the request is repeated; when `plan.hintPulse` is false (`hintPulse: false` or `support: "audio-only"`), only the request is repeated.

**Animation (`src/games/potionLab/potionFx.ts`).** Built purely from Phaser graphics/shapes/tweens/particles and `src/anim/*` helpers:
- `pourSplash`: expanding ripple ring + 4–6 tinted droplets that hop and fall back on each pour.
- `brew` (awaited before naming, ~900 ms normal / ~200 ms reduced motion): bowl wobble, two-tone spiral swirl in the poured colours, 10–14 mixed-size tinted bubbles rising with sideways wobble and popping, 3 soft white steam puffs, and a final bright liquid flash + expanding result-colour pop ring.
- `celebrate`: on `matched` or a free-mode star, a scene-local result-tinted sparkle emitter (`fxTextureKey(scene, 'sparkle')`, destroyed after lifespan), `Juice` confetti & star bursts, and a happy bowl bounce; on non-star free mixes and `mixed-other`, a smaller tinted sparkle burst and bounce with no confetti. Alive particles are capped at ≤ 40; reduced motion uses fewer objects, shorter durations, and no shaking.

**Naming** (`extra.naming: "learning"`, French only since 2026-12-05). New colour, request, and try-again lines (`EXTRA_COLORS` and new `REQUEST_COLORS`) play on device `fr-FR` TTS until lane J adds them to `scripts/tts/game-lines.json` and records them.

**Leave.** The HUD back button returns to the map at any time.

## Difficulty curve

| L | mode | support | pots | ingredients | targets | hintPulse |
|---|---|---|---|---|---|---|
| 1 | free | picture-audio | `red,yellow,blue` | 2 | — | true |
| 2 | free | picture-audio | `red,yellow,blue,white` | 2 | — | true |
| 3 | request | picture-audio | `red,yellow,blue` | 2 | `orange,green,purple` | true |
| 4 | request | picture-audio | `red,yellow,blue,white` | 2 | `orange,green,purple,pink,lightblue` | true |
| 5 | request | picture-audio | `red,yellow,blue,white,black` | 2 | `pink,lightblue,grey,darkblue,purple` | false |
| 6 | request | picture-audio | `red,yellow,blue,white` | 3 | `brown,lightgreen,lilac,orange` | true |
| 7 | request | picture-audio | `red,yellow,blue,white,black` | 3 | `brown,lightgreen,lilac,darkgreen,grey,darkblue` | false |
| 8 | request | audio-only | `red,yellow,blue,white,black` | 3 | `brown,lightgreen,lilac,pink,lightblue,grey,darkblue,darkgreen` | false |

- **Age 2:** start L1, min L1, max L2 (free mixing with 3 then 4 pots).
- **Age 5:** start L3, min L1, max L8.
- **Adaptive rules:** `upCleanStreak: 2`.

## Leisure

Same learning-session rules as the other learning games: taps, listening and celebrations count; nothing ever reduces the balance. `earnsLeisure: true`.

## Player journey from the map

Profile → tap the Science World building → Science World picker (Potion Lab card) → play → HUD back → map. Handles:

- Map: `getBuildingHit('science-world')`; picker: `game-picker-potion-lab`, `game-picker-close`
- HUD: `hud-back`, `hud-help`, `star-count`, `leisure-balance`
- Hooks under `?e2e=1`: `seedPotionLevel(level)`, `getPotionInfo()` (phase, bowl color, request, level, language, the page rectangles of the pots and the bowl).

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | Full real-tap journey: profile → Science World → picker card → mix two colors → back to the map | 1 | e2e | both | `getBuildingHit`, `getPotionInfo` |
| AC-02 | The `mixAll` rule is order-independent and complete across all 5 pot colours (21 results), `mixColors` holds for primary pairs, and `recipeFor` prefers distinct pots | 1 | unit | @single-orientation | |
| AC-03 | No failure state: the machine has only `pouring` and `mixed`; every tap sequence keeps reachable 2- and 3-ingredient requests reachable | 1 | unit | @single-orientation | |
| AC-04 | Free mode (age 2): every mix is named in French (speech spy) and 3-ingredient pours emit `poured` with running `bowlColor` | 1 | unit, e2e+seed | @single-orientation | `seedPotionLevel`, `getSpokenLines` |
| AC-05 | Request mode (age 5): a matched mix gives a star and a new request; a different mix is named, never reduces stars or the balance, and the request stays | 1 | unit, e2e+seed | @single-orientation | `seedPotionLevel`, `getPotionInfo` |
| AC-06 | Adaptive steps: free mixes are clean trials; request trials are clean only on a first-try match; `upCleanStreak: 2` rises after clean trials and misses drop; age 2 stays in free L1–L2, age 5 starts at L3 (max L8) | 1 | unit | @single-orientation | |
| AC-07 | Content validates; all 21 colors have non-empty Hebrew, English and French names; tracks, reachability, and monotonic L3–L8 difficulty hold | 1 | unit | @single-orientation | |
| AC-08 | Pot and bowl tap targets are at least 64 CSS px in both orientations across all active pots | 1 | e2e | both | `getPotionInfo` |
| AC-09 | Device check: touch, rotation mid-game, audible device-TTS voice, visuals | 1 | device | both | |

## Art, animation, and audio

### Pass 1 — working game

- **Reused:** colouring palette hexes; HUD; Juice bursts; existing praise clip.
- **Art:** the red, yellow, and blue pots use the existing shared palette pots `public/art/palette/pot-{red,yellow,blue}.svg` (team-lead decision, 2026-11-14); white and black pots use the procedural fallback pot (with a thin outline on the white paint surface). Image-model `pot-white` / `pot-black` art matching the palette pots is requested from the art lane; wiring it needs `src/assets/art/manifest.ts` entries, sequenced separately (hot file). **New art** (small, own drawing, gemini-4-hydrogen-medium): `public/art/props/mixing-bowl.svg` (`prop-mixing-bowl`); the liquid is drawn procedurally on top in the palette color. The palette `mix-*.svg` strips (two pots and a result) do not fit the bowl, so they are not used. Procedural fallback for both. Same SVG contract as the other props (outline `#3B2A22` about 6 px, no gradients, filters, text or rasters, under 15 KB).
- **No characters.**
- **Animation:** procedural Phaser graphics/shapes/tweens/particles in `src/games/potionLab/potionFx.ts` (`pourSplash`, `brew`, `celebrate`) plus `pressSquash`, pour arc, `popIn`, `squashStretch`, `wobble`, `bounce`, and `Juice` bursts (see Mechanic above).
- **Voice** (device TTS via `AudioManager.play({ lineId, lang, text })`; no new recordings; new `EXTRA_COLORS` and `REQUEST_COLORS` lines play on device `fr-FR` TTS until lane J adds them to `scripts/tts/game-lines.json` and records them):

| lineId | lang | Text | Trigger |
|---|---|---|---|
| `potion.intro.free.he` | he | בואי נערבב צבעים! לחצי על שני סירים. | First mix of a visit, free |
| `potion.intro.request.he` | he | בואי נכין צבע חדש! | First request of a visit |
| `potion.request.<color>.he` | he | אפשר להכין <color he>? | Each request (then the color word in the learning language) |
| `potion.color.<color>.<lang>` | he / en / fr | the color name | Each result |
| `potion.tryAgain.<orange\|green\|purple>.he` | he | איזה יופי! ועכשיו ננסה להכין <color he>. | `mixed-other` |
| `he.praise.0` | he | existing clip | `matched`, free-mode star |

### Pass 2 — polish

Only after Maor approves Pass 1: a lab background, polished pots, a pour/fizz animation, the picker card art and recorded Leda clips.

## Out of scope

- Drag-to-pour, characters.

## Open decisions for the owner

- **Open decision for the owner:** approve this spec (built under continuous-development mode before approval).
- **Open decision for the owner:** 5 pots (red, yellow, blue, white, black), 21 colours, and 2- / 3-ingredient mixing across an 8-level ladder (age 2 L1–L2 free; age 5 L3–L8 request, `upCleanStreak: 2`).
- **Open decision for the owner:** a mismatched mix in request mode is praised and named, and the request stays (no "wrong" sound).
- **Open decision for the owner:** a star every 3 free mixes.

## Changelog

- `2026-11-13` — created (draft, Pass 1 built under continuous-development mode) — substantive
- `2026-11-14` — deferred first-visit speech in `PotionScene.startVisit` until `Phaser.Scenes.Events.CREATE` so the intro and initial request lines are not dropped while the scene is `CREATING`; added e2e intro speech-spy checks under AC-04 and AC-05 — minor
- `2026-11-24` — voice-id hygiene: `potion.tryAgain.he` split into `potion.tryAgain.<orange|green|purple>.he` (one id, one text; same wording) — minor
- `2026-11-24` — Wave 2 French-first: age-5 (profile track `age5`) intro, request and try-again asks (`potion.intro.*`, `potion.request.<color>.*`, `potion.tryAgain.<color>.*` `.en/.fr`; one sentence, no color-word follow-up) are spoken in the round's learning language (`fr`/`en`) with no Hebrew prefix; age 2 stays Hebrew; mix color naming, praise and help lines stay Hebrew on both tracks (reversible default, `docs/PENDING-DECISIONS.md`). New EN/FR ids only; no new hooks — minor
- `2026-12-05` — French-first (lane H): all lines French only; `extra.naming` is `learning`, `linesHe` removed — substantive
- `2026-12-07` — Potion Lab variety (lane G2): 5 pots (`red`, `yellow`, `blue`, `white`, `black`), 21-colour `mixAll` rule, 2- and 3-ingredient brews with bowl pips, 8-level ladder (age 2 L1–L2 free, age 5 start L3 max L8, `upCleanStreak: 2`), procedural `potionFx.ts` animations (`pourSplash`, `brew`, `celebrate`), and e2e/spec updates — substantive
- 2026-12-09 — scene background is an image-model WebP (`art/scenes/potion-lab/bg-*.webp`); table line unchanged — minor

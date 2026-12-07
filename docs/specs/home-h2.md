# `home-h2` — shared Workshop chrome kit; Shadow Match uses tap-Bip help (PR-H2)

Status: **approved** (the kit follows the home plan Maor approved on 2026-12-01 at 17:08, Asia/Jerusalem; the team lead gave the go on 2026-12-02 at 04:02 and confirmed decisions 1–8 at 04:15, relayed below).
Pass in progress: **1** (read by `npm run check:ac`).

Plan: `docs/plans/home-h2.md`. Related specs: `docs/specs/home-workshop.md` (H1: the workshop home and the games room), `docs/specs/shadow-match.md` (the one proof game), `docs/specs/workshop-engine.md` AC-22 (tap Bip in the Workshop levels), `docs/specs/game-shell.md`.

## Summary

PR-H2 ships the **shared chrome kit** the game adaptations (H3+) will mount: a Phaser overlay in the Workshop's look with two big buttons, **back to the games room** and **Bip** (tap Bip for help), plus a registry of the expected Hebrew hint voice keys. **Shadow Match is the one proof game** migrated onto it: it loses its `hud-help` button and help card and gets tap-Bip instead. Every other game is unchanged and keeps `hud-help`.

## Owner and lead decisions

- **Decided by the owner (2026-12-01):** Q5 of the home plan — sequencing P1.1 (#128) → PR-H1 (#129) → **PR-H2** → P2 → PR-R → packs; game adaptations are a second lane (H3+).
- **Decided by the owner (2026-12-01):** Q1 — a game adaptation is "finished" = reskin + **Bip help** + no known bugs.
- **Decided by the owner (2026-12-01, workshop-engine AC-22):** no ear button; a tap on Bip wiggles him and plays the goal hint.
- **Decided by the owner (2026-12-01):** the Workshop is the home; the world map is the games room behind its door (H1).
- **Confirmed by the lead (2026-12-02 04:15), following Maor's plan:**
  1. **Frame** = a Phaser overlay reusing the existing Workshop art (the Workshop button/panel helpers and the robot). No new art.
  2. **Kit buttons** = back-to-games-room + Bip help, a fixed **72 game px** (16 px from the edges), in the same corners as the Workshop HUD, on the landscape tablet sizes.
  3. **H2 ships the kit and migrates ONE proof game: Shadow Match** (`ShadowScene`).
  4. **Migrated games** replace `hud-help` with tap-Bip; **unmigrated games keep `hud-help`**. The ear button is gone in migrated games.
  5. **Bip help** = a wiggle plus that game's Hebrew hint VO, the **same line for both profiles**. A tap hits only **Bip's own area**; it never steals a tap from the game.
  6. **No new media in H2.**
  7. A new module **`src/ui/chromeKit.ts`** wraps the existing `hud.ts` pieces (no rewrite of every HUD class).
  8. **No parent pill in the kit** (the parent stays on the workshop home). A balance chip goes **only** through `isTimeEarningEnabled()`; time earning is paused, so it is hidden now. The setting, ratios and caps are not touched.
- **Confirmed by the lead (2026-12-02 04:15):** hint keys are `vo-he-game-<game-id>-hint` (kebab-case, `VOICE_ID_RE`); Shadow Match's is `vo-he-game-shadow-match-hint`. The clips are **not recorded yet** (Gemini's TTS run, branch `media/home-game-hints`, around 10:15 on 2026-12-02): H2 builds against the expected keys and a missing clip means **wiggle only, no error, no console error**. The real clip entries are wired later, in the media PR's follow-up. No placeholder audio.
- **Interpretation (implementer's call, open for review):** "the same corners as the Workshop HUD" = **back in the top-left corner** (the hub's and L1's `backButtonPlacement`) and **Bip in the bottom-right corner** (L20's `ROBOT_POS` side), each 22 CSS px from the visible canvas edge. Both mirror in nothing: the corners are the same in both orientations.
- **Open item for the lead:** the lead's brief says **20** approved hints; the repo catalog (`PickerGameId`, `src/ui/picker/pickerModel.ts`) has **19** games. H2 registers the 19 catalog ids and invents none; the 20th id is added with one line when it is named.

## Learning goals

- **Age 2 / age 5:** none new (chrome). Help gets easier to find: one big, friendly Bip instead of a small text button.

## Mechanic

1. **Kit mount.** `mountChromeKit(scene, opts)` (`src/ui/chromeKit.ts`) draws, above the game and below nothing the game owns: a **back button** (the Workshop `makeButton` look, arrow icon) in the top-left corner and **Bip** (the Workshop robot art) in the bottom-right corner of the visible canvas. Each tap target is a fixed 72 game px square, 16 px from the edges (`kitPlacement`, pure, re-fitted on resize). It loads the robot art through the existing `loadEggAssets(…, ['robot', 'robot-blink'])` and tolerates it missing (drawn placeholder).
2. **Back.** A tap on the back button calls the game's `onBack`; for Shadow Match that is today's `goBack()`: audio stopped, store persisted, iris transition to `MapScene` (the games room).
3. **Bip help.** A tap inside Bip's rectangle (and nowhere else) wiggles him (one guarded ±5° tween, never stacked, same numbers as the Workshop's `wiggleRobot`) and plays the game's hint line `vo-he-game-<game-id>-hint` in Hebrew, the same line for both profiles, through the shared audio manager. **A missing clip** (the key is not delivered in the voice manifest, or the clip cannot be played) is not an error: Bip wiggles, nothing else happens, nothing is thrown or logged to the console, and the game's own speech is not cut. A delivered clip takes the floor from the current speech (like the Workshop's `onRobotTap`) and, for Shadow Match, the intro (when it was cut) and the cue play again after it; while a trial is being revealed or popping in, Bip only wiggles. Two overlapping hint taps resume the game only after the last (`createHintFloor`).
4. **Chip.** The kit can show the balance chip, and only when `isTimeEarningEnabled()` is true. It is not in the DOM while time earning is off (the default). There is no parent pill in the kit.
5. **hud.ts wrapping.** `RestaurantHud` gains two opt-outs (`backButton`, `helpButton`, both default `true`, so every other game is byte-for-byte unchanged). The kit's `kitHudOptions` (passed to the existing `setRestaurantChrome`) calls it with both off, and the bar starts to the right of the back button (`is-kit`): the star pill (and the chip, when allowed) stay in the DOM bar; back and help come from the overlay.
6. **Layout clearance.** The kit's corners are reserved: a game must keep its tap targets clear of both rectangles. Shadow Match's layout reserves a bottom band for Bip and keeps the speaker clear of the back button.
7. **Shadow Match** (`docs/specs/shadow-match.md`, AC-19): no `hud-help`, no help card, no ear button, no `he.shadow.help` playback; the kit's back replaces `hud-back`; Bip plays `vo-he-game-shadow-match-hint`. Everything else (rounds, hints, levels, leisure, PWA unsafe screen) is unchanged.

- **Input mode:** tap only.

## Difficulty curve and leisure

Not applicable (chrome). Leisure rules, time economy and the balance are untouched.

## Player journey

Profile → workshop → door → games room → Nature Lab → Shadow Match → (tap Bip: wiggle) → play → kit back → games room.

- Map building hit target: `getBuildingHit('nature-lab')` (unchanged), picker card `game-picker-shadow-match`.
- `data-testid`s: `star-count`, `leisure-balance` (only with time earning on); **gone in Shadow Match:** `hud-help`, `help-card`, `help-card-close`, `hud-back`, `parent-gate-btn`. Unmigrated games keep all of theirs.
- Hooks under `?e2e=1` (read only, no game action): `getShadowInfo()` gains `kit: { ready, back, bip, bipWiggles, hintRequested }` (page CSS rectangles of the two buttons, the number of Bip wiggles started, and the hint line id last requested from audio or `null`); existing `getActiveScenes`, `getSpokenLines`, `seedTimeEarningEnabled`, `getBuildingHit`.

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | `kitPlacement` puts the back button in the top-left and Bip in the bottom-right of the canvas, each 72 game px square and 16 game px from the edges, whatever the canvas CSS scale, for the game sizes of 1280×800, 1334×800, 1280×853, 1920×1200 and 1024×768 screens | 1 | unit | @single-orientation | |
| AC-02 | Hint registry: `GAME_HINT_IDS` has one `vo-he-game-<game-id>-hint` per catalog game (`PickerGameId`, 19 today), every id matches `VOICE_ID_RE`, ids are unique, `gameHintLineId('shadow-match')` is `vo-he-game-shadow-match-hint`, and an unknown game id throws | 1 | unit | @single-orientation | |
| AC-03 | Help playback, French-first ladder: each tap `bipHelp` wiggles, then plays tap 1 the French help line 1 (`vo-fr-game-<game-id>-hint`, lang `fr`), tap 2 the French help line 2 (`-hint-2`), and tap 3 and later the game's Hebrew hint line in `he` (taking the floor from the current speech; the game is told through `onStart` / `onEnd`); the same ladder for age 2 and age 5, and a tap the game does not allow does not advance it | 1 | unit | @single-orientation | |
| AC-04 | Help playback, missing clip: French help (tap 1 and 2) needs no clip and always requests `fr` (device fr-FR TTS plays it when no clip is registered); on tap 3 a Hebrew clip that is not delivered plays the catalog's Hebrew text as device TTS, and with no clip and no Hebrew text, or a delivered clip whose playback rejects, `bipHelp` wiggles, makes no audio request in the first case, does not cut the game's speech, throws nothing and never calls `console.error` or `console.warn` | 1 | unit | @single-orientation | |
| AC-05 | Wiggle: one ±5° tween (yoyo, three swings) that never stacks while running and ends at angle 0 | 1 | unit | @single-orientation | |
| AC-06 | Chip and parent: the kit HUD shows the balance chip only when `isTimeEarningEnabled()` is true, never a parent pill, and `RestaurantHud` with default options still shows back, help and chip exactly as before (unmigrated games unchanged) | 1 | unit | @single-orientation | |
| AC-07 | Layout clearance: for 2 to 6 silhouettes in both game sizes (1280×800, 800×1280), no Shadow Match tap target or the speaker overlaps the back or Bip rectangle (at each viewport's own CSS scale (the five tablet windows and the two phone windows 360×800 and 412×915)), and every silhouette stays at least 64 CSS px and inside the screen | 1 | unit | @single-orientation | |
| AC-08 | Shadow Match has no `hud-help`, `help-card`, ear button or `hud-back`; the kit's two buttons are present 72 game px, inside the canvas; a tap on a silhouette still answers and one on Bip never does; checked at the landscape windows 1280×800, 1334×800, 1280×853, 1180×820 and 1024×768 | 1 | e2e | @single-orientation | `getShadowInfo` (`kit`) |
| AC-09 | Tap Bip three times in Shadow Match (its Hebrew clip `vo-he-game-shadow-match-hint` is delivered by #142) once the trial takes taps: Bip wiggles (`kit.bipWiggles` rises), `kit.hintRequested` becomes `vo-fr-game-shadow-match-hint`, then `vo-fr-game-shadow-match-hint-2`, then `vo-he-game-shadow-match-hint`, and the three lines are spoken (`fr`, `fr`, `he`), the game's trial is untouched (tries unchanged), and the page logs no console error and no page error. The missing-clip path is AC-04 (unit) | 1 | e2e | @single-orientation | `getShadowInfo`, `getSpokenLines` |
| AC-10 | Back: a real tap on the kit's back button in Shadow Match opens `MapScene` (the games room), not the workshop and not the profile select | 1 | e2e | both | `getShadowInfo`, `getActiveScenes` |
| AC-11 | Full real-tap journey: profile → workshop → door → games room → Nature Lab → Shadow Match → tap Bip → one correct tap → kit back → games room | 1 | e2e | both | `getMysteryEggInfo`, `getBuildingHit`, `getShadowInfo`, `getActiveScenes` |
| AC-12 | Unmigrated games keep `hud-help`: the existing restaurant, hiding, sorting, picnic, balloon, colouring and HUD specs still tap `hud-help`; their help line follows the same French-first ladder (tap 1 `vo-fr-game-<slug>-hint`, tap 2 `-hint-2`, tap 3 and later `vo-he-game-<slug>-hint`), so those specs expect the French id on the first tap | 1 | e2e | @single-orientation | |
| AC-13 | Time chip in Shadow Match: with time earning off (default) there is no `leisure-balance` and no parent pill; with it seeded on the chip shows, and the chip and star pill stay clear of both kit buttons at 1280×800, 820×1180 and 768×1024 (the bar is inset from the letterboxed canvas's left edge, not the viewport's). The letterbox now shows the shared scene backdrop (`#scene-backdrop`, game-shell AC-35, covering the viewport); the chip row is still inset from the canvas, not from the backdrop | 1 | e2e | @single-orientation | `seedTimeEarningEnabled` |
| AC-14 | No new media and no registry collision: H2 adds no manifest entry and no file under `public/` (no `vo-fr-ws-l20-one-bell` added); exactly the 8 hint ids that #142's clips match by name are delivered (`bubbles`, `letter-monster`, `magic-magnet`, `number-bridge`, `potion-lab`, `shadow-match`, `travel-suitcase`, `word-train`), each from one manifest entry, and the other 11 keys are not (their games wiggle only) | 1 | unit | @single-orientation | |
| AC-15 | Device check on the tablet: Bip reads as a friendly big helper in the corner, the wiggle looks right, back and Bip are easy to hit with a small hand in both orientations | 1 | device | both | |
| AC-16 | French-first help text: every catalog game and the Wardrobe has two different French help lines (`helpTextFr`, the short hint, and `helpTextFr2`, a more explicit rephrasing, both required by the content schema; Bubbles and the Wardrobe, which have no catalog file, keep theirs in `gameHints.ts`), with no Hebrew in them, a French line id per step that matches `VOICE_ID_RE`, and Memory has `helpTextHe` for the Hebrew step | 1 | unit | @single-orientation | |

## Art, animation, and audio

No new media. Art: the Workshop's drawn button helper and arrow icon, and the robot (`robot`, `robot-blink`) already in `mysteryEggAssets.json`. Animation: the ±5° wiggle and the robot's idle blink. Voice: **H2 adds no clip** (the French help lines play on device TTS). The hint keys below are registered as expected ids; a key counts as delivered once its entry exists in the voice manifest, with no code change. #142 (20 Hebrew game-hint clips) delivers 8 of the 19 keys by exact name, Shadow Match's included; its other slugs differ from the keys (e.g. `vo-he-game-restaurant-hint`), and aliasing or renaming them is deferred to H3.

| lineId | lang | Text (Hebrew, feminine singular) | Trigger |
|---|---|---|---|
| `vo-fr-game-<game-id>-hint` and `vo-fr-game-<game-id>-hint-2` (every game; the hud-help games use their hint slug instead of the game id) | fr | The catalog's `helpTextFr` / `helpTextFr2`. No clip is recorded: device fr-FR TTS plays them until a clip is registered under the same id | tap 1 and tap 2 on Bip |
| `vo-he-game-<game-id>-hint` (19 ids; `vo-he-game-shadow-match-hint` for Shadow Match) | he | #142's recorded clips (8 keys delivered today); a key without a clip plays the catalog's Hebrew help text as device TTS | tap 3 and later on Bip |

## Out of scope

Per-game reskins (H3+), migrating any second game, a parent pill, a time UI beyond the gated chip, new art, new or placeholder audio, wiring the real clip entries and hashes, level packs, P2, PR-R, any save migration or backward-compat work, changing time ratios or caps, enabling time earning.

## Changelog

- `2026-12-02` — new spec for PR-H2 from the lead's go (04:02) and the confirmed decisions 1–8 (04:15), which follow Maor's 2026-12-01 home plan. Corner choice (back top-left, Bip bottom-right) is the implementer's call, open for review; the catalog has 19 games, not 20 — recorded as decided by the owner via the lead, no re-approval
- `2026-12-02` — after merging main (#142, 20 Hebrew game-hint clips): 8 hint keys are delivered by exact name, Shadow Match's included; AC-09 now checks the delivered path (wiggle + `vo-he-game-shadow-match-hint` requested and spoken) and AC-14 pins the 8 delivered ids; the missing-clip fallback stays covered by AC-04 with an undelivered catalog key. Aliasing #142's other slugs is deferred to H3 (Gemini review on #134)
- `2026-12-02` — the `is-kit` bar is inset from the letterboxed canvas (`--kit-canvas-left`, kept by the kit overlay on mount and resize), not the viewport: at 820×1180 and 768×1024 the chip row overlapped the back button; AC-13 now covers those two windows and 1280×800 (Gemini review on #134)
- `2026-12-02` — AC-08 orientation corrected to `@single-orientation` (seven explicit windows under one project); the overlay's `destroy()` also destroys the back button and Bip (Gemini review nits on #134)
- `2026-12-05` — French-first (Maor, 2026-12-05 14:38): Bip's help is a ladder, French help, French help, then the Hebrew clip on the 3rd help and later (AC-03, AC-04, AC-09, AC-12, new AC-16). The ladder starts over for another game or after two minutes without a help tap. French text lives in the catalog (`helpTextFr`, `helpTextFr2`, required); French lines have no clip yet and play on device fr-FR TTS. Parent area and menus stay Hebrew
- `2026-12-05` — AC-13: the letterbox shows the shared scene backdrop (game-shell AC-35); the e2e also checks that `#scene-backdrop` covers the viewport. The chip row stays inset from the canvas
- `2026-12-08` — the owner: chrome buttons properly sized on the girls' tablet. AC-01 and AC-08: a fixed 72 game px (16 px margin) replaces "at least 96 CSS px", which grew the buttons whenever the canvas was scaled down; landscape sizes only (game-shell AC-33).

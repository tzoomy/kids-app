# `mystery-egg` — Mystery Egg (Workshop mission 1.1 prototype)

Status: **approved** (Maor approved this one-mission prototype task on 2026-11-25 20:57 Asia/Jerusalem; the brief is the spec).
Pass in progress: **1** (read by `npm run check:ac`).

Design sources (kept outside the repo): the story bible and the Workshop GDD v0.3 (mission 1.1, "the sleeping baker cat"). The lighthouse ring in the old mockups is replaced by nest, egg, and robot heart.

## Summary

A one-mission, tablet-first prototype of the Machine Workshop. The child sees the Mystery Egg in its nest, opens the Workshop, meets a sleeping baker cat (Monsieur Moustache), and builds a tiny chain-reaction machine: she drags the missing ramp piece into the one glowing slot, presses the big green Play button, and the ball rolls down the ramp and rings the bell that wakes the cat. Success lights exactly one of the robot's five heart slots, puts a feather in the nest, and makes the egg glow brighter. The game needs no reading; the French request and the Hebrew robot help are voice only.

## Learning goals

- **Age 2:** none (the Workshop is Elli's world; Shai's playroom is a separate, later design). The entry is a single prototype button for the age-5 profile's tablet check; both profiles can open it.
- **Age 5:** cause and effect (a rolling ball rings a bell), spatial reasoning (which piece fits the gap), persistence after a failed run, and French listening ("Monsieur Moustache dort ! Il doit faire les croissants !"). The Hebrew robot help explains the request, never the solution.

## World and why

- **World:** none yet. This is a separate prototype entry on the map (a big egg button), not one of the worlds in `src/content/worlds.json`, so no existing world, picker, or station changes. **Open decision for the owner:** where the Workshop world lives on the map once the prototype is accepted (see `docs/PENDING-DECISIONS.md`).
- **Why:** it is the frame story's first playable slice (`docs/WORLDS.md` direction pending).
- **Decided by the owner (2026-12-01):** since PR-H1 the hub (`MysteryEggScene`) is the app's home screen after the profile pick and the world map is the games room behind a door in it; Workshop play counts as learning time when time earning is on. The criteria are in `docs/specs/home-workshop.md`; this mission's journey and criteria are unchanged apart from the entry (profile → hub directly).

## Mechanic

One mission (id `1.1`), four views:

1. **Hub** (`MysteryEggScene`): the egg in its nest (art id `egg-nest-N`, `N` = glow level), the bunny (Lumi, placeholder), the robot (Bip, placeholder), the capybara, the 5-slot robot heart panel, and one big Workshop button. A back button returns to the map.
2. **Intro** (first overlay of `MysteryEggBuildScene`): the sleeping cat and the picture-only goal card (ball, dotted arrow, bell, awake cat). The French request line plays. A big go button starts the build.
3. **Build** (Matter.js scene, physics enabled for this scene only): a fixed shelf, a fixed bell, a bed, and ONE glowing empty slot. A tray at the bottom holds three big parts: red ball, ramp piece, bell. The child drags a part with a real pointer drag. **Free placement (changed 2026-11-29, `docs/specs/workshop-free-placement.md`):** the ramp can be dropped ANYWHERE legal and stays there; within about 48 CSS px of the glowing slot it snaps in (soft magnet, Voronoi between slots). A drop that overlaps the shelf, table, wall, floor, pit wall, the bell, the ball start, the bed, another part, or the edge of the board is rejected: the ramp slides back to its last legal spot, else to the tray (no nudging, no text). Only the ramp piece is placeable; the ball and the bell in the tray are decoys in mission 1.1 and always glide back to the tray (harmless, no penalty). A placed ramp can be dragged out again. Parts are grabbed by invisible pads of at least 48 CSS px. The older 160 game px snap rule (`snap.ts`, `resolveDrop`) stays as the socket rule of the Workshop L20 scene. The slot glow is the marker; the marker policy (always shown in L1) and the attempt counter are shared with the other Workshop levels.
4. **Play:** the big green Play button runs the physics at a fixed 60 Hz timestep (deterministic: outcomes depend on step counts, not on frame times). The ball rolls off the shelf; with the ramp placed it rolls down the ramp and rings the bell. Failure (the ball misses, falls out, stops, or times out after 10 s of simulated time) resets the ball to the shelf; placed parts stay where they are. No buzzer, no "wrong" message.

**Help ladder (explicit order):** tapping the robot (Bip, bottom right; intro and build) gives **Hebrew help** at any time: he wiggles and plays the goal hint `vo-he-robot-help-1` (decided 2026-11-25; the ear button was replaced by this tap, decided by Maor 2026-12-01, so no ear button is rendered; the tap is not a ladder step, so it never counts as a failed run and never shows the pointer). The intro's own automatic French lines: the story plays first, then the request `vo-fr-instruction` follows once by itself; if Go is tapped before the story ends, the story is cut and the request plays as the build starts (a pure sequencer, `src/games/mysteryEgg/introVoice.ts`, so it is never skipped and never doubled). **The bunny** replays `vo-fr-instruction` at any time (intro and build) and cuts whatever line is playing first; it is the only way to hear the French request again. Failed runs cost nothing. The **2nd failed run** plays the Hebrew *goal hint* `vo-he-robot-help-1` (feminine singular, explains the request, never the solution; no pointer). The **next failed run, and every later one,** plays the *glowing-slot hint* `vo-he-robot-help-2` (the GDD's hint step 3; it stays the last rung) together with a visual pointer pulsing at the empty slot; the pointer stays until the ramp is placed. A failed run that passed close to the bell and has no hint due plays `vo-fr-presque`. **Voice rules (tablet fixes, AC-21, AC-23):** only one clip plays at a time; a line interrupts the current clip, except the Bravo line (`vo-he-win-bravo` since 2026-12-02, before `vo-fr-success`), which queues behind the cat's `vo-fr-cat-croissants` so the cat line is heard to the end; in-game lines play at 1.2x with natural pitch (`speech.ts`: `GAME_SPEECH_RATE`, `voicePlayMode`).

**Ramp art (AC-22):** the ramp's physics body is the silhouette of `part-ramp.webp`, so the ball rolls on the painted slope. **Success:** the cat wakes (sprite strip `cat-wake` or a tween), croissants and confetti are drawn, a feather flies to the nest, the egg glows brighter, and exactly one robot heart lights up. Progress is saved the moment the bell rings, then a big continue button returns to the hub, which shows the lit heart, the brighter egg, and the feather in the nest. Replaying the mission never lights more than one heart.

**Input mode:** drag (build), tap (everything else). Tap targets are at least 96 px in game coordinates on a 1280x800 canvas.

**Missing media:** all art and voice files belong to the Gemini agent's PR (`feat/mystery-egg-assets`). Until they land, the game draws placeholder shapes, plays short synthesized chimes for sfx, and plays a short chime for missing voice lines. There is no speech bubble: the speaker animates while its line plays (`docs/specs/game-shell.md` AC-31). The loader tolerates missing files without errors, so the real files drop in with no code change. Contract: `docs/specs/mystery-egg-assets.md`.

## Difficulty curve

Not adaptive in this prototype (fixed Tier 1, one mission). No leisure earning, no learning session, no adaptive skill key. The help ladder is a fixed default (see Mechanic).

## Leisure

The prototype neither earns nor spends leisure time (no `LearningSession`, no `LeisureSession`, `earnsLeisure` not applicable).

## Player journey from the map

Profile → tap the big egg button on the map → hub → tap Workshop → intro → tap go → drag the ramp into the glowing slot → tap Play → success → tap continue → hub with 1 lit heart → back to the map.

- Map building hit target: not used (the entry is a DOM button, like the wardrobe; no `getBuildingHit`).
- `data-testid`s (DOM): `mystery-egg-btn` (big egg button on the map HUD).
- Seed and read hooks under `?e2e=1` (seed persisted state or read state only; no game actions, no scene navigation):
  - `getMysteryEggInfo()`: read-only snapshot of the active Mystery Egg scene (view, hearts, egg level, feather, failed runs, hint state, slot state, part positions, `markersVisible`, `failedAttempts` and the placed `ramp` pose (additive, 2026-11-29), and page-CSS-px rectangles of every tappable target: `workshopBtn`, `backBtn`, `goBtn`, `playBtn`, `robot` (Bip's tap target; replaced `earBtn`, 2026-12-01), `continueBtn`, `slot`, `bunny`, and the tray parts `ball`, `ramp`, `bell`); `null` when no Mystery Egg scene is active. Rectangles of the map's and the board's buttons are reported only once the button is tappable (AC-28).
  - `seedMysteryEggProgress(seed)`: writes the active profile's Mystery Egg progress key only (seed only; call on the map).
  - Existing shared hooks used: `getActiveScenes`, `getSpokenLines`, `getGameSize`.
- Scene keys: `MysteryEggScene` (hub), `MysteryEggBuildScene` (intro, build, play, success).

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | Full real-tap journey: profile → egg button on the map → hub → Workshop → intro → go → drag the ramp into the glowing slot → Play → success → continue → hub with 1 lit heart, a brighter egg and a feather; the lit heart is still there after a reload | 1 | e2e | @single-orientation | `getMysteryEggInfo`, `getSpokenLines`, `getActiveScenes` |
| AC-02 | Socket snap rule (`snap.ts`, used by the Workshop L20 sockets; mission 1.1 itself uses the soft magnet of `workshop-free-placement`): a part dropped within the generous radius of a compatible slot snaps to the nearest such slot | 1 | unit | @single-orientation | |
| AC-03 | Socket rule: a part the slot does not accept, or a slot that is occupied, returns to the tray; the socket rule's radius is a limit of that rule only. **Changed meaning (2026-11-29):** in mission 1.1 a ramp dropped far from the slot no longer returns, it STAYS if the spot is legal and returns only on an illegal drop (`workshop-free-placement` AC-01, AC-04) | 1 | unit | @single-orientation | |
| AC-04 | Persistence: save and load round-trip under a versioned, per-profile key | 1 | unit | @single-orientation | |
| AC-05 | Persistence: corrupt JSON, a wrong version, wrong types, or unknown mission ids fall back to the empty state or are repaired, and never throw | 1 | unit | @single-orientation | |
| AC-06 | Completing mission 1.1 lights exactly 1 heart and one feather; completing it again is idempotent (still 1 heart) | 1 | unit | @single-orientation | |
| AC-07 | Run tracker: each failed run increments the fail counter, the ladder rung is due on the 2nd failed run (help-1, no pointer) and on the 3rd and every later one (help-2, with the pointer), a success never counts as a failure, and the tracker does not touch the parts placement | 1 | unit | @single-orientation | |
| AC-08 | Run outcome: ringing the bell is a success; the ball leaving the board, coming to rest away from the bell, or running out of simulated time is a failed run | 1 | unit | @single-orientation | |
| AC-09 | Headless physics at a fixed 60 Hz step: the ramp in the slot rings the bell in every jittered run (±2 px); the empty slot never does; identical runs give identical results | 1 | unit | @single-orientation | |
| AC-10 | A failed run resets the ball to the shelf and moves no part (a placed ramp stays in the slot: unit; in the e2e every part stays in the tray). The help ladder is explicit: the 2nd failed run requests the Hebrew goal hint `vo-he-robot-help-1` (no pointer); the next failed run (and every later one) requests the glowing-slot hint `vo-he-robot-help-2` together with a pulsing pointer at the empty slot, which goes away once the ramp is placed | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo`, `getSpokenLines` |
| AC-11 | Tapping the robot, in the intro and in the build view, gives Hebrew help: Bip wiggles and plays `vo-he-robot-help-1` (speech spy), not the French instruction; no ear button is rendered (no `earBtn` rect); it is not a ladder step (failed-run counter and pointer untouched); the tap target is at least 48 CSS px (decided by Maor, 2026-12-01); a press that lands on a part (a ramp lying over the robot) picks the part up and plays no hint | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` (`robot` target, replaces `earBtn`), `getSpokenLines` |
| AC-12 | The ball or bell dropped anywhere (even on the slot) returns to the tray and the board is unchanged. **Changed meaning (2026-11-29):** the ramp dropped far from the slot STAYS where it was dropped when legal, an illegal drop slides back to its last legal spot, a drop within about 48 CSS px of the slot snaps | 1 | e2e | @single-orientation | `getMysteryEggInfo` |
| AC-13 | Replay: with a seeded completed mission the hub shows 1 lit heart, the brighter egg and the feather, and winning again keeps exactly 1 heart | 1 | e2e+seed | @single-orientation | `seedMysteryEggProgress`, `getMysteryEggInfo` |
| AC-14 | The asset manifest `src/content/mysteryEggAssets.json` parses with zod and contains exactly the agreed ids (41 incl. Gemini's extras from PR #108, plus the 38 game shell ids of `docs/specs/game-shell.md`); every `vo-*` has a transcript and a language; the sprite entries have frames, w and h (fps for `cat-wake` and `robot-blink`); display sizes are half of the 2x file px; the heart-panel socket geometry | 1 | unit | @single-orientation | |
| AC-15 | The asset loader tolerates missing files: a failed key is marked missing, lookups fall back to placeholders without throwing, URLs respect the Vite base, and sprite frame data is read from the manifest, never hardcoded | 1 | unit | @single-orientation | |
| AC-16 | The existing map and games still open (the egg button is additive): the smoke journey passes and the egg button does not cover a world building | 1 | e2e | @single-orientation | `getBuildingHit` |
| AC-17 | Device check: touch drag and tap, 60 fps on the family tablet, audible voice once Gemini's files land, visuals | 1 | device | both | |
| AC-18 | The French request always plays: Go tapped before the story line ends cuts the story and requests `vo-fr-instruction` as the build starts, exactly once (no late chained second request) | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo`, `getSpokenLines` |
| AC-19 | The bunny (a big tap target, also during the intro) replays `vo-fr-instruction` at any time and cuts any playing line first; the robot tap stays Hebrew (`vo-he-robot-help-1`) | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` (`bunny` target), `getSpokenLines` |
| AC-20 | Normal flow: the story plays, then `vo-fr-instruction` follows once by itself; nothing but the bunny replays it | 1 | unit | @single-orientation | |
| AC-21 | One voice at a time: two voice clips never play at once. A plain play interrupts the current clip (and drops queued lines), a queued line waits for the current clip to END and for lines queued before it, an interrupt or `stopAll` drops the queue. At the cat wake `vo-fr-cat-croissants` plays out and the Bravo line `vo-he-win-bravo` (was `vo-fr-success` until 2026-12-02) queues behind it (every other line interrupts); the cut clip is muted as well as paused | 1 | unit, e2e | @single-orientation | `getSpokenLines` |
| AC-22 | The ball rides ON the painted ramp: `RAMP_POLY` is the convex silhouette of `part-ramp.webp` (measured on its alpha), the body's top edge matches the painted top surface within 3 px along its whole width, a rolling ball stays one ball radius (+-3 px) off the painted slope and never sinks into it, and the ball art is scaled so its visible disc has the physics diameter; the headless physics set (ramp reaches the bell for every jitter, empty slot never does, deterministic) still holds | 1 | unit | @single-orientation | |
| AC-23 | In-game speech (mission voice and help lines of the build scene) is requested at `GAME_SPEECH_RATE = 1.2`; the voice provider applies the request's rate as `playbackRate` with `preservesPitch = true` set explicitly (a request without a rate plays at 1.0); the speech spy records the requested `rate` | 1 | unit, e2e | @single-orientation | `getSpokenLines` |
| AC-24 | The drawn placeholder of the ramp (while `part-ramp.webp` is missing) is the whole `RAMP_POLY` silhouette (all 8 vertices, in order; `rampPlaceholderShape`), with its shading derived from the outline and inside it, never from fixed vertex indices | 1 | unit | @single-orientation | |
| AC-25 | The speech spy logs where a Mystery Egg line really came from: `clip` when the ogg played (while it plays and after it ended), `chime` when the file is missing or fails to play (the placeholder chime), `tts` only when device speech synthesis took over (a line that is not a Mystery Egg voice id) | 1 | unit | @single-orientation | `getSpokenLines` |
| AC-26 | In the success flow the Continue button appears only after the Bravo line `vo-he-win-bravo` (was `vo-fr-success` until 2026-12-02) has finished (250 ms later, never before 0.7 s after the request), and at the latest 8 s after the request when the clip is missing, fails or never ends; a missing clip (chime) keeps it quick. Only the button's timing changes | 1 | e2e | @single-orientation | `getMysteryEggInfo`, `getSpokenLines` |
| AC-27 | The Continue timers never outlive their purpose: whichever path wins (the Bravo line ending or the 8 s cap) clears the other timer so `show` runs exactly once and no timer is left, a line that settles after the cap schedules nothing, and `cancel` (called on scene shutdown and restart) clears both so nothing fires after leaving | 1 | unit | @single-orientation | |
| AC-28 | A button's rectangle is reported by the read hook only once it is really tappable: Phaser lists a new interactive object for hit tests at the scene's next frame, so a tap in the same frame as the Continue button's creation was lost (`EggButton.ready`, set on the scene's next `update`). The e2e fires one tap in the same task as the first report of `continueBtn` and must leave the success view | 1 | e2e | @single-orientation | `getMysteryEggInfo` |

## Art, animation, and audio

All media belong to the Gemini agent (`feat/mystery-egg-assets`); this change adds code only. Paths, ids, kinds and sizes are frozen in `docs/specs/mystery-egg-assets.md` and `src/content/mysteryEggAssets.json`. Art: `public/art/mystery-egg/<id>.webp` (static WebP with alpha at 2x). Audio: `public/audio/mystery-egg/<id>.ogg` (Opus mono).

### Pass 1 — working game

- Placeholder behaviour for missing art: Phaser-drawn shapes. Missing sfx: short WebAudio synthesized beeps and chimes. Missing voice: a short chime (no device TTS, no speech bubble; the speaker animates, game-shell AC-31).
- Animation: idle and reaction motion are Phaser tweens on whole images (bob, squash, wiggle). If a manifest entry has `kind: "sprite"` with `frames` and `fps`, it is loaded as a horizontal strip spritesheet (`w`,`h` are the single-frame size) and played.
- **Voice table** (placeholder behaviour: a chime until Gemini's file is in place; the speaker animates while a line plays, no speech bubble; transcripts from PR #108, Hebrew lines are feminine singular and do not name the child):

| lineId | lang | Text | Trigger |
|---|---|---|---|
| `vo-fr-story` | fr | Oh non ! Monsieur Moustache dort, et il n'y a pas de croissants ! | Intro start |
| `vo-fr-instruction` | fr | Réveille Monsieur Moustache ! Fais rouler la balle pour sonner la cloche. | In the intro after the story line (automatic, once), at build start if Go cut the story, and on every bunny tap |
| `vo-fr-presque` | fr | Presque ! | A failed run that passed close to the bell (no hint due) |
| `vo-fr-cat-croissants` | fr | (Mmm,) Mes croissants ! (Mmm,) Merci beaucoup ! | The cat wakes |
| `vo-fr-success` | fr | Bravo ! Tu as réveillé Monsieur Moustache ! | Not played since 2026-12-02: the feather landing says the shared Workshop bravo `vo-he-win-bravo` « כל הכבוד! » (`win-bravo-he`, `docs/specs/workshop-l2-l4.md`); the file stays |
| `vo-he-robot-help-1` | he | בואי נעיר אותו! הכדור, la balle, צריך לצלצל בפעמון, la cloche! | Goal hint: ladder rung 1 (the 2nd failed run) and every tap on the robot |
| `vo-he-robot-help-2` | he | שימי את הרמפה במקום שזוהר. | Glowing-slot hint, ladder rung 2 (with the pointer): the 3rd failed run and every later one |
| `vo-he-robot-breathe`, `vo-fr-robot-regarde`, `vo-fr-robot-aide` | he / fr / fr | Listed in the manifest only (fuller hint ladder, Pass 2) | not wired |

- **World and PWA wiring:** new `AppScreen` values `mystery-egg` and `mystery-egg-build` in `src/pwa/updatePolicy.ts` (unsafe for mid-game updates). No `entryGameId`, no `earnsLeisure` (not a world).

### Pass 2 — polish

Only after Maor approves the finished Pass 1: the real art, sprites, voices and sfx from the Gemini PR, polish of the tween motions, more missions, a deeper hint ladder (trajectory preview, ghost part, robot places a part), the naming moment, and the Workshop world on the map.

## Out of scope

Missions 1.2 to 1.7, rotation, the hint ladder beyond the two Hebrew hints (trajectory preview, ghost part, robot places a part, breathing line), the naming flow (Lumi and Bip are placeholders), Shai's playroom, the bonus goal, slow-motion replay, the parts book, generated challenges, sandbox, the hatching finale, recorded voices and art (Gemini's PR), and any change to existing games, worlds, or the picker.

## Open decisions for the owner

- **Decided by the owner (2026-11-25, via the team lead):** placeholder names Lumi (hero) and Bip (robot) are OK, until Elli chooses.
- **Decided by the owner (2026-11-25, via the team lead):** home entry placement: the big egg button on the map HUD stays as built.
- **Decided by the owner (2026-11-25, via the team lead):** the robot gives Hebrew help (`vo-he-robot-help-1`) at any time (first an ear button, a tap on the robot since 2026-12-01); the automatic ladder stays: 2nd failed run = goal hint (help-1), 3rd and later = glowing-slot hint (help-2) with the pointer, and help-2 stays the last rung.
- **Decided by the owner (2026-11-25, via the team lead):** heart mapping, one heart per mission: this prototype lights one heart for mission 1.1; the GDD ties heart gears to episodes (one step per episode, the first heart slot after episode 5).
- **Decided by the owner (2026-11-25, via the team lead):** in mission 1.1 the tray's ball and bell stay as tray parts (decoys) (the GDD tray was ramp, domino, spring).
- **Decided by the owner (2026-12-01):** after a workshop win, resume at the next available level per profile.

## Changelog

- `2026-11-25` — created from the approved task brief — substantive
- `2026-11-25` — manifest aligned with Gemini's media PR #108: sizes (display = half of the 2x files), `cat-wake` 6 frames at 8 fps, `robot-blink` 280x360 frames, `confetti` as a 6-frame particle strip, verified transcripts, 7 extra ids (`vo-fr-story`, `vo-fr-presque`, `vo-fr-robot-regarde`, `vo-fr-robot-aide`, `vo-he-robot-breathe`, `sfx-success`, `sfx-pop`), heart-panel socket geometry, robot idle = `robot-blink` frame 0 and `robot` for cheers; the voice table follows the new transcripts — minor (frozen ids extended additively, agreed with the Gemini agent)
- `2026-11-25` — Gemini's media PR #108 merged: the real files are wired (1x display, robot-blink frame 0 as the robot's idle still); the help ladder is explicit (2nd failed run: help-1 goal hint; 3rd and later: help-2 slot hint with the pointer; ear button replays the French instruction) — minor (hint timing was already an open decision)
- `2026-11-25` — the robot ear button now gives Hebrew help (`vo-he-robot-help-1`) instead of replaying `vo-fr-instruction` (AC-11 changed in meaning); the automatic ladder and the intro's French lines are unchanged; open decisions on names, entry placement, ladder, heart mapping and tray decoys marked decided — decided by Maor via the team lead, 2026-11-25; recorded without re-approval because the owner made the change
- `2026-11-25` — fix for the cross-review blocker on PR #109: the French request could be skipped when Go was tapped before the story ended, and nothing could replay it; AC-18 to AC-20 added (early Go plays the request once at build start; the bunny replays it in the intro and build view; normal flow plays it once); new read-hook target `bunny` in `getMysteryEggInfo` (a minor handle addition) — criteria added (substantive by the process rules), requested by the team lead as the fix for the blocker, so Status stays approved
- `2026-11-25` — Gemini's painterly art PR #110 merged: the ramp's physics body is now the convex wedge `RAMP_POLY` (unrotated) instead of a 26° plank, the glow and the drawn fallback use the same polygon; the transcript of `vo-he-robot-help-1` follows Gemini's final trimmed recording (Hebrew with the French key words "la balle" and "la cloche") — minor
- `2026-11-26` — the hub is replaced by the interactive world map of `docs/specs/game-shell.md` (the Workshop button `workshopBtn` is gone; the Workshop is entered by tapping `world-workshop`, after the first-visit intro and entry slides); the build scene and mission 1.1 are unchanged; AC-14 now counts the 38 game shell manifest ids and the save is v2 (v1 migrates) — minor (the shell spec is the draft that carries the substantive change)
- `2026-11-26` — tablet fixes after Maor's functional check (fix branch `fix/tablet-feedback`): AC-21 one voice at a time (the success line queues behind the cat line instead of cutting it), AC-22 the ball rides on the painted ramp (`RAMP_POLY` is now the art's silhouette, ball art scaled to its physics disc), AC-23 in-game speech at 1.2x; `getSpokenLines` entries carry the requested `rate` (additive hook field). Mission 1.1 logic is unchanged. Criteria added at the team lead's request after the tablet check; recorded without flipping the status, for Maor to confirm — substantive by the process rules
- `2026-11-26` — review nits of #116 and success timing (#117): the ramp placeholder is drawn from the full 8-vertex `RAMP_POLY` (AC-24); the speech spy logs `clip` / `chime` / `tts` truthfully (AC-25, additive `chime` value); the success Continue button waits for the Bravo line with an 8 s cap (AC-26; team-lead default, `docs/PENDING-DECISIONS.md`) — minor
- `2026-11-26` — e2e hardening and #117 nits (branch `fix/e2e-harden`): AC-27 the losing Continue timer is cleared and both are cancelled on shutdown; AC-28 the hook reports a button only once it is tappable (the lost Continue tap seen about 1 time in 4: a tap in the frame of the button's creation) — minor
- `2026-11-29` — free placement for mission 1.1 (`docs/specs/workshop-free-placement.md`, PR-A): AC-02 now names the socket rule (L20), AC-03 and AC-12 change meaning (a legal far drop of the ramp stays; illegal drops slide back; the ball and bell still return), the hint slot moved from (450, 440) to the measured region centre (440, 430), the read hook gains `markersVisible`, `failedAttempts`, `ramp` — substantive by the process rules; decided by Maor (GO 2026-11-29, relayed by the team lead), so Status stays approved
- `2026-12-01` — the Workshop voice manifest file `src/content/workshopVoiceAssets.json` (empty) is wired into `allAssetsManifest()` (workshop-engine AC-21); AC-14's manifest ids are unchanged because the file adds none — minor
- `2026-12-01` — P1.1 (engine, Task 12; decided by Maor, 2026-12-01 14:22: no ear button, tap the robot instead): the ear/help button is removed from the L1 build scene; a tap on the robot (also during the intro) wiggles him and plays `vo-he-robot-help-1`, still not a ladder step. AC-11 changes meaning (e2e now taps `rects.robot`); the read hook's `earBtn` rect is replaced by `robot` (minor hook change; target >= 48 CSS px). The ladder, the bunny and the hub robot are unchanged.
- `2026-12-01` — P1.1 (Task 12 fix, final review 2): a press on a part's grab pad wins over Bip's tap (a ramp dropped on the robot could not be lifted again); the L1 global pointerdown no longer treats Bip as a blocking object, and Bip's own handler yields to the same pad pick. AC-11 gains one sentence and one e2e (drop the ramp inside Bip's rect, lift it, then tap Bip). L1 legality (`L1_KEEP_OUTS`) is unchanged.
- `2026-12-01` — P2 (engine, Task 7): `machine.ts` is retired; AC-09 / AC-10 / AC-22 board physics now lives in `workshop/levels/l1.ts` and the engine (`WorkshopWorld`), with identical numbers (frozen golden, workshop-engine AC-23). No behaviour change.
- `2026-12-01` — PR-H1 (`docs/specs/home-workshop.md`): the hub is the home screen (profile → hub; the egg button in the games room comes back to it) and Workshop play is learning time; no AC of this spec changes — minor
- `2026-12-01` — the Workshop world now resumes at the next available level per profile after a win (additive `workshopLevel` save field; see `home-workshop.md` Mechanic 8, AC-13..AC-16); mission 1.1 and its criteria are unchanged — decided by the owner, recorded without re-approval
- `2026-12-02` — tablet feedback (Maor; lead-approved VO rewire, branch `fix/workshop-finale-vo-hud`): the success panel's Bravo line is the shared Workshop bravo `vo-he-win-bravo` (key `win-bravo-he`, as in L2–L4) instead of `vo-fr-success`; it keeps the queue-behind-the-cat rule and the Continue timing; AC-21 / AC-26 wording follows (voice id only); the in-level home button is now 58 CSS px drawn / 72+ CSS px hit (`docs/specs/workshop-features.md` AC-19) — minor

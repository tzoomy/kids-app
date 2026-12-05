# `home-workshop` — Bip's workshop as the home screen, a door into the games room (PR-H1)

Status: **approved** (Maor approved the H1 plan on 2026-12-01 at 17:08, Asia/Jerusalem, relayed by the team lead; product answers Q1–Q5 below).
Pass in progress: **1** (read by `npm run check:ac`).

Plan: `docs/plans/home-h1.md`. Media: Gemini's `media/home-games-room` @ `cad1295` (`src/content/homeGamesRoomAssets.json`: `prop-door-games`, `prop-door-games-open`, `bg-games-room`). Related specs: `docs/specs/game-shell.md` (the hub, `MysteryEggScene`), `docs/specs/mystery-egg.md` (mission 1.1), `docs/specs/parent-gate.md`, `docs/specs/workshop-l20.md` (deep links AC-22/AC-23).

## Summary

After the profile pick the child lands in Bip's workshop: the Mystery Egg hub (`MysteryEggScene`, the nest with its five worlds). A door stands in the workshop; tapping it opens it and leads into the **games room**, which is the existing world map (`MapScene`) on a new wooden-room backdrop. Every existing mini-game is reached from the games room exactly as before. Back from a game returns to the games room; back from the games room returns to the workshop. The parent button sits on the workshop screen (a tap opens the multiplication gate, then the settings), and Workshop play counts as learning time.

## Owner decisions

- **Decided by the owner (2026-12-01):** the Workshop (Bip's workshop, the Mystery Egg hub) is the home screen; the world map becomes the games room behind a door in the workshop.
- **Decided by the owner (2026-12-01):** Q1 — "finished" for later game adaptations = reskin + Bip help + no known bugs (not in H1).
- **Decided by the owner (2026-12-01):** Q2 — the games room IS the existing world map (`MapScene`) re-skinned, not a new room.
- **Decided by the owner (2026-12-01):** Q3 — the parent area stays on today's long press, now on the workshop (home) screen (superseded 2026-12-02: Maor dropped the hold; a tap opens the multiplication gate, then the settings, `docs/specs/parent-gate.md`); Workshop play counts as learning time that earns leisure time, the same as the learning games.
- **Decided by the owner (2026-12-01):** Q4 — the games-room door is open from the start (no unlock gate).
- **Decided by the owner (2026-12-01):** Q5 — sequencing: P1.1 (#128) → PR-H1 → PR-H2 → P2 → PR-R → packs; game adaptations are a second lane. H1 starts in parallel with the #128 review.
- **Decided by the owner (2026-12-01):** after a workshop win, resume at the next available level per profile.

## Learning goals

- **Age 2 / age 5:** none new (navigation). Workshop play now earns leisure time like the other learning games when the parent turns time earning on.

## World and why

- **Home:** Bip's workshop (the Mystery Egg frame story) is where the child starts; the learning games live in the games room behind its door.

## Mechanic

1. **Boot:** profile select → the workshop (`MysteryEggScene`). A profile pick while the app already runs (a game, the games room) also lands in the workshop. The first-visit intro slides of `game-shell` play here as before. Launch routes (`?level=N`, `#/workshop/N`, a `launchQueue` URL; N is any level config) still go straight to that Workshop level with no profile screen.
2. **Door:** `prop-door-games` stands on the right edge of the workshop board with its doorstep (anchor [110, 317]) at board (1200, 545), drawn at 0.7 of its nominal 220x320 board px (154x224) so it clears the five world tiles, the nest, the heart panel and the home button (team-lead/implementer call, open for Gemini's visual review). The tap target is the displayed door clipped at the bottom of the detective tile's tap rectangle (y >= 352) and widened leftwards into the empty wall to 192 board px: x 1085..1277, y 352..547 board px (192x195), at least 96 CSS px in both dimensions at every supported window (CSS px per board px: 1280x800 = 1, 800x1280 = 0.625, 1180x820 = 0.922, 820x1180 = 0.576, 768x1024 = 0.5; at 820x1180: 110.6x112.4 CSS px), so it never overlaps a world's tap rectangle. A tap counts only when the map is interactive (phase `map`: not during the intro, the entry slides, the walk or a piece flight) and only once: the door swaps to `prop-door-games-open`, a tap sound plays, and about 350 ms later the games room fades in. There is no unlock condition.
3. **Games room:** `MapScene` with `bg-games-room` (1280x800 at 1x) cover-scaled behind the buildings (landscape 1:1; portrait 800x1280 scale 1.6, the visible source is x 390..890, full height). A missing file falls back to the old drawn backdrop. Buildings, labels, pickers, the bear and the HUD stay as they were, except: the big egg button (`mystery-egg-btn`) now leads back to the workshop (aria-label `חזרה לסדנה של ביפ`) and the switch-profile pill is no longer in the games room.
4. **Back:** every game's back returns to the games room (unchanged: games return to `MapScene`). A game opened from a house's station trail or from the Leisure Corner picker reopens that trail or picker on the games room (one-shot, rebuilt from the current state); closing it shows the bare games room. Direct single-game worlds (Art Studio, Memory), the Wardrobe and the egg button leave the bare games room. The games room's egg button returns to the workshop; the workshop's home button (canvas, top-left) returns to the profile select.
5. **Parent:** the workshop shows a top bar (`home-chrome`) with the parent button (`parent-gate-btn`): a tap opens the multiplication gate, and a correct answer opens the settings (`docs/specs/parent-gate.md`). The bar mounts only once the workshop's art is decoded and the map is built (never during the load), so a main-thread stall while it decodes cannot swallow a tap. The balance chip shows only while time earning is on. Closing the parent area returns to the screen it was opened from (the workshop or the games room). The games room keeps its own parent button.
6. **Learning time:** the screens `mystery-egg` (the workshop hub) and `mystery-egg-build` (every Workshop level scene) are learning-time screens. While one is showing and a profile is selected, a learning session ticks once per second with the shared leisure engine (idle window, hidden tab, daily cap and ratio unchanged). Nothing accrues while time earning is off (the default), on the games room, or on the parent screen.
7. **Update policy:** a waiting PWA update may apply on `profile`, `map` (the games room) and `mystery-egg` (the workshop home); every other screen defers, as before.
8. **Workshop level progression:** the Workshop world opens the level the profile resumes at, not always level 1. The resume point is the additive v2 field `workshopLevel` of the profile's save (absent = the first level); the available levels are the Workshop level configs (`src/content/workshop-levels/l<NN>.json`, one generic scene `WorkshopL<n>Scene` each; registry `src/games/mysteryEgg/workshop/levels/index.ts`, read by `src/games/mysteryEgg/workshopLevels.ts`), so a level adds one config file and no number is hardcoded. Today the chain is L1 → L2 → L3 → L4 (`docs/specs/workshop-l2-l4.md`). `PREVIEW_LEVELS` (the `?level=N` routes) is every level config. Winning the resume level sets `workshopLevel` to the next available level; a win of the last level sets it to last + 1, which means "finished": the Workshop world then opens the end screen (`WorkshopFinishedScene`, its home button goes back to the hub) instead of replaying the last level, and later wins change nothing. A win of any other level (the `?level=N` preview) never rewrites it. A stored level that is no longer available falls back to the largest available one below it, else the first (a stored level past the last one is "finished"). World levels, hearts, pieces and the save version are unchanged. Read hook: `getMysteryEggInfo().map.workshopLevel`.

- **Input mode:** tap only.

## Difficulty curve

Not applicable (navigation).

## Leisure

See Mechanic 6. Mistakes never reduce the balance; balances never mix across profiles (the engine is unchanged).

## Player journey

Profile → workshop (intro slides on the first visit) → tap the door → games room → a world building → a game → back → games room (the world's trail is open again) → close the trail → egg button → workshop.

- Map building hit target: `getBuildingHit(<world-id>)` (unchanged, in the games room).
- `data-testid`s: `home-chrome` (new), `parent-gate-btn`, `leisure-balance`, `mystery-egg-btn` (now "back to the workshop"), `hud-back`.
- Hooks under `?e2e=1` (seed and read only): `getMysteryEggInfo()` gains `rects.gamesDoor` (the door's page rectangle, once the map is ready) `map.door` (`'closed' | 'open'`) and `map.workshopLevel` (the level the Workshop world opens) on the workshop hub; `emitGamesDoorPointerDown()` (emits the door zone's `pointerdown` past input hit-testing, so AC-03's guard is exercised while the intro overlay covers the zone; a no-op returning false in phase `map`, so it can never open the door); existing `getActiveScenes`, `getBuildingHit`, `seedTimeEarningEnabled`, `seedMysteryEggProgress`.
- Scene keys: `MysteryEggScene` (home), `MapScene` (games room).

## Acceptance criteria

| ID | Criterion | Pass | Verified by | Orientation | Hooks used |
|---|---|---|---|---|---|
| AC-01 | Boot path: picking a profile opens the workshop (`MysteryEggScene`), not the map; a profile pick while the app runs and the preload's default next scene also lead to the workshop; a launch scene (`WorkshopL2Scene`) is kept | 1 | unit, e2e | @single-orientation | `getActiveScenes` |
| AC-02 | The door `prop-door-games` stands in the workshop with its doorstep at board (1200, 545), scale 0.7; its tap target (the drawn door clipped to y >= 352 and widened leftwards to 192x195 board px) is at least 96 CSS px in both dimensions at 1280x800, 800x1280, 1180x820, 820x1180 and 768x1024, inside the board, and overlaps no world tap rectangle, the heart panel or the home button | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` (`gamesDoor`) |
| AC-03 | Tapping the door shows `prop-door-games-open` (`map.door === 'open'`), then the games room (`MapScene`) opens; a second tap starts no second transition; a tap during the intro slides (or any non-`map` phase) does nothing | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo`, `getActiveScenes` |
| AC-04 | No unlock gate: on a fresh profile (no Mystery Egg progress), age 2 and age 5, the door opens the games room | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo`, `getActiveScenes` |
| AC-05 | The games room is `MapScene` on `bg-games-room`, cover-scaled: 1280x800 shows the whole image at 1:1; 800x1280 scales by 1.6 and shows source x 390..890, full height; no letterbox at any size | 1 | unit | @single-orientation | |
| AC-06 | Every existing mini-game stays reachable from the games room, Shadow Match included: the per-game journeys enter through the workshop door, and the H1 journey opens Shadow Match from the games room | 1 | e2e | both | `getBuildingHit` |
| AC-07 | Back from a game returns to the games room; a game opened from a house trail or the leisure picker reopens that overlay on the games room and closing it shows the bare games room, while direct worlds, the Wardrobe and the egg-button path leave the bare games room; the games room's egg button returns to the workshop; the workshop's home button returns to the profile select; the games room has no switch-profile pill | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo`, `getActiveScenes` |
| AC-08 | The parent button on the workshop screen (`home-chrome` / `parent-gate-btn`): a tap opens the multiplication gate; cancel returns to the workshop, a correct answer opens the settings and closing them returns to the workshop (tests without `?e2e=1`) | 1 | unit, e2e | @single-orientation | |
| AC-09 | Workshop play is learning time: `mystery-egg` and `mystery-egg-build` are learning-time screens and accrue through the shared engine at the unchanged ratio while time earning is on; nothing accrues while it is off, when idle past `idleSeconds`, when hidden, or on any other screen | 1 | unit | @single-orientation | |
| AC-10 | Deep links and the PWA keep working: `?level=2` and `#/workshop/2` boot Workshop L2 (no profile screen); a plain start URL boots the profile select (then the workshop); a waiting update applies on `profile`, `map` and `mystery-egg` and defers elsewhere | 1 | unit, e2e | @single-orientation | `getActiveScenes` |
| AC-11 | Full real-tap journey: profile → workshop → door → games room → Shadow Match → back → games room with the Nature Lab trail open → close the trail → egg button → workshop | 1 | e2e | both | `getMysteryEggInfo`, `getBuildingHit`, `getActiveScenes` |
| AC-12 | Device check on the tablet: the door and the games-room backdrop look right in both orientations (door clear of the tiles, calm centre under the buildings and labels), the door tap feels immediate, a tap on the workshop's parent button opens the multiplication gate | 1 | device | both | |
| AC-13 | The next available Workshop level comes from the level configs: today 1 -> 2 -> 3 -> 4 and a win of 4 marks the Workshop finished (last + 1; the hub then opens the end screen, never wraps); with an injected registry {1, 7, 20}: 1 -> 7 -> 20; no hardcoded level number | 1 | unit | | |
| AC-14 | Per-profile persistence: `workshopLevel` survives save/load, garbage (0, -1, 1.5, 'x') is dropped, it is independent per profile key and survives `recordLevel` / `recordEggPiece` / `markIntroSeen`; missing = the first level | 1 | unit | | |
| AC-15 | Finish Workshop L1 by real taps -> Continue -> the workshop (`map.workshopLevel` is the next level) -> tap the Workshop -> that level's scene (today `WorkshopL2Scene`); after a reload and picking the profile, the workshop still opens that level | 1 | e2e | @single-orientation | `getMysteryEggInfo`, `getActiveScenes` |
| AC-16 | A win of a level other than the resume level (a `?level=N` preview) does not change the stored resume point (unit); the `?level=<next>` preview opens that level and leaves every profile's stored resume point as it was (e2e) | 1 | unit, e2e | @single-orientation | `getMysteryEggInfo` |

## Art, animation, and audio

All art is Gemini's (`cad1295`), no new media in H1. The door swap is a texture change (no animation); the tap sound is the existing `sfx.tap()`. No new voice lines.

## Out of scope

The shared chrome kit and "tap Bip for help" for all games (PR-H2), per-game reskins (H3+), the robot ear/Bip-tap hint changes (P1.1/P2), level packs, PR-R, P2, any change to the games themselves.

## Changelog

- `2026-12-01` — new spec for PR-H1 (home = Bip's workshop, door into the games room), from the plan Maor approved on 2026-12-01 17:08; door placement and scale (doorstep (1200, 545), 0.7) are the implementer's call pending Gemini's visual review; the door's tap zone is clipped to y >= 352 so it stays clear of the detective tile's tap rectangle.
- `2026-12-01` — Workshop level progression (Maor's tablet feedback): after a win the Workshop world resumes at the next available level per profile (additive `workshopLevel` in the v2 save, `workshopLevels.ts`); Mechanic 8, AC-13..AC-16 and hook `getMysteryEggInfo().map.workshopLevel` added — decided by the owner, recorded without re-approval
- `2026-12-02` — QA AC-02 follow-up (lead request 00:40): at the tablet window 820x1180 the board scales by 0.576, so the 154-px-wide tap zone measured 88.7 CSS px. The tap zone is now widened leftwards to 192 board px (the drawn door and its scale are unchanged; no art change); the door stays at least 96 CSS px at 1280x800, 800x1280, 1180x820, 820x1180 and 768x1024 — decided by the lead, recorded without re-approval
- `2026-12-02` — Grok review of #129, should-fix 1: `attachLongPress` measures the tap from the pointer events' `timeStamp` (not the handlers' `Date.now()`), and the workshop's parent bar mounts after the art is ready; e2e adds a short press during the unseeded first-visit intro — implementer's call, no product change
- `2026-12-02` — Grok review of #129 nits: hook `emitGamesDoorPointerDown` added (AC-03: the real tap hits the slide overlay, so the e2e drives the door zone's `pointerdown` and the unit test of `doorTapAllowed` stays the guard); the progression e2e derives the next level and its scene from `workshopLevelScenes()` instead of hardcoding 20 — implementer's call, no product change
- `2026-12-02` — **Decided by the owner (Maor, 2026-12-02):** the 3-second parent hold is dropped. The workshop's parent button opens the multiplication gate on a tap, then the settings (`docs/specs/parent-gate.md`, renamed from `parent-longpress-gate`). Summary, Q3, mechanic 5, AC-08 and AC-12 lose the hold wording; the AC-08 hold e2e is replaced by a tap → correct answer → settings → exit back to the workshop case — product change, decided by the owner
- `2026-12-02` — Workshop L2-L4 pack (PR #136, lead request): the progression levels are L1 + `WORKSHOP_PACK_SCENES` (L2, L3, L4) instead of L1 + `PREVIEW_LEVELS`; L1 now advances to L2 (it advanced to L20 on 82a71d4), the chain is L1 → L2 → L3 → L4 and L4 stays; L20 keeps its `?level=20` route but is preview-only. Mechanic 8, AC-13 and AC-15 wording updated; the progression e2e also checks that `?level=20` leaves every resume point unchanged, and the full chain with a reload after each win is `workshop-l2-l4` AC-10 — decided by the lead, recorded without re-approval
- `2026-12-03` — Bug fix (PR #151): a `?level=N` / `#/workshop/N` preview used to advance the resume level when N equalled it (the preview profile is the age-5 profile, so previews of L2 then L3 walked that profile 2 → 3 → 4). AC-16 now holds for every preview: the Workshop hub starts a level with `{ fromHub: true }`; any other launch is a preview whose win never moves the resume level (`applyLevelWin(..., advance=false)`). A saved resume level is not migrated — implementer's call from the owner's bug report, no product change
- `2026-12-04` — data-driven Workshop levels (PR #161, the approved 30-level plan): the levels are level configs read by one generic scene; the handmade L1 and the L20 preview level are deleted; a win of the last level marks the Workshop finished and the hub opens the end screen. Mechanic 1 and 8, AC-01, AC-10, AC-13 and AC-16 wording updated (deep links now use `?level=2`) — decided by the owner
- `2026-12-05` — **Decided by the owner (Maor):** back from a game still returns to the games room, and a game opened from a house trail or the leisure picker reopens that overlay there (closing it shows the bare games room); direct worlds, the Wardrobe and the egg-button path leave the bare games room. Mechanic 4, the player journey, AC-07 and AC-11 updated (the AC-11 journey closes the reopened Nature Lab trail before the egg button) — product change, decided by the owner

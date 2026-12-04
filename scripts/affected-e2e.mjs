#!/usr/bin/env node
// Affected e2e selection (see docs/PROCESS.md, "CI: affected tests").
//
// Maps changed files to the Playwright specs that should run. Explicit map, no heuristics:
//   - a changed spec selects itself;
//   - game-specific files (game folder, content JSON, unit tests, helpers) select that game's specs;
//   - any other changed path (shared runtime code, config, scripts, tooling, unknown paths)
//     falls back to the smoke set (plus any direct mappings that also match);
//   - only docs, markdown, prototype files and unit-only tests select nothing.
// A changed code path never selects zero specs. A missing diff base or a failed `git diff`
// selects the smoke set with a `::warning::` line, never zero specs.
// The full e2e suite is never selected; run it with `npm run test:e2e` or workflow_dispatch.
//
// Usage:
//   node scripts/affected-e2e.mjs --base <sha> [--head <ref>]   changed files = git diff base...head
//   node scripts/affected-e2e.mjs --files a.ts b.ts             explicit file list
//   git diff --name-only X | node scripts/affected-e2e.mjs      file list on stdin
// Prints one spec per line. With --github-output (or GITHUB_OUTPUT set) it also writes
// `run=true|false` and `specs=<space separated>` for the workflow.
//
// No dependencies beyond Node.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const E2E = 'tests/e2e/';

/** Approved smoke set, run for any shared (non game-specific) runtime change. */
export const SMOKE_SPECS = ['tests/e2e/journey.spec.ts', 'tests/e2e/hud.spec.ts'];

const COLOURING_SPECS = [
  'tests/e2e/leisure-colouring.art.spec.ts',
  'tests/e2e/leisure-colouring.journey.spec.ts',
  'tests/e2e/leisure-colouring.landscape-phone.spec.ts',
  'tests/e2e/leisure-colouring.platform.spec.ts',
  'tests/e2e/leisure-colouring.portrait-phone.spec.ts',
];

/**
 * Every spec that goes through a world picker or station trail (src/ui/picker/**): a change to the shared picker
 * (model, trail, cards, art keys) can break any of them, so it selects all of them. One rule, not one per game.
 */
export const PICKER_SPECS = [
  'tests/e2e/balloon-pop.floating.spec.ts',
  'tests/e2e/balloon-pop.journey.spec.ts',
  'tests/e2e/hiding.spec.ts',
  'tests/e2e/kitchen-orchestra.picker.spec.ts',
  'tests/e2e/letter-monster.journey.spec.ts',
  'tests/e2e/magic-magnet.journey.spec.ts',
  'tests/e2e/number-bridge.journey.spec.ts',
  'tests/e2e/picnic-train.journey.spec.ts',
  'tests/e2e/picnic-train.picker.spec.ts',
  'tests/e2e/picnic-train.platform.spec.ts',
  'tests/e2e/picnic-train.portrait-phone.spec.ts',
  'tests/e2e/picker.press-through.spec.ts',
  'tests/e2e/portrait-topbar.phone.spec.ts',
  'tests/e2e/potion-lab.journey.spec.ts',
  'tests/e2e/science-world.map.spec.ts',
  'tests/e2e/seed-to-flower.journey.spec.ts',
  'tests/e2e/shadow-match.journey.spec.ts',
  'tests/e2e/sink-or-float.journey.spec.ts',
  'tests/e2e/sorting-beds.journey.spec.ts',
  'tests/e2e/sorting-beds.platform.spec.ts',
  'tests/e2e/station-trail.portrait-phone.spec.ts',
  'tests/e2e/station-trail.spec.ts',
  'tests/e2e/travel-suitcase.journey.spec.ts',
  'tests/e2e/who-is-hiding.journey.spec.ts',
  'tests/e2e/who-lives-here.journey.spec.ts',
  'tests/e2e/word-train.journey.spec.ts',
];

/** Explicit map. Every tests/e2e/*.spec.ts must appear in some `specs` list or in SMOKE_SPECS. */
export const GAME_RULES = [
  {
    // The workshop home and its door to the games room (docs/specs/home-workshop.md): its navigation, door, backdrop and learning-time
    // modules and its own tests select its two specs. MysteryEggScene, MapScene, main.ts and the HUD are covered by their own rules / smoke.
    id: 'home-workshop',
    match: [
      /^src\/game\/homeRoutes\.ts$/,
      /^src\/game\/learningTime\.ts$/,
      /^src\/games\/mysteryEgg\/homeDoor\.ts$/,
      /^src\/games\/mysteryEgg\/workshopLevels\.ts$/,
      /^src\/worlds\/gamesRoomBackdrop\.ts$/,
      /^src\/worlds\/MapScene\.ts$/,
      /^src\/ui\/hud\.ts$/,
      /^src\/ui\/shell\.ts$/,
      /^src\/game\/createGame\.ts$/,
      /^src\/pwa\.ts$/,
      // Already mapped elsewhere (so their smoke selection is unchanged); the boot path and the hub also select the H1 specs.
      /^src\/games\/mysteryEgg\/MysteryEggScene\.ts$/,
      /^src\/games\/mysteryEgg\/MysteryEggBuildScene\.ts$/,
      /^src\/games\/mysteryEgg\/workshop\/WorkshopScene\.ts$/,
      /^src\/games\/mysteryEgg\/(progress|types)\.ts$/,
      /^src\/game\/previewRoute\.ts$/,
      /^tests\/e2e\/helpers\/mainThread\.ts$/,
      /^tests\/e2e\/helpers\/parentGate\.ts$/,
      /^src\/main\.ts$/,
      /^src\/anim\/PreloadScene\.ts$/,
      /^tests\/(unit|e2e)\/home-workshop/,
    ],
    specs: ['tests/e2e/home-workshop.journey.spec.ts', 'tests/e2e/home-workshop.parent.spec.ts', 'tests/e2e/home-workshop.progression.spec.ts'],
  },
  {
    // The shared picker and station trail are the way into every world with 2+ games (and the coming-soon picker for a world with none).
    id: 'picker',
    match: [/^src\/ui\/picker\//],
    specs: PICKER_SPECS,
  },
  {
    id: 'animal-restaurant',
    match: [
      /^src\/games\/restaurant\//,
      /^src\/content\/games\/animal-restaurant\.json$/,
      /^tests\/unit\/(restaurant|animal-restaurant|trialTracker)[^/]*$/,
    ],
    specs: ['tests/e2e/animal-restaurant.journey.spec.ts', 'tests/e2e/animal-restaurant.stretch.spec.ts'],
  },
  {
    id: 'who-is-hiding',
    match: [
      /^src\/games\/hiding\//,
      /^src\/content\/games\/who-is-hiding\.json$/,
      /^tests\/unit\/(hiding|who-is-hiding)[^/]*$/,
    ],
    specs: ['tests/e2e/hiding.spec.ts', 'tests/e2e/who-is-hiding.journey.spec.ts', 'tests/e2e/who-is-hiding.missing.spec.ts'],
  },
  {
    // Shadow Match is the silhouette variant of Who's Hiding? (same folder, so hiding changes select both).
    id: 'shadow-match',
    match: [
      /^src\/games\/hiding\//,
      /^src\/anim\/silhouette\.ts$/,
      /^src\/content\/games\/(shadow-match|who-is-hiding)\.json$/,
      /^tests\/unit\/shadow-match[^/]*$/,
    ],
    specs: ['tests/e2e/shadow-match.journey.spec.ts', 'tests/e2e/home-h2.kit.spec.ts'],
  },
  {
    // The shared Workshop chrome kit (docs/specs/home-h2.md), proved on Shadow Match.
    id: 'home-h2',
    match: [/^src\/ui\/chromeKit(Overlay)?\.ts$/, /^src\/content\/gameHints\.ts$/, /^tests\/(unit|e2e)\/home-h2/],
    specs: ['tests/e2e/home-h2.kit.spec.ts', 'tests/e2e/shadow-match.journey.spec.ts'],
  },
  {
    id: 'who-lives-here',
    match: [
      /^src\/games\/habitat\//,
      /^src\/content\/games\/who-lives-here\.json$/,
      /^src\/anim\/homesTrainMotion\.ts$/,
      /^public\/art\/(homes|scenes\/habitats)\//,
      /^tests\/unit\/who-lives-here[^/]*$/,
    ],
    specs: ['tests/e2e/who-lives-here.journey.spec.ts', 'tests/e2e/who-lives-here.mystery.spec.ts'],
  },
  {
    id: 'kitchen-orchestra',
    match: [
      /^src\/games\/orchestra\//,
      /^src\/content\/games\/kitchen-orchestra\.json$/,
      /^public\/art\/instruments\//,
      /^tests\/unit\/(orchestra|kitchen-orchestra)[^/]*$/,
    ],
    specs: ['tests/e2e/kitchen-orchestra.picker.spec.ts', 'tests/e2e/kitchen-orchestra.reverse.spec.ts'],
  },
  {
    id: 'word-train',
    match: [
      /^src\/games\/wordTrain\//,
      /^src\/content\/games\/word-train\.json$/,
      /^public\/art\/word-train\//,
      /^tests\/unit\/word-train[^/]*$/,
    ],
    specs: ['tests/e2e/word-train.journey.spec.ts'],
  },
  {
    id: 'travel-suitcase',
    match: [
      /^src\/games\/travelSuitcase\//,
      /^src\/content\/games\/travel-suitcase\.json$/,
      /^src\/anim\/sortPackMotion\.ts$/,
      /^public\/art\/props\/suitcase-(back|front)\.svg$/,
      /^tests\/e2e\/helpers\/journey\.ts$/,
      /^tests\/unit\/travel-suitcase[^/]*$/,
    ],
    specs: ['tests/e2e/travel-suitcase.journey.spec.ts'],
  },
  {
    id: 'picker-press-through',
    match: [
      /^tests\/e2e\/helpers\/pickerPressThrough\.ts$/,
    ],
    specs: ['tests/e2e/picker.press-through.spec.ts'],
  },
  {
    id: 'station-trail',
    match: [
      /^src\/worlds\/worldTrail\.ts$/,
      /^tests\/unit\/station-trail[^/]*$/,
    ],
    specs: ['tests/e2e/station-trail.spec.ts', 'tests/e2e/station-trail.portrait-phone.spec.ts'],
  },
  {
    id: 'picker-layout',
    // The picker and station-trail layout (portrait rows, landscape 4:5 cards, header) lives in shell.css.
    match: [/^src\/styles\/shell\.css$/],
    specs: [
      'tests/e2e/station-trail.portrait-phone.spec.ts',
      'tests/e2e/station-trail.spec.ts',
      'tests/e2e/kitchen-orchestra.picker.spec.ts',
      'tests/e2e/picnic-train.picker.spec.ts',
    ],
  },
  {
    id: 'letter-monster',
    match: [
      /^src\/games\/letterMonster\//,
      /^src\/content\/games\/letter-monster\.json$/,
      /^public\/art\/props\/monster-[a-z]+\.svg$/,
      /^tests\/unit\/letter-monster[^/]*$/,
    ],
    specs: ['tests/e2e/letter-monster.journey.spec.ts'],
  },
  {
    id: 'seed-to-flower',
    match: [
      /^src\/games\/seedFlower\//,
      /^src\/content\/games\/seed-to-flower\.json$/,
      /^public\/art\/props\/(seed|sprout|flower-bud|watering-can|sun)\.svg$/,
      /^tests\/unit\/seed-to-flower[^/]*$/,
    ],
    specs: ['tests/e2e/seed-to-flower.journey.spec.ts'],
  },
  {
    id: 'leisure-colouring',
    match: [
      /^src\/games\/colouring\//,
      /^src\/core\/colouring\//,
      /^src\/content\/games\/leisure-colouring\.json$/,
      /^src\/ui\/colouringChrome\.ts$/,
      /^src\/assets\/art\/(colouringManifest|puppetColor)\.ts$/,
      /^src\/anim\/puppetColorMotion\.ts$/,
      /^public\/art\/(colouring|coloring|puppet)\//,
      /^tests\/shared\/leisureColouringPages\.ts$/,
      /^tests\/fixtures\/colouring\//,
      /^tests\/e2e\/helpers\/colouringArtCheck\.ts$/,
      // Phone chrome reflow (portrait H1/H2 and landscape phones), shared with Sticker Board.
      /^src\/ui\/phoneChromeLayout\.ts$/,
      /^tests\/e2e\/helpers\/phoneChromeCheck\.ts$/,
      /^tests\/unit\/phoneChromeLayout[^/]*$/,
      /^tests\/unit\/(leisure-colouring|puppetColorMotion)[^/]*$/,
    ],
    specs: COLOURING_SPECS,
  },
  {
    id: 'sorting-beds',
    match: [
      /^src\/games\/sorting\//,
      /^src\/content\/games\/sorting-beds\.json$/,
      /^src\/anim\/(homesTrainMotion|sortPackMotion|trainLayout)\.ts$/,
      /^public\/art\/(homes|train)\//,
      /^tests\/unit\/(sorting-beds|sortPackMotion|homesTrainMotion|trainLayout)[^/]*$/,
    ],
    specs: ['tests/e2e/sorting-beds.journey.spec.ts', 'tests/e2e/sorting-beds.platform.spec.ts'],
  },
  {
    id: 'picnic-train',
    match: [
      /^src\/games\/picnic\//,
      /^src\/content\/games\/picnic-train\.json$/,
      /^tests\/e2e\/helpers\/picnic\.ts$/,
      /^tests\/unit\/picnic-train[^/]*$/,
    ],
    specs: [
      'tests/e2e/picnic-train.journey.spec.ts',
      'tests/e2e/picnic-train.picker.spec.ts',
      'tests/e2e/picnic-train.platform.spec.ts',
      'tests/e2e/picnic-train.portrait-phone.spec.ts',
    ],
  },
  {
    id: 'sticker-board',
    match: [
      /^src\/games\/stickers\//,
      /^src\/core\/stickers\//,
      /^src\/content\/games\/sticker-board\.json$/,
      /^src\/ui\/stickerBoardChrome\.ts$/,
      /^src\/assets\/art\/stickerBoardManifest\.ts$/,
      /^public\/art\/(stickers|scenes\/sticker-board)\//,
      /^tests\/unit\/sticker-board[^/]*$/,
      // Phone chrome reflow (portrait H1/H2 and landscape phones), shared with Colouring Time.
      /^src\/ui\/phoneChromeLayout\.ts$/,
      /^tests\/e2e\/helpers\/phoneChromeCheck\.ts$/,
      /^tests\/unit\/phoneChromeLayout[^/]*$/,
    ],
    specs: [
      'tests/e2e/sticker-board.journey.spec.ts',
      'tests/e2e/sticker-board.landscape-phone.spec.ts',
      'tests/e2e/sticker-board.portrait-phone.spec.ts',
    ],
  },
  {
    // Mystery Egg prototype (docs/specs/mystery-egg.md) and its game shell (docs/specs/game-shell.md): the folder, asset
    // manifest, media (added by the Gemini PR) and unit tests select both journeys (the shell map is the entry of the
    // Workshop game). The map button lives in shared files (MapScene, hud, shell.css) that already select the smoke set.
    // Workshop level 20 (docs/specs/workshop-l20.md) lives in the same folder and shares its modules, so it selects its spec too.
    id: 'mystery-egg',
    match: [
      /^src\/games\/mysteryEgg\//,
      /^src\/content\/(mysteryEgg|workshop|workshopLibrary|workshopVoice)Assets\.json$/,
      /^src\/content\/workshopFeatureIcons\.json$/,
      /^src\/game\/previewRoute\.ts$/,
      /^public\/manifest\.json$/,
      /^tests\/e2e\/preview-route\.spec\.ts$/,
      /^tests\/unit\/workshop-l20[^/]*$/,
      /^public\/(art|audio)\/mystery-egg\//,
      /^tests\/unit\/(mystery-egg|game-shell)[^/]*$/,
      /^tests\/(unit|e2e)\/workshop-free-placement/,
      /^tests\/(unit|e2e)\/workshop-features/,
      // The Workshop L2-L4 pack (docs/specs/workshop-l2-l4.md) lives in the same folder.
      /^tests\/(unit|e2e)\/workshop-l2-l4/,
    ],
    specs: [
      'tests/e2e/mystery-egg.journey.spec.ts',
      'tests/e2e/game-shell.journey.spec.ts',
      'tests/e2e/game-shell.nits.spec.ts',
      'tests/e2e/game-shell.speaker.spec.ts',
      'tests/e2e/game-shell.games-room-replay.spec.ts',
      'tests/e2e/workshop-l20.spec.ts',
      'tests/e2e/preview-route.spec.ts',
      'tests/e2e/workshop-free-placement.spec.ts',
      'tests/e2e/workshop-features.spec.ts',
      'tests/e2e/workshop-l2-l4.spec.ts',
    ],
  },
  {
    // Workshop free placement (docs/specs/workshop-free-placement.md): its engine folder is covered by the mystery-egg rule; the
    // parent screen (the "always show markers" switch) and the settings schema (its default and coercion) select its spec too.
    id: 'workshop-free-placement',
    match: [/^src\/ui\/parent\.ts$/, /^src\/core\/storage\/schema\.ts$/, /^tests\/e2e\/helpers\/parentGate\.ts$/, /^tests\/(unit|e2e)\/workshop-free-placement/],
    specs: ['tests/e2e/workshop-free-placement.spec.ts'],
  },
  {
    // Workshop features (docs/specs/workshop-features.md): the parent switches (parent screen, settings schema), the first-boot launch
    // race (main.ts, PreloadScene, the launch scene list) and its own tests select its spec; the engine is under the mystery-egg rule.
    id: 'workshop-features',
    match: [
      /^src\/ui\/parent\.ts$/,
      /^src\/core\/storage\/schema\.ts$/,
      /^src\/main\.ts$/,
      /^src\/anim\/PreloadScene\.ts$/,
      /^src\/game\/launchScenes\.ts$/,
      /^tests\/e2e\/helpers\/parentGate\.ts$/,
      /^tests\/(unit|e2e)\/workshop-features/,
    ],
    specs: ['tests/e2e/workshop-features.spec.ts'],
  },
  {
    id: 'science-world',
    // Science World map area: its building art and its entry (one game: direct; none: coming-soon picker). MapScene stays smoke-only.
    match: [
      /^public\/art\/buildings\//,
      /^tests\/unit\/science-world[^/]*$/,
    ],
    specs: ['tests/e2e/science-world.map.spec.ts'],
  },
  {
    id: 'potion-lab',
    match: [
      /^src\/games\/potionLab\//,
      /^src\/content\/games\/potion-lab\.json$/,
      /^public\/art\/props\/mixing-bowl\.svg$/,
      /^public\/art\/palette\/pot-(red|yellow|blue)\.svg$/,
      /^tests\/unit\/potion-lab[^/]*$/,
    ],
    specs: ['tests/e2e/potion-lab.journey.spec.ts', 'tests/e2e/science-world.map.spec.ts'],
  },
  {
    // Wardrobe (docs/specs/wardrobe.md): HUD entry, scene, pure model, content and art. hud.ts and
    // appContext.ts are shared and fall back to the smoke set on their own; they are not listed here.
    // Pass 2 (outfit on the bear on the map and in games): the shared dress helper lives in
    // src/core/wardrobe/ (already matched) and the map mascot in src/worlds/mapBear.ts. MapScene.ts,
    // Character.ts and the game scenes are NOT listed: a MapScene-only change keeps selecting the smoke set.
    id: 'wardrobe',
    match: [
      /^src\/core\/wardrobe\//,
      /^src\/content\/wardrobe\//,
      /^src\/games\/wardrobe\//,
      /^src\/ui\/wardrobeChrome\.ts$/,
      /^src\/assets\/art\/wardrobeManifest\.ts$/,
      /^src\/worlds\/mapBear\.ts$/,
      /^public\/art\/wardrobe\//,
      /^tests\/unit\/wardrobe[^/]*$/,
    ],
    specs: ['tests/e2e/wardrobe.journey.spec.ts', 'tests/e2e/wardrobe.pass2.spec.ts'],
  },
  {
    id: 'sink-or-float',
    match: [
      /^src\/games\/sinkFloat\//,
      /^src\/content\/games\/sink-or-float\.json$/,
      /^public\/art\/props\/(water-tank|float-[a-z]+)\.svg$/,
      /^tests\/unit\/sink-or-float[^/]*$/,
    ],
    specs: ['tests/e2e/sink-or-float.journey.spec.ts', 'tests/e2e/science-world.map.spec.ts'],
  },
  {
    id: 'magic-magnet',
    match: [
      /^src\/games\/magicMagnet\//,
      /^src\/content\/games\/magic-magnet\.json$/,
      /^public\/art\/magnet\//,
      /^tests\/unit\/magic-magnet[^/]*$/,
    ],
    specs: ['tests/e2e/magic-magnet.journey.spec.ts', 'tests/e2e/science-world.map.spec.ts'],
  },
  {
    id: 'home-game-hints',
    match: [
      /^src\/games\/homeGameHint\.ts$/,
      /^tests\/unit\/home-game-hint[^/]*$/,
    ],
    specs: [
      'tests/e2e/home-game-hints.spec.ts',
      'tests/e2e/picnic-train.journey.spec.ts',
      'tests/e2e/balloon-pop.journey.spec.ts',
    ],
  },
  {
    id: 'balloon-pop',
    match: [
      /^src\/games\/balloon\//,
      /^src\/content\/games\/balloon-pop\.json$/,
      /^tests\/unit\/balloon-pop[^/]*$/,
    ],
    specs: ['tests/e2e/balloon-pop.journey.spec.ts', 'tests/e2e/balloon-pop.floating.spec.ts'],
  },
  {
    id: 'number-bridge',
    match: [
      /^src\/games\/numberBridge\//,
      /^src\/content\/games\/number-bridge\.json$/,
      /^public\/art\/props\/(bridge-stone|stone-pile)\.svg$/,
      /^tests\/unit\/number-bridge[^/]*$/,
    ],
    specs: ['tests/e2e/number-bridge.journey.spec.ts'],
  },
  {
    id: 'credits',
    match: [
      /^src\/content\/credits[^/]*$/,
      /^src\/ui\/credits\.ts$/,
      /^tests\/unit\/credits[^/]*$/,
    ],
    specs: ['tests/e2e/credits.spec.ts'],
  },
  {
    id: 'build-info',
    // The parent screen shows the build info line, so parent.ts also selects the smoke set (shared UI).
    match: [
      /^src\/buildInfo\.ts$/,
      /^build\/buildDefines\.ts$/,
      /^src\/ui\/parent\.ts$/,
      /^tests\/unit\/buildInfo[^/]*$/,
    ],
    specs: ['tests/e2e/buildInfo.spec.ts'],
  },
  {
    // The per-child parent profile page (name, age track, language, age5 French-higher / difficulty, reset progress).
    // Its pure helpers (schema, adaptive start level / start-floor lift) are shared runtime code and select the smoke set by default.
    id: 'parent-profile',
    match: [
      /^src\/ui\/parent\.ts$/,
      /^src\/ui\/parentLevels\.ts$/,
      /^src\/ui\/parentProfileEdits\.ts$/,
      /^src\/styles\/shell\.css$/,
      /^tests\/unit\/(parent-profile|profileLanguage|startingLevel|startFloor)[^/]*$/,
    ],
    specs: ['tests/e2e/parent-profile.spec.ts'],
  },
  {
    id: 'help-card',
    // The shell is also shared code, so shell.ts additionally selects the smoke set.
    match: [/^src\/ui\/shell\.ts$/],
    specs: ['tests/e2e/help-card.shell.spec.ts'],
  },
  {
    id: 'press-guard',
    // The shell stops every press on its DOM (screens, gate, pickers, top bars) from reaching Phaser's window listeners
    // (src/ui/pressGuard.ts): the press-through specs press DOM buttons that sit over map buildings. Both files also select the smoke set.
    match: [/^src\/ui\/pressGuard\.ts$/, /^src\/ui\/shell\.ts$/],
    specs: ['tests/e2e/parent-gate.press-through.spec.ts', 'tests/e2e/picker.press-through.spec.ts'],
  },
  {
    id: 'parent-gate',
    // The parent button (tap -> multiplication gate) lives on the profile select and the HUD top bars: those shared files
    // (and shell.css) also select the smoke set via ALSO_SMOKE. Its unit tests select only the gate spec. The gate helper is also used
    // by the workshop parent-switch specs and the workshop parent-button spec (their rules list it too).
    match: [
      /^src\/ui\/profileSelect\.ts$/,
      /^src\/ui\/hud\.ts$/,
      /^src\/styles\/shell\.css$/,
      /^tests\/unit\/parent-gate[^/]*$/,
      /^tests\/e2e\/helpers\/parentGate\.ts$/,
    ],
    specs: ['tests/e2e/parent-gate.spec.ts'],
  },
  {
    // The build-time time-economy flag (src/config/features.ts): the flag-off spec runs with the economy paused, and the config
    // folder also selects the smoke set (ALSO_SMOKE) because the flag changes what every screen shows. The parent screen and the
    // settings schema read the flag (parent time UI, the gate), so they select the flag spec too.
    id: 'time-economy-flag',
    match: [
      /^src\/config\//,
      /^src\/ui\/parent\.ts$/,
      /^src\/core\/storage\/schema\.ts$/,
      /^tests\/unit\/timeEconomy[^/]*$/,
      /^tests\/setup\/timeEconomyOn\.ts$/,
    ],
    specs: ['tests/e2e/time-economy-flag.spec.ts'],
  },
  {
    // The game HUD top bar (RestaurantHud) and the prompt bubble live in hud.ts and shell.css; their phone-portrait and
    // landscape geometry is pinned by one spec that enters 8 games by real taps.
    id: 'game-topbar',
    match: [/^src\/ui\/hud\.ts$/, /^src\/styles\/shell\.css$/],
    specs: ['tests/e2e/portrait-topbar.phone.spec.ts'],
  },
];

/**
 * The only paths that select nothing: clearly non-runtime. Everything else that changed
 * (src, web, public, config, scripts, tools, build, workflows, unknown paths) selects the smoke set.
 */
const NO_E2E = [
  /\.md$/i,
  /^docs\//,
  // Prototype files at the repository root (not built by Vite).
  /^(index\.html|app\.js|style\.css|sw\.js|manifest\.json|icon[^/]*)$/,
  // Unit-only tests (game-mapped ones are handled by GAME_RULES before this point).
  /^tests\/unit\//,
];

/** Directly mapped files that are also shared runtime code. */
const ALSO_SMOKE = [
  /^src\/worlds\/MapScene\.ts$/,
  /^src\/game\/createGame\.ts$/,
  /^src\/pwa\.ts$/,
  /^src\/ui\/shell\.ts$/,
  /^src\/ui\/pressGuard\.ts$/,
  /^src\/ui\/picker\//,
  /^src\/ui\/parent\.ts$/,
  /^src\/core\/storage\/schema\.ts$/,
  /^tests\/e2e\/helpers\/journey\.ts$/,
  /^src\/ui\/profileSelect\.ts$/,
  /^src\/config\//,
  /^src\/ui\/hud\.ts$/,
  /^src\/styles\/shell\.css$/,
];

const norm = (f) => f.trim().replace(/\\/g, '/').replace(/^\.\//, '');

export function parseChangedFiles(text) {
  return text
    .split(/\r?\n/)
    .map(norm)
    .filter(Boolean);
}

/**
 * @param {string[]} changedFiles repo-relative paths
 * @param {string[]} [existingSpecs] when given, selected specs not in this list (deleted) are dropped
 * @returns {string[]} sorted, de-duplicated spec paths
 */
export function selectAffectedE2e(changedFiles, existingSpecs) {
  const selected = new Set();
  for (const raw of changedFiles) {
    const file = norm(raw);
    if (!file) continue;

    if (file.startsWith(E2E) && file.endsWith('.spec.ts')) {
      selected.add(file);
      continue;
    }

    let direct = false;
    for (const rule of GAME_RULES) {
      if (rule.match.some((re) => re.test(file))) {
        direct = true;
        for (const s of rule.specs) selected.add(s);
      }
    }

    // Game-specific files select only their game. Shared UI that also has a direct mapping
    // (shell help, game picker) additionally selects the smoke set.
    if (direct && !ALSO_SMOKE.some((re) => re.test(file))) continue;
    if (NO_E2E.some((re) => re.test(file))) continue;
    // Anything else (shared runtime, config, scripts, tooling, unknown paths): smoke, never zero.
    for (const s of SMOKE_SPECS) selected.add(s);
  }
  let result = [...selected];
  if (existingSpecs) {
    const keep = new Set(existingSpecs);
    result = result.filter((s) => keep.has(s));
  }
  return result.sort();
}

/** Recursively lists tests/e2e/**\/*.spec.ts (repo-relative, forward slashes, sorted). */
export function listSpecs(root) {
  const out = [];
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.name.endsWith('.spec.ts')) out.push(child);
    }
  };
  walk('tests/e2e');
  return out.sort();
}

const ZERO_SHA = /^0+$/;

/**
 * Selects specs for `git diff base...head`. Never selects zero specs because the diff is unavailable:
 * a missing/all-zeros base or a throwing `diff` returns the smoke set plus a `::warning::` line.
 *
 * @param {{ base?: string, head?: string, diff: (range: string) => string, existingSpecs?: string[] }} opts
 *   `diff(range)` returns `git diff --name-only <range>` output and may throw.
 * @returns {{ changed: string[], specs: string[], warning: string | null }}
 */
export function selectAffectedE2eOrSmokeOnDiffFailure({ base, head = 'HEAD', diff, existingSpecs }) {
  const smoke = () => {
    const keep = existingSpecs ? new Set(existingSpecs) : null;
    return SMOKE_SPECS.filter((s) => !keep || keep.has(s)).sort();
  };
  const trimmed = (base ?? '').trim();
  if (!trimmed || ZERO_SHA.test(trimmed)) {
    return {
      changed: [],
      specs: smoke(),
      warning: '::warning::affected-e2e: diff base was missing or unusable (empty or all zeros); running the smoke e2e set instead of skipping.',
    };
  }
  const range = `${trimmed}...${head}`;
  let changed;
  try {
    changed = parseChangedFiles(diff(range));
  } catch (err) {
    const reason = String(err && err.message ? err.message : err).split('\n')[0];
    return {
      changed: [],
      specs: smoke(),
      warning: `::warning::affected-e2e: git diff failed for ${range} (${reason}); running the smoke e2e set instead of skipping.`,
    };
  }
  return { changed, specs: selectAffectedE2e(changed, existingSpecs), warning: null };
}

function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' });
}

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

export function parseArgs(argv) {
  const opts = { base: null, head: 'HEAD', files: null, githubOutput: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--base') {
      const next = argv[i + 1];
      // A bare `--base` (last flag, or followed by another flag) is an empty base, not stdin.
      if (next !== undefined && !String(next).startsWith('--')) opts.base = argv[++i];
      else opts.base = '';
    } else if (a === '--head') opts.head = argv[++i];
    else if (a === '--github-output') opts.githubOutput = true;
    else if (a === '--files') {
      opts.files = [];
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opts.files.push(argv[++i]);
    }
  }
  return opts;
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const opts = parseArgs(process.argv.slice(2));
  const existingSpecs = listSpecs(root);

  let changed;
  let specs;
  if (opts.files) {
    changed = opts.files.map(norm).filter(Boolean);
    specs = selectAffectedE2e(changed, existingSpecs);
  } else if (opts.base !== null && opts.base !== undefined) {
    // Missing base or a failed diff selects the smoke set with a warning, never zero specs.
    const r = selectAffectedE2eOrSmokeOnDiffFailure({
      base: opts.base,
      head: opts.head,
      diff: (range) => git(root, ['diff', '--name-only', range]),
      existingSpecs,
    });
    changed = r.changed;
    specs = r.specs;
    if (r.warning) console.error(r.warning);
  } else {
    changed = parseChangedFiles(readStdin());
    specs = selectAffectedE2e(changed, existingSpecs);
  }

  console.error(`affected-e2e: ${changed.length} changed file(s)`);
  for (const f of changed) console.error(`  changed: ${f}`);
  if (specs.length === 0) console.error('affected-e2e: no e2e specs affected; e2e will be skipped.');
  else {
    console.error(`affected-e2e: ${specs.length} spec(s) selected:`);
    for (const s of specs) console.error(`  spec: ${s}`);
  }
  for (const s of specs) console.log(s);

  const out = process.env.GITHUB_OUTPUT;
  if ((opts.githubOutput || out) && out) {
    fs.appendFileSync(out, `run=${specs.length > 0}\nspecs=${specs.join(' ')}\n`);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}

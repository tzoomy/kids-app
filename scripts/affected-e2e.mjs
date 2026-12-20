#!/usr/bin/env node
// Affected e2e selection (see docs/PROCESS.md, "CI: affected tests").
//
// Maps changed files to the Playwright specs that should run. Explicit world/core map, plus
// derived consumers so shared lists cannot drift:
//   - a changed spec selects itself;
//   - world-specific files (src/games/<world>/**, src/worlds/<world>*, the world's content
//     JSON, plus that world's unit tests, helpers and art) select only tests/e2e/<world>*.spec.ts;
//   - PICKER_SPECS is scanned from e2e specs (enterWorldByTap, game-picker-*, etc.);
//   - an already-mapped shared helper, src module or public/art file is *widened* by
//     the specs/worlds that import or reference it (helpers, TS imports, art-manifest keys);
//   - core paths (engine, src/ui/shell+hud, audio, storage/save, main.ts, vite/playwright/package
//     config, .github/**) select the full e2e suite;
//   - any other unmapped path also selects the full suite;
//   - docs-only changes (*.md, docs/**), root prototype files, the PWA web manifest
//     (public/manifest.json) and unmapped unit-only tests select nothing.
// A missing diff base or a failed `git diff` selects the full e2e suite with a `::warning::`
// line, never zero specs.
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
import { buildDerivedMaps, PICKER_HINTS } from './affected-e2e-graph.mjs';
export { PICKER_HINTS };

const E2E = 'tests/e2e/';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The original smoke pair (journey + hud). No longer a fallback: core and unmapped
 * paths select the full suite. Kept so the map-coverage check still treats these
 * two specs as reachable (they also select themselves and ride along in the full suite).
 */
export const SMOKE_SPECS = ['tests/e2e/journey.spec.ts', 'tests/e2e/hud.spec.ts'];

/** Filled in after the on-disk spec list is known (see buildDerivedMaps below). */
export let PICKER_SPECS = [];

/** Games-room worlds that mount the AC-34 replay control (src/games/<game>/). */
export const GAMES_ROOM_REPLAY_SPEC = 'tests/e2e/game-shell.games-room-replay.spec.ts';
export const GAMES_ROOM_REPLAY_GAMES = new Set([
  'restaurant',
  'hiding',
  'habitat',
  'orchestra',
  'sorting',
  'picnic',
  'balloon',
]);

/**
 * Explicit world path map, derived from the existing src/games folders, src/worlds
 * files, content JSON and tests/e2e/<world>*.spec.ts names. A change under
 * src/games/<game>/**, src/worlds/<world>*, or the world's content JSON selects
 * only the specs whose filename starts with specPrefix (plus extraSpecs).
 * Folder names and spec prefixes differ on purpose (e.g. restaurant → animal-restaurant).
 *
 * extraMatch / extraSpecs cover that world's unit tests, art, helpers and sibling
 * modules; they do not list core paths (those select the full suite).
 *
 * @type {{ id: string, game?: string, world?: string, content?: string, specPrefix: string | string[], extraSpecs?: string[], extraMatch?: RegExp[] }[]}
 */
export const WORLD_PATHS = [
  {
    id: 'home-workshop',
    world: 'gamesRoomBackdrop',
    specPrefix: 'home-workshop',
    extraMatch: [
      /^src\/game\/homeRoutes\.ts$/,
      /^src\/game\/learningTime\.ts$/,
      /^src\/games\/mysteryEgg\/homeDoor\.ts$/,
      /^src\/games\/mysteryEgg\/workshopLevels\.ts$/,
      /^src\/games\/mysteryEgg\/MysteryEggScene\.ts$/,
      /^src\/games\/mysteryEgg\/workshop\/WorkshopScene\.ts$/,
      /^src\/games\/mysteryEgg\/(progress|types)\.ts$/,
      // The wordless level picker (AC-25..AC-28): its model and overlay, its two card frames and the manifest that registers them.
      /^src\/games\/mysteryEgg\/workshop\/levelPicker(View)?\.ts$/,
      /^public\/art\/mystery-egg\/ws-picker-card(-next)?\.webp$/,
      /^src\/content\/homeGamesRoomAssets\.json$/,
      /^src\/game\/previewRoute\.ts$/,
      // The progression's level list: workshopLevels.ts -> previewRoute.ts WORKSHOP_LEVEL_SCENES -> levels/index.ts, which globs the
      // level configs. A JSON-only level change moves the resume point / end screen the H1 progression spec reads.
      /^src\/games\/mysteryEgg\/workshop\/levels\/index\.ts$/,
      /^src\/content\/workshop-levels\//,
      /^tests\/e2e\/helpers\/mainThread\.ts$/,
      /^tests\/(unit|e2e)\/home-workshop/,
    ],
  },
  {
    id: 'animal-restaurant',
    game: 'restaurant',
    content: 'animal-restaurant',
    specPrefix: 'animal-restaurant',
    extraMatch: [/^tests\/unit\/(restaurant|animal-restaurant|trialTracker)[^/]*$/],
  },
  {
    id: 'who-is-hiding',
    game: 'hiding',
    content: 'who-is-hiding',
    specPrefix: 'who-is-hiding',
    extraSpecs: ['tests/e2e/hiding.spec.ts'],
    extraMatch: [/^tests\/unit\/(hiding|who-is-hiding)[^/]*$/],
  },
  {
    // Shadow Match is the silhouette variant of Who's Hiding? (same folder, so hiding changes select both).
    id: 'shadow-match',
    game: 'hiding',
    content: 'shadow-match',
    specPrefix: 'shadow-match',
    extraSpecs: ['tests/e2e/home-h2.kit.spec.ts'],
    extraMatch: [/^src\/anim\/silhouette\.ts$/, /^src\/content\/games\/who-is-hiding\.json$/, /^tests\/unit\/shadow-match[^/]*$/],
  },
  {
    id: 'who-lives-here',
    game: 'habitat',
    content: 'who-lives-here',
    specPrefix: 'who-lives-here',
    extraMatch: [
      /^src\/anim\/homesTrainMotion\.ts$/,
      /^public\/art\/(homes|scenes\/habitats)\//,
      /^tests\/unit\/who-lives-here[^/]*$/,
    ],
  },
  {
    id: 'kitchen-orchestra',
    game: 'orchestra',
    content: 'kitchen-orchestra',
    specPrefix: 'kitchen-orchestra',
    extraMatch: [/^public\/art\/instruments\//, /^tests\/unit\/(orchestra|kitchen-orchestra)[^/]*$/],
  },
  {
    id: 'word-train',
    game: 'wordTrain',
    content: 'word-train',
    specPrefix: 'word-train',
    extraMatch: [/^public\/art\/word-train\//, /^tests\/unit\/word-train[^/]*$/],
  },
  {
    id: 'travel-suitcase',
    game: 'travelSuitcase',
    content: 'travel-suitcase',
    specPrefix: 'travel-suitcase',
    extraMatch: [
      /^src\/anim\/sortPackMotion\.ts$/,
      /^public\/art\/props\/suitcase-(back|front)\.(svg|webp)$/,
      /^tests\/unit\/travel-suitcase[^/]*$/,
    ],
  },
  {
    id: 'station-trail',
    world: 'worldTrail',
    specPrefix: 'station-trail',
    extraMatch: [/^tests\/unit\/station-trail[^/]*$/],
  },
  {
    id: 'letter-monster',
    game: 'letterMonster',
    content: 'letter-monster',
    specPrefix: 'letter-monster',
    extraMatch: [/^public\/art\/props\/monster-[a-z]+\.(svg|webp)$/, /^tests\/unit\/letter-monster[^/]*$/],
  },
  {
    id: 'seed-to-flower',
    game: 'seedFlower',
    content: 'seed-to-flower',
    specPrefix: 'seed-to-flower',
    extraMatch: [
      /^public\/art\/props\/(seed|sprout|flower-bud|watering-can|sun)\.svg$/,
      /^tests\/unit\/seed-to-flower[^/]*$/,
    ],
  },
  {
    id: 'leisure-colouring',
    game: 'colouring',
    content: 'leisure-colouring',
    specPrefix: 'leisure-colouring',
    extraMatch: [
      /^src\/core\/colouring\//,
      /^src\/ui\/colouringChrome\.ts$/,
      /^src\/assets\/art\/(colouringManifest|puppetColor)\.ts$/,
      /^src\/anim\/puppetColorMotion\.ts$/,
      /^public\/art\/(colouring|coloring|puppet)\//,
      /^tests\/shared\/leisureColouringPages\.ts$/,
      /^tests\/fixtures\/colouring\//,
      /^tests\/e2e\/helpers\/colouringArtCheck\.ts$/,
      /^src\/ui\/phoneChromeLayout\.ts$/,
      /^tests\/e2e\/helpers\/phoneChromeCheck\.ts$/,
      /^tests\/unit\/phoneChromeLayout[^/]*$/,
      /^tests\/unit\/(leisure-colouring|puppetColorMotion)[^/]*$/,
    ],
  },
  {
    id: 'sorting-beds',
    game: 'sorting',
    content: 'sorting-beds',
    specPrefix: 'sorting-beds',
    extraMatch: [
      /^src\/anim\/(homesTrainMotion|sortPackMotion|trainLayout)\.ts$/,
      /^public\/art\/(homes|train)\//,
      /^tests\/unit\/(sorting-beds|sortPackMotion|homesTrainMotion|trainLayout)[^/]*$/,
    ],
  },
  {
    id: 'picnic-train',
    game: 'picnic',
    content: 'picnic-train',
    specPrefix: 'picnic-train',
    extraMatch: [/^tests\/e2e\/helpers\/picnic\.ts$/, /^tests\/unit\/picnic-train[^/]*$/],
  },
  {
    id: 'sticker-board',
    game: 'stickers',
    content: 'sticker-board',
    specPrefix: 'sticker-board',
    extraMatch: [
      /^src\/core\/stickers\//,
      /^src\/ui\/stickerBoardChrome\.ts$/,
      /^src\/assets\/art\/stickerBoardManifest\.ts$/,
      /^public\/art\/(stickers|scenes\/sticker-board)\//,
      /^tests\/unit\/sticker-board[^/]*$/,
      /^src\/ui\/phoneChromeLayout\.ts$/,
      /^tests\/e2e\/helpers\/phoneChromeCheck\.ts$/,
      /^tests\/unit\/phoneChromeLayout[^/]*$/,
    ],
  },
  {
    // Mystery Egg / Workshop: one folder, several spec prefixes (shell, preview, workshop packs). The Workshop level configs
    // (src/content/workshop-levels/) and the engine test fixture (tests/unit/fixtures/workshop-l20/, the former L20 def) select it too.
    id: 'mystery-egg',
    game: 'mysteryEgg',
    specPrefix: ['mystery-egg', 'game-shell', 'workshop-', 'preview-route'],
    extraMatch: [
      /^src\/content\/(mysteryEgg|workshop|workshopLibrary|workshopVoice)Assets\.json$/,
      /^src\/content\/workshopFeatureIcons\.json$/,
      /^src\/content\/homeGamesRoomAssets\.json$/,
      /^src\/game\/previewRoute\.ts$/,
      /^tests\/e2e\/preview-route\.spec\.ts$/,
      /^src\/content\/workshop-levels\//,
      /^tests\/unit\/fixtures\/workshop-l20\//,
      /^public\/(art|audio)\/mystery-egg\//,
      /^tests\/unit\/(mystery-egg|game-shell)[^/]*$/,
      /^tests\/(unit|e2e)\/workshop-free-placement/,
      /^tests\/(unit|e2e)\/workshop-features/,
      /^tests\/(unit|e2e)\/workshop-l2-l4/,
    ],
  },
  {
    id: 'science-world',
    specPrefix: 'science-world',
    extraMatch: [/^public\/art\/buildings\//, /^tests\/unit\/science-world[^/]*$/],
  },
  {
    id: 'potion-lab',
    game: 'potionLab',
    content: 'potion-lab',
    specPrefix: 'potion-lab',
    extraSpecs: ['tests/e2e/science-world.map.spec.ts'],
    extraMatch: [
      /^public\/art\/props\/mixing-bowl\.(svg|webp)$/,
      /^public\/art\/palette\/pot-(red|yellow|blue)\.(svg|webp)$/,
      /^tests\/unit\/potion-lab[^/]*$/,
    ],
  },
  {
    id: 'wardrobe',
    game: 'wardrobe',
    world: 'mapBear',
    specPrefix: 'wardrobe',
    extraMatch: [
      /^src\/core\/wardrobe\//,
      /^src\/content\/wardrobe\//,
      /^src\/ui\/wardrobeChrome\.ts$/,
      /^src\/assets\/art\/wardrobeManifest\.ts$/,
      /^public\/art\/wardrobe\//,
      /^tests\/unit\/wardrobe[^/]*$/,
    ],
  },
  {
    id: 'sink-or-float',
    game: 'sinkFloat',
    content: 'sink-or-float',
    specPrefix: 'sink-or-float',
    extraSpecs: ['tests/e2e/science-world.map.spec.ts'],
    extraMatch: [/^public\/art\/props\/(water-tank|float-[a-z]+)\.(svg|webp)$/, /^tests\/unit\/sink-or-float[^/]*$/],
  },
  {
    id: 'magic-magnet',
    game: 'magicMagnet',
    content: 'magic-magnet',
    specPrefix: 'magic-magnet',
    extraSpecs: ['tests/e2e/science-world.map.spec.ts'],
    extraMatch: [/^public\/art\/magnet\//, /^tests\/unit\/magic-magnet[^/]*$/],
  },
  {
    id: 'balloon-pop',
    game: 'balloon',
    content: 'balloon-pop',
    specPrefix: 'balloon-pop',
    extraMatch: [/^tests\/unit\/balloon-pop[^/]*$/],
  },
  {
    id: 'number-bridge',
    game: 'numberBridge',
    content: 'number-bridge',
    specPrefix: 'number-bridge',
    extraMatch: [
      /^public\/art\/props\/(bridge-stone|stone-pile)\.(svg|webp)$/,
      /^tests\/unit\/number-bridge[^/]*$/,
    ],
  },
];

/**
 * Core / shared runtime and build config: a change here can break any world, so
 * the selector returns the full e2e suite.
 */
export const CORE_PATHS = [
  // Engine / boot
  /^src\/game\/(createGame|appContext|launchScenes|baseSize)\.ts$/,
  /^src\/games\/templates\//,
  /^src\/worlds\/MapScene\.ts$/,
  /^src\/anim\/PreloadScene\.ts$/,
  /^src\/pwa(\.ts|\/)/,
  /^src\/main\.ts$/,
  // Shell + HUD (and the shell-adjacent press guard / profile select)
  /^src\/ui\/(shell|hud|pressGuard|profileSelect)\.ts$/,
  /^src\/styles\/shell\.css$/,
  // Audio
  /^src\/core\/audio\//,
  // Storage / save
  /^src\/core\/storage\//,
  // Shared feature flags
  /^src\/config\//,
  // vite / playwright / package / tsconfig
  /^package(-lock)?\.json$/,
  /^vite\.config\./,
  /^vitest\.config\./,
  /^playwright\.config\./,
  /^tsconfig(\..+)?\.json$/,
  // Workflows and CI config
  /^\.github\//,
];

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

const DISK_SPECS = listSpecs(ROOT);

function specsForPrefixes(prefixes, extra = []) {
  const prefs = Array.isArray(prefixes) ? prefixes : [prefixes];
  const out = new Set(extra);
  for (const s of DISK_SPECS) {
    if (!s.startsWith(E2E) || !s.endsWith('.spec.ts')) continue;
    const name = s.slice(E2E.length);
    if (prefs.some((p) => name.startsWith(p))) out.add(s);
  }
  return [...out].sort();
}

/**
 * Picker consumers and shared-module reachability, scanned from the e2e specs
 * and the src/public import graph so the lists cannot drift.
 */
const DERIVED = buildDerivedMaps(ROOT, DISK_SPECS, WORLD_PATHS, specsForPrefixes);
PICKER_SPECS = DERIVED.pickerSpecs;

function derivedSpecsFor(file) {
  return DERIVED.specsFor(file);
}

function ruleFromWorld(world) {
  const match = [];
  if (world.game) match.push(new RegExp(`^src\\/games\\/${world.game}\\/`));
  if (world.world) match.push(new RegExp(`^src\\/worlds\\/${world.world}`));
  if (world.content) match.push(new RegExp(`^src\\/content\\/games\\/${world.content}\\.json$`));
  if (world.extraMatch) match.push(...world.extraMatch);
  return {
    id: world.id,
    match,
    specs: specsForPrefixes(world.specPrefix, world.extraSpecs ?? []),
  };
}

/**
 * Shared / feature rules that are not a single world path. Every tests/e2e/*.spec.ts
 * must appear in some `specs` list or in SMOKE_SPECS.
 */
const EXTRA_RULES = [
  {
    // Games-room replay (game-shell AC-34): a change to a world-only scene (PicnicScene, RestaurantScene, …)
    // must also run the shared replay spec. Derived from GAMES_ROOM_REPLAY_GAMES; not extraSpecs on each
    // world, so helpers/art listed in extraMatch stay world-only.
    id: 'games-room-replay',
    match: [...GAMES_ROOM_REPLAY_GAMES].map((game) => new RegExp(`^src\\/games\\/${game}\\/`)),
    specs: [GAMES_ROOM_REPLAY_SPEC],
  },
  {
    // The shared picker and station trail are the way into every world with 2+ games (and the coming-soon picker for a world with none).
    id: 'picker',
    match: [/^src\/ui\/picker\//],
    specs: PICKER_SPECS,
  },
  {
    // The shared Workshop chrome kit (docs/specs/home-h2.md), proved on Shadow Match.
    id: 'home-h2',
    match: [/^src\/ui\/chromeKit(Overlay)?\.ts$/, /^src\/content\/gameHints\.ts$/, /^tests\/(unit|e2e)\/home-h2/],
    specs: ['tests/e2e/home-h2.kit.spec.ts', 'tests/e2e/shadow-match.journey.spec.ts'],
  },
  {
    id: 'picker-press-through',
    match: [/^tests\/e2e\/helpers\/pickerPressThrough\.ts$/],
    specs: ['tests/e2e/picker.press-through.spec.ts'],
  },
  {
    // Workshop free placement (docs/specs/workshop-free-placement.md): its engine folder is covered by the mystery-egg rule; the
    // parent screen (the "always show markers" switch) selects its spec too. schema.ts is core (full suite).
    id: 'workshop-free-placement',
    match: [/^src\/ui\/parent\.ts$/, /^tests\/(unit|e2e)\/workshop-free-placement/],
    specs: ['tests/e2e/workshop-free-placement.spec.ts'],
  },
  {
    // Workshop features (docs/specs/workshop-features.md): the parent switches and its own tests select its spec;
    // main.ts / PreloadScene / launchScenes / schema.ts are core (full suite).
    id: 'workshop-features',
    match: [/^src\/ui\/parent\.ts$/, /^tests\/(unit|e2e)\/workshop-features/],
    specs: ['tests/e2e/workshop-features.spec.ts'],
  },
  {
    id: 'home-game-hints',
    match: [/^src\/games\/homeGameHint\.ts$/, /^tests\/unit\/home-game-hint[^/]*$/],
    specs: [
      'tests/e2e/home-game-hints.spec.ts',
      'tests/e2e/picnic-train.journey.spec.ts',
      'tests/e2e/balloon-pop.journey.spec.ts',
    ],
  },
  {
    id: 'credits',
    match: [/^src\/content\/credits[^/]*$/, /^src\/ui\/credits\.ts$/, /^tests\/unit\/credits[^/]*$/],
    specs: ['tests/e2e/credits.spec.ts'],
  },
  {
    id: 'build-info',
    match: [/^src\/buildInfo\.ts$/, /^build\/buildDefines\.ts$/, /^src\/ui\/parent\.ts$/, /^tests\/unit\/buildInfo[^/]*$/],
    specs: ['tests/e2e/buildInfo.spec.ts'],
  },
  {
    // The per-child parent profile page (name, age track, language, age5 French-higher / difficulty, reset progress).
    id: 'parent-profile',
    match: [
      /^src\/ui\/parent\.ts$/,
      /^src\/ui\/parentLevels\.ts$/,
      /^src\/ui\/parentProfileEdits\.ts$/,
      /^tests\/unit\/(parent-profile|profileLanguage|startingLevel|startFloor)[^/]*$/,
    ],
    specs: ['tests/e2e/parent-profile.spec.ts'],
  },
  {
    id: 'help-card',
    // shell.ts is core (full suite); the rule keeps this spec reachable in the map.
    match: [/^src\/ui\/shell\.ts$/],
    specs: ['tests/e2e/help-card.shell.spec.ts'],
  },
  {
    id: 'press-guard',
    // pressGuard.ts and shell.ts are core (full suite); the rule keeps these specs reachable in the map.
    match: [/^src\/ui\/pressGuard\.ts$/, /^src\/ui\/shell\.ts$/],
    specs: ['tests/e2e/parent-gate.press-through.spec.ts', 'tests/e2e/picker.press-through.spec.ts'],
  },
  {
    id: 'parent-gate',
    // profileSelect.ts, hud.ts and shell.css are core (full suite). Unit tests and the
    // parent-profile-adjacent files still select only the gate spec.
    match: [/^tests\/unit\/parent-gate[^/]*$/],
    specs: ['tests/e2e/parent-gate.spec.ts'],
  },
  {
    id: 'time-economy-flag',
    // src/config/** and schema.ts are core (full suite). Parent UI and the flag unit tests
    // still select the flag-off spec.
    match: [/^src\/ui\/parent\.ts$/, /^tests\/unit\/timeEconomy[^/]*$/, /^tests\/setup\/timeEconomyOn\.ts$/],
    specs: ['tests/e2e/time-economy-flag.spec.ts'],
  },
  {
    // parent.ts exports renderParentGate, which shell.ts uses for the in-game gate.
    // Further consumers (parent-gate.spec, credits.spec, journey/platform gate tests)
    // are derived from unique test ids / gate copy, not listed here.
    // The profile-select gate button is in profileSelect.ts (core → full suite).
    id: 'parent-gate-press-through',
    match: [/^src\/ui\/parent\.ts$/],
    specs: ['tests/e2e/parent-gate.press-through.spec.ts'],
  },
];

/** Explicit map, built from WORLD_PATHS plus the shared/feature rules above. */
export const GAME_RULES = [...WORLD_PATHS.map(ruleFromWorld), ...EXTRA_RULES];

/**
 * The only paths that select nothing: clearly non-runtime. Unmapped code, config
 * and tooling fall through to the full suite instead.
 */
const NO_E2E = [
  /\.md$/i,
  /^docs\//,
  // Prototype files at the repository root (not built by Vite).
  /^(index\.html|app\.js|style\.css|sw\.js|manifest\.json|icon[^/]*)$/,
  // PWA web manifest (install metadata: name, short_name, shortcuts); unit-tested only, no e2e reads it.
  /^public\/manifest\.json$/,
  // Unit-only tests (game-mapped ones are handled by GAME_RULES / CORE_PATHS before this point).
  /^tests\/unit\//,
  // Tooling that no browser test exercises: merge/risk-tier scripts and hooks, unit-tested only.
  /^bin\//,
  /^\.claude\//,
  /^scripts\/risk-tier\.(mjs|d\.mts)$/,
  /^scripts\/merge-pr-lib\.(mjs|d\.mts)$/,
];

const norm = (f) => f.trim().replace(/\\/g, '/').replace(/^\.\//, '');

export function parseChangedFiles(text) {
  return text
    .split(/\r?\n/)
    .map(norm)
    .filter(Boolean);
}

function allSpecs(existingSpecs) {
  if (existingSpecs) return [...existingSpecs].sort();
  return [...DISK_SPECS].sort();
}

/**
 * @param {string[]} changedFiles repo-relative paths
 * @param {string[]} [existingSpecs] when given, selected specs not in this list (deleted) are dropped
 * @returns {string[]} sorted, de-duplicated spec paths
 */
export function selectAffectedE2e(changedFiles, existingSpecs) {
  const selected = new Set();
  let wantFull = false;
  for (const raw of changedFiles) {
    const file = norm(raw);
    if (!file) continue;

    if (file.startsWith(E2E) && file.endsWith('.spec.ts')) {
      selected.add(file);
      continue;
    }

    if (CORE_PATHS.some((re) => re.test(file))) {
      wantFull = true;
      continue;
    }

    let direct = false;
    for (const rule of GAME_RULES) {
      if (rule.match.some((re) => re.test(file))) {
        direct = true;
        for (const s of rule.specs) selected.add(s);
      }
    }
    // Widen an already-mapped helper, src module or art file with the specs/worlds
    // that actually import or reference it. Unmapped files still fall through to the
    // full suite; this only fills gaps in a stale extraMatch list.
    if (direct) {
      for (const s of derivedSpecsFor(file)) selected.add(s);
      continue;
    }
    if (NO_E2E.some((re) => re.test(file))) continue;
    // Unmapped code, config, scripts, tooling, unknown paths: full suite, never zero.
    wantFull = true;
  }
  if (wantFull) return allSpecs(existingSpecs);
  let result = [...selected];
  if (existingSpecs) {
    const keep = new Set(existingSpecs);
    result = result.filter((s) => keep.has(s));
  }
  return result.sort();
}

const ZERO_SHA = /^0+$/;

/**
 * Selects specs for `git diff base...head`. Never selects zero specs because the diff is unavailable:
 * a missing/all-zeros base or a throwing `diff` returns the full e2e suite plus a `::warning::` line.
 *
 * @param {{ base?: string, head?: string, diff: (range: string) => string, existingSpecs?: string[] }} opts
 *   `diff(range)` returns `git diff --name-only <range>` output and may throw.
 * @returns {{ changed: string[], specs: string[], warning: string | null }}
 */
export function selectAffectedE2eOrFullOnDiffFailure({ base, head = 'HEAD', diff, existingSpecs }) {
  const full = () => allSpecs(existingSpecs);
  const trimmed = (base ?? '').trim();
  if (!trimmed || ZERO_SHA.test(trimmed)) {
    return {
      changed: [],
      specs: full(),
      warning: '::warning::affected-e2e: diff base was missing or unusable (empty or all zeros); running the full e2e suite instead of skipping.',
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
      specs: full(),
      warning: `::warning::affected-e2e: git diff failed for ${range} (${reason}); running the full e2e suite instead of skipping.`,
    };
  }
  return { changed, specs: selectAffectedE2e(changed, existingSpecs), warning: null };
}

/** @deprecated Use selectAffectedE2eOrFullOnDiffFailure. Kept as an alias. */
export const selectAffectedE2eOrSmokeOnDiffFailure = selectAffectedE2eOrFullOnDiffFailure;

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
    // Missing base or a failed diff selects the full suite with a warning, never zero specs.
    const r = selectAffectedE2eOrFullOnDiffFailure({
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

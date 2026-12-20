import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CORE_PATHS,
  GAME_RULES,
  GAMES_ROOM_REPLAY_GAMES,
  GAMES_ROOM_REPLAY_SPEC,
  PICKER_HINTS,
  PICKER_SPECS,
  SMOKE_SPECS,
  WORLD_PATHS,
  listSpecs,
  parseArgs,
  parseChangedFiles,
  selectAffectedE2e,
  selectAffectedE2eOrFullOnDiffFailure,
} from '../../scripts/affected-e2e.mjs';
import {
  checkHeadAndCount,
  classifyTier,
  flattenPages,
  formatStatusPayload,
  maxTier,
} from '../../scripts/risk-tier.mjs';
import {
  CI_PATHS_IGNORE,
  decide,
  evaluateApproval,
  evaluateChecks,
  formatChecklist,
  isDocsOnly,
  parseArgs as parseMergeArgs,
  parseVerdicts,
  readTierStatus,
} from '../../scripts/merge-pr-lib.mjs';

const root = path.resolve(__dirname, '..', '..');
const e2eDir = path.join(root, 'tests', 'e2e');

/** Recursive listing used for map-coverage, matching production `listSpecs`. */
function listSpecsOnDisk(dir: string, prefix = 'tests/e2e'): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) out.push(...listSpecsOnDisk(path.join(dir, entry.name), rel));
    else if (entry.name.endsWith('.spec.ts')) out.push(rel);
  }
  return out.sort();
}

const specsOnDisk = listSpecsOnDisk(e2eDir);

const SMOKE = ['tests/e2e/hud.spec.ts', 'tests/e2e/journey.spec.ts'];
const FULL = specsOnDisk;

const HOME_SPECS = ['tests/e2e/home-workshop.journey.spec.ts', 'tests/e2e/home-workshop.parent.spec.ts', 'tests/e2e/home-workshop.progression.spec.ts'];

describe('affected e2e selection', () => {
  it('the named smoke pair is still journey + hud (no longer a fallback)', () => {
    expect([...SMOKE_SPECS].sort()).toEqual(SMOKE);
  });

  it('empty input selects nothing', () => {
    expect(selectAffectedE2e([])).toEqual([]);
  });

  it('docs-only and markdown-only changes select nothing', () => {
    expect(selectAffectedE2e(['docs/PROCESS.md', 'README.md', 'docs/specs/sorting-beds.md', 'AGENTS.md'])).toEqual([]);
  });

  it('unrelated tooling (prototype files, unit-only tests) selects nothing', () => {
    expect(selectAffectedE2e(['index.html', 'app.js', 'style.css', 'sw.js', 'tests/unit/storage.test.ts'])).toEqual([]);
  });

  it('a PWA manifest-only change (public/manifest.json, e.g. short_name) selects no e2e specs', () => {
    expect(selectAffectedE2e(['public/manifest.json'])).toEqual([]);
    expect(selectAffectedE2e(['public/manifest.json', 'tests/unit/he-json.keys.test.ts'])).toEqual([]);
  });

  it('an unmapped source path selects the full e2e suite, never zero specs', () => {
    expect(selectAffectedE2e(['unknown/path.ts'])).toEqual(FULL);
  });

  it('unmapped scripts, tools, build helpers and odd config names select the full e2e suite', () => {
    for (const f of ['scripts/some-new-script.mjs', 'tools/art-preview/render.ts', 'build/otherHelper.ts', 'eslint.config.js', '.nvmrc', 'tests/fixtures/other/data.json']) {
      expect(selectAffectedE2e([f]), f).toEqual(FULL);
    }
  });

  it('build info files select the buildInfo spec only', () => {
    for (const f of ['src/buildInfo.ts', 'build/buildDefines.ts', 'tests/unit/buildInfo.test.ts', 'tests/e2e/buildInfo.spec.ts']) {
      expect(selectAffectedE2e([f]), f).toEqual(['tests/e2e/buildInfo.spec.ts']);
    }
  });

  it('the parent screen selects every e2e spec that reaches parent.ts (its test ids, gate copy, or parentGate helper), plus the time-economy flag spec', () => {
    expect(selectAffectedE2e(['src/ui/parent.ts'])).toEqual([
      'tests/e2e/balloon-pop.journey.spec.ts',
      'tests/e2e/buildInfo.spec.ts',
      'tests/e2e/credits.spec.ts',
      'tests/e2e/home-workshop.parent.spec.ts',
      'tests/e2e/journey.spec.ts',
      'tests/e2e/leisure-colouring.platform.spec.ts',
      'tests/e2e/parent-gate.press-through.spec.ts',
      'tests/e2e/parent-gate.spec.ts',
      'tests/e2e/parent-profile.spec.ts',
      'tests/e2e/picnic-train.platform.spec.ts',
      'tests/e2e/shadow-match.journey.spec.ts',
      'tests/e2e/sorting-beds.platform.spec.ts',
      'tests/e2e/time-economy-flag.spec.ts',
      'tests/e2e/who-is-hiding.journey.spec.ts',
      'tests/e2e/who-lives-here.journey.spec.ts',
      'tests/e2e/workshop-features.spec.ts',
      'tests/e2e/workshop-free-placement.spec.ts',
    ]);
  });

  it('the settings schema is core storage and selects the full e2e suite', () => {
    expect(selectAffectedE2e(['src/core/storage/schema.ts'])).toEqual(FULL);
  });

  it('[AC-02] the launch race files (main.ts, PreloadScene) and the workshop-features tests select the workshop-features spec', () => {
    for (const f of ['src/main.ts', 'src/anim/PreloadScene.ts', 'src/game/launchScenes.ts', 'tests/unit/workshop-features.sim.test.ts']) {
      expect(selectAffectedE2e([f]), f).toContain('tests/e2e/workshop-features.spec.ts');
    }
  });

  it('the parent profile page files and unit tests select the parent-profile spec', () => {
    for (const f of [
      'src/ui/parentLevels.ts',
      'src/ui/parentProfileEdits.ts',
      'tests/unit/parent-profile.test.ts',
      'tests/unit/profileLanguage.test.ts',
      'tests/unit/profileLanguage.wiring.test.ts',
      'tests/unit/startingLevel.test.ts',
      'tests/unit/startFloor.test.ts',
      'tests/unit/parent-profile.floor.test.ts',
      'tests/unit/parent-profile.wiring.test.ts',
      'tests/e2e/parent-profile.spec.ts',
    ]) {
      expect(selectAffectedE2e([f]), f).toEqual(['tests/e2e/parent-profile.spec.ts']);
    }
  });

  it('a game-only change selects that game specs and not the whole suite', () => {
    const picked = selectAffectedE2e(['src/games/sorting/sortingLogic.ts']);
    expect(picked).toEqual(['tests/e2e/game-shell.games-room-replay.spec.ts', 'tests/e2e/sorting-beds.journey.spec.ts', 'tests/e2e/sorting-beds.platform.spec.ts']);
  });

  it('picnic train files select the picnic train specs, and a picker change also re-runs the sorting journey', () => {
    const picnicSpecs = [
      'tests/e2e/picnic-train.journey.spec.ts',
      'tests/e2e/picnic-train.picker.spec.ts',
      'tests/e2e/picnic-train.platform.spec.ts',
    ];
    expect(selectAffectedE2e(['src/games/picnic/picnicLogic.ts'])).toEqual([GAMES_ROOM_REPLAY_SPEC, ...picnicSpecs].sort());
    expect(selectAffectedE2e(['src/content/games/picnic-train.json'])).toEqual(picnicSpecs);
    expect(selectAffectedE2e(['tests/unit/picnic-train.logic.test.ts'])).toEqual(picnicSpecs);
    const picker = selectAffectedE2e(['src/ui/picker/pickerModel.ts']);
    expect(picker).toContain('tests/e2e/picnic-train.picker.spec.ts');
    expect(picker).toContain('tests/e2e/sorting-beds.journey.spec.ts');
  });

  it('game content JSON selects that game specs', () => {
    expect(selectAffectedE2e(['src/content/games/animal-restaurant.json'])).toEqual([
      'tests/e2e/animal-restaurant.journey.spec.ts',
      'tests/e2e/animal-restaurant.stretch.spec.ts',
    ]);
  });

  it('game unit tests select that game specs', () => {
    expect(selectAffectedE2e(['tests/unit/who-is-hiding.audio.test.ts'])).toEqual([
      'tests/e2e/hiding.spec.ts',
      'tests/e2e/who-is-hiding.journey.spec.ts',
      'tests/e2e/who-is-hiding.missing.spec.ts',
    ]);
    expect(selectAffectedE2e(['tests/unit/restaurantLayout.test.ts'])).toEqual([
      'tests/e2e/animal-restaurant.journey.spec.ts',
      'tests/e2e/animal-restaurant.stretch.spec.ts',
    ]);
  });

  it('colouring core and colouring game map to all four colouring specs', () => {
    const expected = [
      'tests/e2e/leisure-colouring.art.spec.ts',
      'tests/e2e/leisure-colouring.journey.spec.ts',
      'tests/e2e/leisure-colouring.landscape-phone.spec.ts',
      'tests/e2e/leisure-colouring.platform.spec.ts',
    ];
    expect(selectAffectedE2e(['src/core/colouring/store.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['src/games/colouring/ColouringScene.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['tests/shared/leisureColouringPages.ts'])).toEqual(expected);
  });

  it('orchestra game selects the orchestra picker and reverse specs', () => {
    expect(selectAffectedE2e(['src/games/orchestra/orchestraGame.ts'])).toEqual([
      GAMES_ROOM_REPLAY_SPEC,
      'tests/e2e/kitchen-orchestra.picker.spec.ts',
      'tests/e2e/kitchen-orchestra.reverse.spec.ts',
    ]);
  });

  it('Number Bridge changes select its journey; picker changes also select the Number Garden games', () => {
    const expected = ['tests/e2e/number-bridge.journey.spec.ts'];
    expect(selectAffectedE2e(['src/games/numberBridge/NumberBridgeScene.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['src/content/games/number-bridge.json'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/props/bridge-stone.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/props/stone-pile.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['tests/unit/number-bridge.machine.test.ts'])).toEqual(expected);
    const picker = selectAffectedE2e(['src/ui/picker/pickerModel.ts']);
    expect(picker).toContain('tests/e2e/number-bridge.journey.spec.ts');
    expect(picker).toContain('tests/e2e/sorting-beds.journey.spec.ts');
    expect(picker).toContain('tests/e2e/picnic-train.picker.spec.ts');
  });

  it('word train selects its journey spec, and picker files select word train too', () => {
    const expected = ['tests/e2e/word-train.journey.spec.ts'];
    expect(selectAffectedE2e(['src/games/wordTrain/WordTrainScene.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['src/content/games/word-train.json'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/word-train/wagon.svg'])).toEqual(expected);
    expect(selectAffectedE2e(['tests/unit/word-train.machine.test.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['src/ui/picker/gamePicker.ts'])).toEqual(
      expect.arrayContaining(['tests/e2e/word-train.journey.spec.ts']),
    );
  });

  it('travel suitcase selects its journey spec (and sortPackMotion also selects sorting beds)', () => {
    const expected = ['tests/e2e/travel-suitcase.journey.spec.ts'];
    expect(selectAffectedE2e(['src/games/travelSuitcase/SuitcaseScene.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['src/content/games/travel-suitcase.json'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/props/suitcase-back.svg'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/props/suitcase-front.svg'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/props/suitcase-back.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/props/suitcase-front.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['tests/unit/travel-suitcase.round.test.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['src/anim/sortPackMotion.ts'])).toEqual([
      'tests/e2e/sorting-beds.journey.spec.ts',
      'tests/e2e/sorting-beds.platform.spec.ts',
      'tests/e2e/travel-suitcase.journey.spec.ts',
    ]);
    expect(selectAffectedE2e(['src/ui/picker/gamePicker.ts'])).toEqual(
      expect.arrayContaining([
        'tests/e2e/kitchen-orchestra.picker.spec.ts',
        'tests/e2e/picker.press-through.spec.ts',
        'tests/e2e/travel-suitcase.journey.spec.ts',
      ]),
    );
  });


  it('potion lab selects its journey and the science world map spec', () => {
    const expected = ['tests/e2e/potion-lab.journey.spec.ts', 'tests/e2e/science-world.map.spec.ts'];
    expect(selectAffectedE2e(['src/games/potionLab/PotionScene.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['src/content/games/potion-lab.json'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/palette/pot-red.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/props/mixing-bowl.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['tests/unit/potion-lab.machine.test.ts'])).toEqual(expected);
  });

  it('sticker-board source, content, art and unit tests select the sticker-board specs only', () => {
    const expected = [
      'tests/e2e/sticker-board.journey.spec.ts',
      'tests/e2e/sticker-board.landscape-phone.spec.ts',
    ];
    for (const f of [
      'src/games/stickers/StickerBoardScene.ts',
      'src/core/stickers/seed.ts',
      'src/content/games/sticker-board.json',
      'src/ui/stickerBoardChrome.ts',
      'src/assets/art/stickerBoardManifest.ts',
      'public/art/stickers/rocket.svg',
      'public/art/scenes/sticker-board/space-landscape.webp',
      'tests/unit/sticker-board.content.test.ts',
    ]) {
      expect(selectAffectedE2e([f]), f).toEqual(expected);
    }
    expect(selectAffectedE2e(['tests/e2e/sticker-board.journey.spec.ts'])).toEqual(['tests/e2e/sticker-board.journey.spec.ts']);
  });

  it('the shared phone chrome reflow (portrait and landscape) selects the Sticker Board and Colouring Time specs, not the smoke set', () => {
    const expected = [
      'tests/e2e/leisure-colouring.art.spec.ts',
      'tests/e2e/leisure-colouring.journey.spec.ts',
      'tests/e2e/leisure-colouring.landscape-phone.spec.ts',
      'tests/e2e/leisure-colouring.platform.spec.ts',
      'tests/e2e/sticker-board.journey.spec.ts',
      'tests/e2e/sticker-board.landscape-phone.spec.ts',
    ];
    for (const f of [
      'src/ui/phoneChromeLayout.ts',
      'tests/e2e/helpers/phoneChromeCheck.ts',
      'tests/unit/phoneChromeLayout.test.ts',
      'tests/unit/phoneChromeLayout.landscape.test.ts',
    ]) {
      expect(selectAffectedE2e([f]), f).toEqual(expected);
    }
  });

  it('wardrobe source, content, art, dress helper, map mascot and unit tests select both wardrobe specs only, not the whole suite', () => {
    const expected = ['tests/e2e/wardrobe.journey.spec.ts', 'tests/e2e/wardrobe.pass2.spec.ts'];
    for (const f of [
      'src/core/wardrobe/model.ts',
      'src/core/wardrobe/store.ts',
      'src/core/wardrobe/layout.ts',
      'src/core/wardrobe/dress.ts',
      'src/worlds/mapBear.ts',
      'tests/unit/wardrobe.dress.test.ts',
      'tests/unit/wardrobe.dressSites.test.ts',
      'src/content/wardrobe/items.json',
      'src/content/wardrobe/anchors.json',
      'src/games/wardrobe/WardrobeScene.ts',
      'src/ui/wardrobeChrome.ts',
      'src/assets/art/wardrobeManifest.ts',
      'public/art/wardrobe/crown.svg',
      'tests/unit/wardrobe.model.test.ts',
      'tests/unit/wardrobeArt.test.ts',
    ]) {
      expect(selectAffectedE2e([f]), f).toEqual(expected);
    }
    expect(expected.length).toBeLessThan(specsOnDisk.length);
  });

  it('a changed wardrobe spec selects itself', () => {
    expect(selectAffectedE2e(['tests/e2e/wardrobe.journey.spec.ts'])).toEqual(['tests/e2e/wardrobe.journey.spec.ts']);
    expect(selectAffectedE2e(['tests/e2e/wardrobe.pass2.spec.ts'])).toEqual(['tests/e2e/wardrobe.pass2.spec.ts']);
  });

  it('wardrobe Pass 2 does not add MapScene or Character to the wardrobe-only rule: they are core/unmapped and select the full suite', () => {
    expect(selectAffectedE2e(['src/worlds/MapScene.ts'])).toEqual(FULL);
    expect(selectAffectedE2e(['src/anim/Character.ts'])).toEqual(FULL);
  });

  it('sink or float selects its journey and the science world map spec', () => {
    const expected = ['tests/e2e/science-world.map.spec.ts', 'tests/e2e/sink-or-float.journey.spec.ts'];
    expect(selectAffectedE2e(['src/games/sinkFloat/SinkFloatScene.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['src/content/games/sink-or-float.json'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/props/water-tank.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/props/float-apple.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['tests/unit/sink-or-float.machine.test.ts'])).toEqual(expected);
  });

  it('magic magnet selects its journey and the science world map spec', () => {
    const expected = ['tests/e2e/magic-magnet.journey.spec.ts', 'tests/e2e/science-world.map.spec.ts'];
    expect(selectAffectedE2e(['src/games/magicMagnet/MagnetScene.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['src/content/games/magic-magnet.json'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/magnet/magnet.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/magnet/nail.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['tests/unit/magic-magnet.machine.test.ts'])).toEqual(expected);
  });

  it('letter-monster changes select the letter-monster journey spec', () => {
    const expected = ['tests/e2e/letter-monster.journey.spec.ts'];
    expect(selectAffectedE2e(['src/games/letterMonster/LetterMonsterScene.ts'])).toEqual(expected);
    expect(selectAffectedE2e(['src/content/games/letter-monster.json'])).toEqual(expected);
    expect(selectAffectedE2e(['public/art/props/monster-closed.webp'])).toEqual(expected);
    expect(selectAffectedE2e(['tests/unit/letter-monster.machine.test.ts'])).toEqual(expected);
  });

  it('seed to flower selects its journey only (the shared picker has its own mapping)', () => {
    expect(selectAffectedE2e(['src/games/seedFlower/seedFlowerMachine.ts'])).toEqual(['tests/e2e/seed-to-flower.journey.spec.ts']);
    expect(selectAffectedE2e(['src/content/games/seed-to-flower.json'])).toEqual(['tests/e2e/seed-to-flower.journey.spec.ts']);
  });

  it('src/ui/picker/** selects ALL picker-related specs (every world picker and the trail), not the full suite', () => {
    const expected = [...PICKER_SPECS].sort();
    for (const f of [
      'src/ui/picker/pickerModel.ts',
      'src/ui/picker/trailModel.ts',
      'src/ui/picker/gamePicker.ts',
      'src/ui/picker/pickerAssets.ts',
    ]) {
      expect(selectAffectedE2e([f]), f).toEqual(expected);
    }
  });

  it('the picker mapping is one merged rule: no other rule also matches src/ui/picker/**', () => {
    const rules = GAME_RULES.filter((r: { match: RegExp[] }) => r.match.some((re) => re.test('src/ui/picker/pickerModel.ts')));
    expect(rules.map((r: { id: string }) => r.id)).toEqual(['picker']);
  });

  it('the station-trail unit tests and the world trail wiring select only the trail specs', () => {
    const trail = ['tests/e2e/station-trail.spec.ts'];
    expect(selectAffectedE2e(['tests/unit/station-trail.model.test.ts'])).toEqual(trail);
    expect(selectAffectedE2e(['src/worlds/worldTrail.ts'])).toEqual(trail);
  });

  it('credits content and UI select the credits spec', () => {
    expect(selectAffectedE2e(['src/content/credits.json'])).toEqual(['tests/e2e/credits.spec.ts']);
    expect(selectAffectedE2e(['src/content/credits.ts'])).toEqual(['tests/e2e/credits.spec.ts']);
    // home-workshop.parent.spec taps `credits-back` (system Back on credits, home-workshop AC-20), so it reaches credits.ts too.
    expect(selectAffectedE2e(['src/ui/credits.ts'])).toEqual(['tests/e2e/credits.spec.ts', 'tests/e2e/home-workshop.parent.spec.ts']);
  });

  it('a core/engine change selects the full e2e suite', () => {
    expect(selectAffectedE2e(['src/core/audio/manager.ts'])).toEqual(FULL);
    expect(selectAffectedE2e(['src/game/createGame.ts'])).toEqual(FULL);
    expect(selectAffectedE2e(['src/games/templates/choiceServe.ts'])).toEqual(FULL);
    expect(selectAffectedE2e(['src/worlds/MapScene.ts'])).toEqual(FULL);
  });

  it('vite, playwright and package config select the full e2e suite', () => {
    for (const f of ['package.json', 'package-lock.json', 'vite.config.ts', 'vitest.config.ts', 'playwright.config.ts', 'tsconfig.json']) {
      expect(selectAffectedE2e([f]), f).toEqual(FULL);
    }
  });

  it('a game folder without dedicated e2e specs (bubbles) is unmapped and selects the full e2e suite', () => {
    expect(selectAffectedE2e(['src/games/bubbles/BubblesScene.ts'])).toEqual(FULL);
  });

  it('shared e2e helpers: journey stays full-suite; mapped helpers are widened to every spec that imports them', () => {
    expect(selectAffectedE2e(['tests/e2e/helpers/journey.ts'])).toEqual(FULL);
    expect(selectAffectedE2e(['tests/e2e/helpers/pickerPressThrough.ts'])).toEqual([
      'tests/e2e/picker.press-through.spec.ts',
    ]);
    expect(selectAffectedE2e(['tests/e2e/helpers/colouringArtCheck.ts'])).toEqual([
      'tests/e2e/leisure-colouring.art.spec.ts',
      'tests/e2e/leisure-colouring.journey.spec.ts',
      'tests/e2e/leisure-colouring.landscape-phone.spec.ts',
      'tests/e2e/leisure-colouring.platform.spec.ts',
    ]);
    expect(selectAffectedE2e(['tests/e2e/helpers/picnic.ts'])).toEqual([
      'tests/e2e/home-game-hints.spec.ts',
      'tests/e2e/picnic-train.journey.spec.ts',
      'tests/e2e/picnic-train.picker.spec.ts',
      'tests/e2e/picnic-train.platform.spec.ts',
    ]);
    expect(selectAffectedE2e(['tests/e2e/helpers/mainThread.ts'])).toEqual([
      'tests/e2e/home-workshop.journey.spec.ts',
      'tests/e2e/home-workshop.parent.spec.ts',
      'tests/e2e/home-workshop.progression.spec.ts',
      'tests/e2e/parent-gate.press-through.spec.ts',
    ]);
  });

  it('mixed core + game selects the full e2e suite (core wins)', () => {
    expect(selectAffectedE2e(['src/core/audio/manager.ts', 'src/games/hiding/HidingScene.ts', 'src/games/hiding/hidingRound.ts'])).toEqual(FULL);
  });

  it('Shadow Match content selects only the Shadow Match journey and the chrome-kit spec', () => {
    expect(selectAffectedE2e(['src/content/games/shadow-match.json'])).toEqual([
      'tests/e2e/home-h2.kit.spec.ts',
      'tests/e2e/shadow-match.journey.spec.ts',
    ]);
  });

  it('silhouette.ts is imported from src/games/hiding/, so it also selects the Who is Hiding specs that share that folder', () => {
    expect(selectAffectedE2e(['src/anim/silhouette.ts'])).toEqual([
      'tests/e2e/hiding.spec.ts',
      'tests/e2e/home-h2.kit.spec.ts',
      'tests/e2e/shadow-match.journey.spec.ts',
      'tests/e2e/who-is-hiding.journey.spec.ts',
      'tests/e2e/who-is-hiding.missing.spec.ts',
    ]);
  });

  it('Balloon Pop changes select its journey and floating-stage specs only', () => {
    const balloonSpecs = ['tests/e2e/balloon-pop.floating.spec.ts', 'tests/e2e/balloon-pop.journey.spec.ts'];
    expect(selectAffectedE2e(['src/games/balloon/BalloonScene.ts'])).toEqual([GAMES_ROOM_REPLAY_SPEC, ...balloonSpecs].sort());
    expect(selectAffectedE2e(['src/content/games/balloon-pop.json'])).toEqual(balloonSpecs);
  });

  it('shell changes are core and select the full e2e suite', () => {
    expect(selectAffectedE2e(['src/ui/shell.ts'])).toEqual(FULL);
  });

  it('the shell press guard is core and selects the full e2e suite', () => {
    expect(selectAffectedE2e(['src/ui/pressGuard.ts'])).toEqual(FULL);
  });

  it('the shared screens that hold the parent button are core and select the full e2e suite', () => {
    expect(selectAffectedE2e(['src/ui/profileSelect.ts'])).toEqual(FULL);
    expect(selectAffectedE2e(['src/ui/hud.ts'])).toEqual(FULL);
  });

  it('shell.css is core shell styling and selects the full e2e suite', () => {
    expect(selectAffectedE2e(['src/styles/shell.css'])).toEqual(FULL);
  });

  it('parent gate unit tests select only the gate spec (no smoke)', () => {
    expect(selectAffectedE2e(['tests/unit/parent-gate.test.ts'])).toEqual(['tests/e2e/parent-gate.spec.ts']);
  });

  it('the shared parent gate e2e helper is unmapped and selects the full e2e suite', () => {
    expect(selectAffectedE2e(['tests/e2e/helpers/parentGate.ts'])).toEqual(FULL);
  });

  it('the time-economy flag config is core and selects the full e2e suite; its unit tests select only the spec', () => {
    expect(selectAffectedE2e(['src/config/features.ts'])).toEqual(FULL);
    expect(selectAffectedE2e(['tests/unit/timeEconomy.flagOff.test.ts'])).toEqual(['tests/e2e/time-economy-flag.spec.ts']);
  });

  it('a changed spec file selects that spec only', () => {
    expect(selectAffectedE2e(['tests/e2e/sorting-beds.platform.spec.ts'])).toEqual(['tests/e2e/sorting-beds.platform.spec.ts']);
    expect(selectAffectedE2e(['tests/e2e/brand-new.spec.ts'])).toEqual(['tests/e2e/brand-new.spec.ts']);
    expect(selectAffectedE2e(['tests/e2e/parent-gate.spec.ts'])).toEqual(['tests/e2e/parent-gate.spec.ts']);
  });

  it('core package and audio changes select the full e2e suite', () => {
    expect(selectAffectedE2e(['package.json', 'src/core/audio/manager.ts'])).toEqual(FULL);
  });

  it('only keeps selected specs that exist when an existing list is supplied (deleted specs)', () => {
    expect(selectAffectedE2e(['tests/e2e/gone.spec.ts', 'src/ui/credits.ts'], specsOnDisk)).toEqual(['tests/e2e/credits.spec.ts', 'tests/e2e/home-workshop.parent.spec.ts']);
  });

  it('normalises Windows-style separators and blank lines in parsed input', () => {
    expect(parseChangedFiles('src\\games\\sorting\\sortingLogic.ts\n\n  docs/PROCESS.md  \n')).toEqual([
      'src/games/sorting/sortingLogic.ts',
      'docs/PROCESS.md',
    ]);
  });
});

describe('affected e2e diff-base fallbacks', () => {
  const noDiff = () => {
    throw new Error('diff must not be called without a usable base');
  };

  it('uses three-dot base...head and selects from the changed files when the diff works', () => {
    const calls: string[][] = [];
    const r = selectAffectedE2eOrFullOnDiffFailure({
      base: 'abc123',
      head: 'HEAD',
      diff: (...args: string[]) => {
        calls.push(args);
        return 'src/games/sorting/sortingLogic.ts\n';
      },
      existingSpecs: specsOnDisk,
    });
    expect(calls).toEqual([['abc123...HEAD']]);
    expect(r.warning).toBeNull();
    expect(r.changed).toEqual(['src/games/sorting/sortingLogic.ts']);
    expect(r.specs).toEqual(['tests/e2e/game-shell.games-room-replay.spec.ts', 'tests/e2e/sorting-beds.journey.spec.ts', 'tests/e2e/sorting-beds.platform.spec.ts']);
  });

  it('a docs-only diff legitimately selects nothing and does not warn', () => {
    const r = selectAffectedE2eOrFullOnDiffFailure({ base: 'abc123', head: 'HEAD', diff: () => 'docs/PROCESS.md\n', existingSpecs: specsOnDisk });
    expect(r.specs).toEqual([]);
    expect(r.warning).toBeNull();
  });

  it.each([
    ['empty', ''],
    ['undefined', undefined],
    ['all zeros', '0000000000000000000000000000000000000000'],
  ])('a %s base selects the full e2e suite with a warning and never diffs', (_name, base) => {
    const r = selectAffectedE2eOrFullOnDiffFailure({ base: base as string | undefined, head: 'HEAD', diff: noDiff, existingSpecs: specsOnDisk });
    expect(r.specs).toEqual(FULL);
    expect(r.warning).toMatch(/^::warning::/);
    expect(r.warning).toMatch(/base/i);
  });

  it('a throwing git diff selects the full e2e suite with a warning, not an empty selection', () => {
    const r = selectAffectedE2eOrFullOnDiffFailure({
      base: 'deadbeef',
      head: 'HEAD',
      diff: () => {
        throw new Error('fatal: bad revision');
      },
      existingSpecs: specsOnDisk,
    });
    expect(r.specs).toEqual(FULL);
    expect(r.warning).toMatch(/^::warning::/);
    expect(r.warning).toMatch(/diff failed/i);
    expect(r.warning).toContain('fatal: bad revision');
  });
});

describe('affected e2e spec listing', () => {
  it('lists specs recursively so a nested spec is not dropped as deleted', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'affected-e2e-'));
    try {
      const dir = path.join(tmp, 'tests', 'e2e');
      fs.mkdirSync(path.join(dir, 'nested', 'deeper'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'top.spec.ts'), '');
      fs.writeFileSync(path.join(dir, 'nested', 'a.spec.ts'), '');
      fs.writeFileSync(path.join(dir, 'nested', 'deeper', 'b.spec.ts'), '');
      fs.writeFileSync(path.join(dir, 'nested', 'helper.ts'), '');
      const listed = listSpecs(tmp);
      expect(listed).toEqual(['tests/e2e/nested/a.spec.ts', 'tests/e2e/nested/deeper/b.spec.ts', 'tests/e2e/top.spec.ts']);
      expect(selectAffectedE2e(['tests/e2e/nested/a.spec.ts'], listed)).toEqual(['tests/e2e/nested/a.spec.ts']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('lists exactly the real specs on disk, including nested ones', () => {
    expect(listSpecs(root)).toEqual(specsOnDisk);
  });

  it('map-coverage disk helper lists nested specs, not only the top level', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'affected-e2e-disk-'));
    try {
      const dir = path.join(tmp, 'tests', 'e2e');
      fs.mkdirSync(path.join(dir, 'nested'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'top.spec.ts'), '');
      fs.writeFileSync(path.join(dir, 'nested', 'inner.spec.ts'), '');
      expect(listSpecsOnDisk(dir)).toEqual(['tests/e2e/nested/inner.spec.ts', 'tests/e2e/top.spec.ts']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('affected e2e derived consumers', () => {
  it('PICKER_SPECS is scanned from the specs: Leisure Corner, restaurant and the other enterWorldByTap / game-picker consumers are included', () => {
    const must = [
      'tests/e2e/leisure-colouring.journey.spec.ts',
      'tests/e2e/leisure-colouring.platform.spec.ts',
      'tests/e2e/leisure-colouring.landscape-phone.spec.ts',
      'tests/e2e/time-economy-flag.spec.ts',
      'tests/e2e/animal-restaurant.journey.spec.ts',
      'tests/e2e/animal-restaurant.stretch.spec.ts',
      'tests/e2e/kitchen-orchestra.reverse.spec.ts',
      'tests/e2e/help-card.shell.spec.ts',
      'tests/e2e/hud.spec.ts',
      'tests/e2e/wardrobe.pass2.spec.ts',
      'tests/e2e/who-is-hiding.missing.spec.ts',
      'tests/e2e/who-lives-here.mystery.spec.ts',
      'tests/e2e/home-h2.kit.spec.ts',
      'tests/e2e/home-game-hints.spec.ts',
      'tests/e2e/picker.press-through.spec.ts',
    ];
    for (const s of must) expect(PICKER_SPECS, s).toContain(s);
    // Colouring art checks enter the page directly, not through a world picker.
    expect(PICKER_SPECS).not.toContain('tests/e2e/leisure-colouring.art.spec.ts');
  });

  it('PICKER_SPECS matches on-disk usage and does not drift from a stale hand-written list', () => {
    const helpersDir = path.join(root, 'tests', 'e2e', 'helpers');
    const pickerHelpers = new Set(
      fs
        .readdirSync(helpersDir)
        .filter((name) => name.endsWith('.ts') && name !== 'journey.ts')
        .filter((name) => PICKER_HINTS.test(fs.readFileSync(path.join(helpersDir, name), 'utf8')))
        .map((name) => `./helpers/${name.replace(/\.ts$/, '')}`),
    );
    const derived: string[] = [];
    for (const spec of specsOnDisk) {
      const text = fs.readFileSync(path.join(root, spec), 'utf8');
      const imports = [...text.matchAll(/(?:from|import)\s*['"](\.[^'"]+)['"]/g)].map((m) => m[1].replace(/\.ts$/, ''));
      if (PICKER_HINTS.test(text) || imports.some((imp) => pickerHelpers.has(imp))) derived.push(spec);
    }
    expect([...PICKER_SPECS].sort()).toEqual(derived.sort());
  });

  it('shared train layout and motion files select picnic-train as well as the worlds that already listed them', () => {
    const picnic = [
      'tests/e2e/picnic-train.journey.spec.ts',
      'tests/e2e/picnic-train.picker.spec.ts',
      'tests/e2e/picnic-train.platform.spec.ts',
    ];
    const sorting = ['tests/e2e/sorting-beds.journey.spec.ts', 'tests/e2e/sorting-beds.platform.spec.ts'];
    expect(selectAffectedE2e(['src/anim/trainLayout.ts'])).toEqual([...picnic, ...sorting].sort());
    expect(selectAffectedE2e(['src/anim/homesTrainMotion.ts'])).toEqual(
      [
        ...picnic,
        ...sorting,
        'tests/e2e/who-lives-here.journey.spec.ts',
        'tests/e2e/who-lives-here.mystery.spec.ts',
      ].sort(),
    );
  });

  it('public/art/train files select picnic-train and word-train (and sorting-beds, which already listed the folder)', () => {
    expect(selectAffectedE2e(['public/art/train/engine.webp'])).toEqual([
      'tests/e2e/picnic-train.journey.spec.ts',
      'tests/e2e/picnic-train.picker.spec.ts',
      'tests/e2e/picnic-train.platform.spec.ts',
      'tests/e2e/sorting-beds.journey.spec.ts',
      'tests/e2e/sorting-beds.platform.spec.ts',
      'tests/e2e/word-train.journey.spec.ts',
    ]);
  });
});

describe('affected e2e world path map and core paths', () => {
  it('WORLD_PATHS game folders, world files and content JSON exist on disk', () => {
    for (const world of WORLD_PATHS) {
      if (world.game) {
        expect(fs.existsSync(path.join(root, 'src', 'games', world.game)), world.game).toBe(true);
      }
      if (world.content) {
        const content = path.join(root, 'src', 'content', 'games', `${world.content}.json`);
        expect(fs.existsSync(content), world.content).toBe(true);
      }
      if (world.world) {
        const dir = path.join(root, 'src', 'worlds');
        const hits = fs.readdirSync(dir).filter((name) => name.startsWith(world.world as string));
        expect(hits.length, world.world).toBeGreaterThan(0);
      }
    }
  });

  it('a world game folder, content JSON or src/worlds/<world>* file selects only that world\'s prefix specs', () => {
    const restaurant = selectAffectedE2e(['src/games/restaurant/RestaurantScene.ts']);
    expect(restaurant.every((s) => s.startsWith('tests/e2e/animal-restaurant') || s === GAMES_ROOM_REPLAY_SPEC)).toBe(true);
    expect(restaurant).toContain(GAMES_ROOM_REPLAY_SPEC);
    expect(selectAffectedE2e(['src/content/games/animal-restaurant.json']).filter((s) => s !== GAMES_ROOM_REPLAY_SPEC)).toEqual(
      restaurant.filter((s) => s !== GAMES_ROOM_REPLAY_SPEC),
    );
    expect(selectAffectedE2e(['src/worlds/worldTrail.ts']).every((s) => s.startsWith('tests/e2e/station-trail'))).toBe(true);
    expect(selectAffectedE2e(['src/worlds/mapBear.ts'])).toEqual([
      'tests/e2e/wardrobe.journey.spec.ts',
      'tests/e2e/wardrobe.pass2.spec.ts',
    ]);
    expect(selectAffectedE2e(['src/worlds/gamesRoomBackdrop.ts'])).toEqual(HOME_SPECS);
  });

  it('a change to a games-room scene also selects the shared replay spec', () => {
    function listFiles(dir: string, prefix: string): string[] {
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const rel = `${prefix}/${entry.name}`;
        if (entry.isDirectory()) out.push(...listFiles(path.join(dir, entry.name), rel));
        else out.push(rel);
      }
      return out;
    }
    // Call sites, not GAMES_ROOM_REPLAY_GAMES, so a new or dropped createReplayButton is caught.
    const sites = listFiles(path.join(root, 'src', 'games'), 'src/games').filter((f) =>
      fs.readFileSync(path.join(root, f), 'utf8').includes('createReplayButton('),
    );
    expect(new Set(sites.map((f) => f.split('/')[2]))).toEqual(GAMES_ROOM_REPLAY_GAMES);
    for (const f of sites) {
      expect(selectAffectedE2e([f]), f).toContain(GAMES_ROOM_REPLAY_SPEC);
    }
    // World-only helpers and art listed in extraMatch stay off the shared replay spec.
    expect(selectAffectedE2e(['src/anim/trainLayout.ts'])).not.toContain(GAMES_ROOM_REPLAY_SPEC);
  });

  it('core engine, shell+hud, audio, storage, main.ts, package/vite/playwright config and .github select the full suite', () => {
    for (const f of [
      'src/game/createGame.ts',
      'src/game/appContext.ts',
      'src/game/launchScenes.ts',
      'src/main.ts',
      'src/ui/shell.ts',
      'src/ui/hud.ts',
      'src/core/audio/manager.ts',
      'src/core/storage/store.ts',
      'package.json',
      'vite.config.ts',
      'playwright.config.ts',
      '.github/workflows/ci.yml',
    ]) {
      expect(CORE_PATHS.some((re) => re.test(f)), f).toBe(true);
      expect(selectAffectedE2e([f]), f).toEqual(FULL);
    }
  });

  it('docs-only changes still select nothing, even when mixed with other markdown under docs/', () => {
    expect(selectAffectedE2e(['README.md', 'docs/PROCESS.md', 'docs/specs/parent-profile.md'])).toEqual([]);
  });
});

describe('affected e2e map coverage', () => {
  const mapped = new Set<string>([...SMOKE_SPECS, ...GAME_RULES.flatMap((r: { specs: string[] }) => r.specs)]);

  it('every tests/e2e/**/*.spec.ts is reachable by a mapping entry or the named smoke pair (no orphans)', () => {
    const orphans = specsOnDisk.filter((s) => !mapped.has(s));
    expect(orphans).toEqual([]);
  });

  it('every mapped spec exists on disk', () => {
    const missing = [...mapped].filter((s) => !specsOnDisk.includes(s));
    expect(missing).toEqual([]);
  });

  it('every existing spec selects at least itself', () => {
    for (const spec of specsOnDisk) {
      expect(selectAffectedE2e([spec]), spec).toContain(spec);
    }
  });

  it('every src/games/<folder> is covered by a world rule or selects the full suite', () => {
    const folders = fs
      .readdirSync(path.join(root, 'src', 'games'), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    for (const folder of folders) {
      expect(selectAffectedE2e([`src/games/${folder}/x.ts`]).length, folder).toBeGreaterThan(0);
    }
  });
});

describe('affected e2e parseArgs', () => {
  it('treats a bare --base (no value) as an empty base, not as missing/stdin', () => {
    expect(parseArgs(['--base']).base).toBe('');
    expect(parseArgs(['--base', '--head', 'HEAD']).base).toBe('');
    expect(parseArgs(['--head', 'HEAD', '--base']).base).toBe('');
  });

  it('still reads an explicit --base value', () => {
    expect(parseArgs(['--base', 'abc123', '--head', 'HEAD']).base).toBe('abc123');
    expect(parseArgs(['--head', 'HEAD', '--base', 'abc123']).base).toBe('abc123');
  });

  it('leaves base null when --base is omitted, so main can still read stdin', () => {
    expect(parseArgs([]).base).toBeNull();
    expect(parseArgs(['--head', 'HEAD']).base).toBeNull();
  });

  it('empty --base selects the full e2e suite instead of skipping or waiting on stdin', () => {
    const r = selectAffectedE2eOrFullOnDiffFailure({
      base: parseArgs(['--base']).base ?? undefined,
      head: 'HEAD',
      diff: () => {
        throw new Error('diff should not run for an empty base');
      },
      existingSpecs: specsOnDisk,
    });
    expect(r.specs).toEqual(FULL);
    expect(r.warning).toMatch(/missing or unusable/);
  });
});

describe('NO_E2E: merge/risk-tier tooling selects no e2e specs', () => {
  it.each([
    'bin/merge-pr',
    '.claude/hooks/check-changed-ts.sh',
    'scripts/risk-tier.mjs',
    'scripts/risk-tier.d.mts',
    'scripts/merge-pr-lib.mjs',
    'scripts/merge-pr-lib.d.mts',
  ])('%s selects nothing', (file) => {
    expect(selectAffectedE2e([file], specsOnDisk)).toEqual([]);
  });

  it('other scripts still fall through to the full suite', () => {
    expect(selectAffectedE2e(['scripts/other-tool.mjs'], specsOnDisk)).toEqual(FULL);
  });
});

describe('risk-tier.mjs: classifyTier', () => {
  const tier = (...files: Array<string | { filename: string; previous_filename?: string; status?: string }>) => classifyTier(files);
  const added = (filename: string) => ({ filename, status: 'added' });

  it.each([
    // shared hot files
    'src/assets/art/manifest.ts',
    'vite.config.ts',
    'src/content/voiceCatalog.ts',
    'scripts/tts/game-lines.json',
    'src/games/mysteryEgg/worlds.ts',
    'src/content/workshopAssets.json',
    // shared scenes
    'src/worlds/MapScene.ts',
    'src/anim/PreloadScene.ts',
    'src/games/mysteryEgg/MysteryEggScene.ts',
    'src/games/mysteryEgg/workshop/WorkshopScene.ts',
    'src/games/mysteryEgg/workshop/WorkshopLevelScene.ts',
    'src/games/mysteryEgg/workshop/WorkshopFinishedScene.ts',
    'src/games/mysteryEgg/workshop/levelScene.ts',
    // CORE_PATHS boot and shared UI
    'src/game/createGame.ts',
    'src/game/appContext.ts',
    'src/game/launchScenes.ts',
    'src/game/baseSize.ts',
    'src/game/previewRoute.ts',
    'src/game/homeRoutes.ts',
    'src/pwa.ts',
    'src/pwa/register.ts',
    'src/main.ts',
    'src/styles/shell.css',
    'src/ui/picker/levelPicker.ts',
    'src/ui/chromeKit.ts',
    'src/ui/chromeKitOverlay.ts',
    // shared code
    'src/core/storage/save.ts',
    'src/core/audio/voice.ts',
    'src/games/mysteryEgg/workshop/engine/world.ts',
    'src/games/mysteryEgg/workshop/freePlacement/place.ts',
    // CI / build / tooling
    '.github/workflows/ci.yml',
    'playwright.config.ts',
    'vitest.config.ts',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'tsconfig.node.json',
    'src/config/flags.ts',
    'build/anything.js',
    '.claude/settings.json',
    'bin/merge-pr',
    'scripts/risk-tier.mjs',
    'scripts/risk-tier.d.mts',
  ])('red: %s', (file) => {
    expect(tier(file)).toBe('red');
    expect(tier(added(file), { filename: 'public/art/x.webp', status: 'added' })).toBe('red');
  });

  it('scripts/tts/game-lines.json is red while other scripts/tts data is yellow', () => {
    expect(tier('scripts/tts/game-lines.json')).toBe('red');
    expect(tier('scripts/tts/voices.json')).toBe('yellow');
    expect(tier('scripts/tts/nested/lines.json')).toBe('yellow');
  });

  it('scripts/*.mjs is single-level only', () => {
    expect(tier('scripts/foo/bar.mjs')).toBe('yellow');
  });

  it.each([
    'src/content/workshop-levels/l12.json',
    'public/audio/fr/workshop/l12-help.mp3',
    'public/audio/sfx/pop.ogg',
    'public/art/workshop/potion.webp',
  ])('green: %s (added, modified, or no status)', (file) => {
    expect(tier(file)).toBe('green');
    expect(tier({ filename: file, status: 'added' })).toBe('green');
    expect(tier({ filename: file, status: 'modified' })).toBe('green');
  });

  it('green needs every file green; one yellow file makes the PR yellow', () => {
    expect(tier('public/art/a.webp', 'public/audio/b.mp3', 'src/content/workshop-levels/l3.json')).toBe('green');
    expect(tier('public/art/a.webp', 'src/ui/hud.ts')).toBe('yellow');
  });

  it('green globs are exact: nested level json, other extensions and other roots are yellow', () => {
    expect(tier('src/content/workshop-levels/sub/l1.json')).toBe('yellow');
    expect(tier('src/content/workshop-levels/index.json')).toBe('yellow');
    expect(tier('public/art/a.png')).toBe('yellow');
    expect(tier('public/audio/a.wav')).toBe('yellow');
    expect(tier('public/other/a.webp')).toBe('yellow');
  });

  it('.md files are never green, even under green roots', () => {
    expect(tier('README.md')).toBe('yellow');
    expect(tier('docs/specs/x.md')).toBe('yellow');
    expect(tier('public/audio/NOTES.md')).toBe('yellow');
  });

  it('empty diff is yellow', () => {
    expect(tier()).toBe('yellow');
    expect(classifyTier([], { detail: true })).toEqual({ tier: 'yellow', reasons: ['empty diff'] });
  });

  it('deletions, renames and copies on green paths are yellow', () => {
    expect(tier({ filename: 'public/art/a.webp', status: 'removed' })).toBe('yellow');
    expect(tier({ filename: 'public/art/b.webp', previous_filename: 'public/art/a.webp', status: 'renamed' })).toBe('yellow');
    expect(tier({ filename: 'public/art/b.webp', status: 'copied' })).toBe('yellow');
    expect(tier({ filename: 'public/art/b.webp', status: 'changed' })).toBe('yellow');
    expect(tier({ filename: 'public/art/b.webp', previous_filename: 'public/art/a.webp' })).toBe('yellow');
  });

  it('a rename is judged by both names: red -> green and green -> red are red', () => {
    expect(tier({ filename: 'public/art/a.webp', previous_filename: 'src/core/audio/a.ts', status: 'renamed' })).toBe('red');
    expect(tier({ filename: 'src/core/a.ts', previous_filename: 'public/art/a.webp', status: 'renamed' })).toBe('red');
  });

  it('detail mode lists reasons and keeps the highest tier', () => {
    expect(classifyTier(['src/ui/a.ts', 'src/core/b.ts'], { detail: true })).toEqual({ tier: 'red', reasons: ['red: src/core/b.ts'] });
    expect(classifyTier(['src/ui/a.ts'], { detail: true })).toEqual({ tier: 'yellow', reasons: ['yellow: src/ui/a.ts'] });
    expect(classifyTier(['public/art/a.webp'], { detail: true })).toEqual({ tier: 'green', reasons: [] });
  });

  it('maxTier orders green < yellow < red', () => {
    expect(maxTier('green', 'yellow')).toBe('yellow');
    expect(maxTier('red', 'yellow')).toBe('red');
    expect(maxTier('green', 'green')).toBe('green');
    expect(() => maxTier('green', 'blue' as never)).toThrow();
  });

  it('flattenPages merges slurped pages and passes a flat array through', () => {
    expect(flattenPages([[{ filename: 'a' }], [{ filename: 'b' }, { filename: 'c' }]]).map((f) => f.filename)).toEqual(['a', 'b', 'c']);
    expect(flattenPages([{ filename: 'a' }])).toHaveLength(1);
  });
});

describe('risk-tier.mjs: formatStatusPayload', () => {
  it('formats the tier and strips newlines', () => {
    const p = formatStatusPayload({ tier: 'red', reasons: ['red: src/core/a\nb.ts\r\nx'], targetUrl: 'https://example.test/run/1' });
    expect(p).toMatchObject({ context: 'risk-tier', state: 'success', target_url: 'https://example.test/run/1' });
    expect(p.description).toBe('tier: red (red: src/core/a b.ts x)');
    expect(p.description).not.toMatch(/[\r\n]/);
  });

  it('plain tier without reasons or url', () => {
    expect(formatStatusPayload({ tier: 'green', reasons: [] })).toEqual({ context: 'risk-tier', state: 'success', description: 'tier: green' });
  });

  it('counts further reasons', () => {
    expect(formatStatusPayload({ tier: 'red', reasons: ['a', 'b', 'c'] }).description).toBe('tier: red (a +2 more)');
  });

  it('caps the description at 140 characters and keeps it readable by merge-pr', () => {
    const p = formatStatusPayload({ tier: 'yellow', reasons: ['x'.repeat(500)] });
    expect(p.description.length).toBeLessThanOrEqual(140);
    expect(readTierStatus([{ context: 'risk-tier', state: 'success', description: p.description, creator: { login: 'github-actions[bot]' }, created_at: '2026-01-01T00:00:00Z' }])).toEqual({ ok: true, tier: 'yellow' });
  });

  it('an unknown tier becomes state error with tier: unknown', () => {
    expect(formatStatusPayload({ tier: 'unknown', reasons: ['boom'] })).toEqual({ context: 'risk-tier', state: 'error', description: 'tier: unknown' });
  });
});

describe('risk-tier.mjs: checkHeadAndCount', () => {
  const base = { expectedHeadSha: 'a'.repeat(40), currentHeadSha: 'a'.repeat(40), listedCount: 5, changedFiles: 5 };
  it('ok when head is unchanged and the count matches', () => {
    expect(checkHeadAndCount(base)).toEqual({ action: 'ok' });
  });
  it('skips when the head moved while the run was listing files', () => {
    const r = checkHeadAndCount({ ...base, currentHeadSha: 'b'.repeat(40) });
    expect(r.action).toBe('skip');
    expect(r.reason).toMatch(/head moved/);
  });
  it('forces red on a count mismatch', () => {
    expect(checkHeadAndCount({ ...base, listedCount: 4 }).action).toBe('force-red');
  });
  it('forces red above 3000 files even when the counts agree', () => {
    expect(checkHeadAndCount({ ...base, listedCount: 3000, changedFiles: 3000 }).action).toBe('ok');
    expect(checkHeadAndCount({ ...base, listedCount: 3001, changedFiles: 3001 }).action).toBe('force-red');
  });
  it('a moved head wins over a count mismatch', () => {
    expect(checkHeadAndCount({ ...base, currentHeadSha: 'c'.repeat(40), listedCount: 1 }).action).toBe('skip');
  });
});

describe('merge-pr-lib.mjs', () => {
  const HEAD = 'a1'.repeat(20);
  const OTHER = 'b2'.repeat(20);
  const bot = { login: 'github-actions[bot]' };
  const status = (context: string, state: string, at: string, extra: Record<string, unknown> = {}) => ({
    id: Date.parse(at),
    context,
    state,
    created_at: at,
    updated_at: at,
    description: null,
    creator: bot,
    ...extra,
  });
  const tierStatus = (tier: string, at = '2026-01-01T00:00:00Z') => status('risk-tier', 'success', at, { description: `tier: ${tier}` });
  const qa = (state: string, at: string) => status('qa/approve', state, at, { creator: { login: 'someone' } });
  // Verdict fixtures default to a trusted author (OWNER); trust cases override `author`.
  type Author = { author_association?: string; user?: { login: string } | null };
  const OWNER_AUTHOR: Author = { author_association: 'OWNER', user: { login: 'tzoomy' } };
  const comment = (body: string, created: string, updated?: string, author: Author = OWNER_AUTHOR) => ({
    id: Date.parse(created),
    body,
    created_at: created,
    updated_at: updated ?? created,
    ...author,
  });
  const approve = (at: string, sha = HEAD, updated?: string, author?: Author) => comment(`APPROVE (head ${sha})\nlooks fine`, at, updated, author);
  const blockers = (at: string, sha = HEAD, updated?: string, author?: Author) => comment(`BLOCKERS (head ${sha})\n1. broken`, at, updated, author);
  const outsider = (association?: string): Author => ({ author_association: association, user: { login: 'mallory' } });

  describe('isDocsOnly', () => {
    it('true only for a non-empty diff of .md / docs files', () => {
      expect(isDocsOnly([{ filename: 'README.md' }, { filename: 'docs/a/b.png' }, { filename: 'src/x/NOTES.md' }])).toBe(true);
      expect(isDocsOnly([{ filename: 'docs/a.md' }, { filename: 'src/a.ts' }])).toBe(false);
      expect(isDocsOnly([])).toBe(false);
    });
    it('checks previous_filename too', () => {
      expect(isDocsOnly([{ filename: 'docs/b.md', previous_filename: 'src/a.ts', status: 'renamed' }])).toBe(false);
      expect(isDocsOnly([{ filename: 'src/a.ts', previous_filename: 'docs/a.md', status: 'renamed' }])).toBe(false);
      expect(isDocsOnly([{ filename: 'docs/b.md', previous_filename: 'docs/a.md', status: 'renamed' }])).toBe(true);
    });
    it('does not treat look-alikes as docs', () => {
      expect(isDocsOnly([{ filename: 'src/docs/a.ts' }])).toBe(false);
      expect(isDocsOnly([{ filename: 'a.md.ts' }])).toBe(false);
    });
    it('drift guard: matches the paths-ignore of .github/workflows/ci.yml', () => {
      const ci = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
      const block = /pull_request:[\s\S]*?paths-ignore:\n((?:\s+- .+\n)+)/.exec(ci);
      expect(block, 'ci.yml has no pull_request paths-ignore').not.toBeNull();
      const patterns = [...block![1].matchAll(/-\s+'([^']+)'/g)].map((m) => m[1]);
      expect(patterns).toEqual(CI_PATHS_IGNORE);
    });
  });

  describe('readTierStatus', () => {
    it('reads the posted tier', () => {
      expect(readTierStatus([tierStatus('red')])).toEqual({ ok: true, tier: 'red' });
      expect(readTierStatus([tierStatus('green')])).toEqual({ ok: true, tier: 'green' });
    });
    it('takes the newest bot status', () => {
      expect(readTierStatus([tierStatus('yellow', '2026-01-02T00:00:00Z'), tierStatus('green', '2026-01-01T00:00:00Z')])).toEqual({ ok: true, tier: 'yellow' });
      expect(readTierStatus([tierStatus('green', '2026-01-01T00:00:00Z'), tierStatus('red', '2026-01-03T00:00:00Z')])).toEqual({ ok: true, tier: 'red' });
    });
    it('rejects missing, pending, error, wrong creator and malformed descriptions', () => {
      expect(readTierStatus([]).ok).toBe(false);
      expect(readTierStatus([qa('success', '2026-01-01T00:00:00Z')]).ok).toBe(false);
      expect(readTierStatus([status('risk-tier', 'pending', '2026-01-01T00:00:00Z', { description: 'tier: green' })]).reason).toMatch(/pending/);
      expect(readTierStatus([status('risk-tier', 'error', '2026-01-01T00:00:00Z', { description: 'tier: unknown' })]).ok).toBe(false);
      expect(readTierStatus([status('risk-tier', 'success', '2026-01-01T00:00:00Z', { description: 'tier: green', creator: { login: 'mallory' } })]).reason).toMatch(/github-actions/);
      expect(readTierStatus([status('risk-tier', 'success', '2026-01-01T00:00:00Z', { description: 'green' })]).ok).toBe(false);
      expect(readTierStatus([status('risk-tier', 'success', '2026-01-01T00:00:00Z', { description: 'tier: purple' })]).ok).toBe(false);
      expect(readTierStatus([status('risk-tier', 'success', '2026-01-01T00:00:00Z', { description: 'tier: greenish' })]).ok).toBe(false);
    });
    it('a newer status from another creator cannot override the bot status', () => {
      const forged = status('risk-tier', 'success', '2026-01-09T00:00:00Z', { description: 'tier: green', creator: { login: 'mallory' } });
      expect(readTierStatus([forged, tierStatus('red', '2026-01-01T00:00:00Z')])).toEqual({ ok: true, tier: 'red' });
    });
    it('a newer bot error beats an older success', () => {
      const err = status('risk-tier', 'error', '2026-01-05T00:00:00Z', { description: 'tier: unknown' });
      expect(readTierStatus([tierStatus('green', '2026-01-01T00:00:00Z'), err]).ok).toBe(false);
    });
  });

  describe('parseVerdicts', () => {
    it('parses APPROVE / BLOCKERS on the first non-empty line, any case of "head"', () => {
      const v = parseVerdicts(
        [comment(`\n\nAPPROVE (HEAD ${HEAD})`, '2026-01-01T00:00:00Z'), comment(`blockers (Head ${HEAD}) 2 issues`, '2026-01-02T00:00:00Z')],
        HEAD,
      );
      expect(v.map((x) => x.verdict)).toEqual(['APPROVE', 'BLOCKERS']);
    });
    it('ignores other SHAs, short or long SHAs, and verdicts that are not on the first line', () => {
      expect(parseVerdicts([approve('2026-01-01T00:00:00Z', OTHER)], HEAD)).toEqual([]);
      expect(parseVerdicts([comment(`APPROVE (head ${HEAD.slice(0, 39)})`, '2026-01-01T00:00:00Z')], HEAD)).toEqual([]);
      expect(parseVerdicts([comment(`APPROVE (head ${HEAD}0)`, '2026-01-01T00:00:00Z')], HEAD)).toEqual([]);
      expect(parseVerdicts([comment(`hello\nAPPROVE (head ${HEAD})`, '2026-01-01T00:00:00Z')], HEAD)).toEqual([]);
      expect(parseVerdicts([approve('2026-01-01T00:00:00Z')], 'abc')).toEqual([]);
    });
    it('ignores verdicts from untrusted authors, for APPROVE and BLOCKERS', () => {
      for (const assoc of ['NONE', 'FIRST_TIME_CONTRIBUTOR', 'FIRST_TIMER', 'CONTRIBUTOR', 'MANNEQUIN', '', undefined]) {
        expect(parseVerdicts([approve('2026-01-01T00:00:00Z', HEAD, undefined, outsider(assoc))], HEAD), String(assoc)).toEqual([]);
        expect(parseVerdicts([blockers('2026-01-01T00:00:00Z', HEAD, undefined, outsider(assoc))], HEAD), String(assoc)).toEqual([]);
      }
    });
    it('a missing author is untrusted', () => {
      expect(parseVerdicts([approve('2026-01-01T00:00:00Z', HEAD, undefined, {})], HEAD)).toEqual([]);
      expect(parseVerdicts([approve('2026-01-01T00:00:00Z', HEAD, undefined, { user: null })], HEAD)).toEqual([]);
    });
    it('trusts OWNER, MEMBER and COLLABORATOR (any case) and the repo owner login', () => {
      for (const assoc of ['OWNER', 'MEMBER', 'COLLABORATOR', 'member', 'Collaborator']) {
        expect(parseVerdicts([approve('2026-01-01T00:00:00Z', HEAD, undefined, outsider(assoc))], HEAD), assoc).toHaveLength(1);
      }
      expect(parseVerdicts([approve('2026-01-01T00:00:00Z', HEAD, undefined, { user: { login: 'TZoomy' } })], HEAD)).toHaveLength(1);
      const viaAuthor = { ...approve('2026-01-01T00:00:00Z', HEAD, undefined, {}), author: { login: 'tzoomy' } };
      expect(parseVerdicts([viaAuthor], HEAD)).toHaveLength(1);
    });
    it('the repo owner defaults to tzoomy and can be passed in', () => {
      const other = approve('2026-01-01T00:00:00Z', HEAD, undefined, { user: { login: 'someone-else' } });
      expect(parseVerdicts([other], HEAD)).toEqual([]);
      expect(parseVerdicts([other], HEAD, 'Someone-Else')).toHaveLength(1);
    });
    it('orders by max(created_at, updated_at)', () => {
      // Created first but edited last: it is the newest.
      const edited = blockers('2026-01-01T00:00:00Z', HEAD, '2026-01-05T00:00:00Z');
      const later = approve('2026-01-03T00:00:00Z');
      expect(parseVerdicts([edited, later], HEAD).map((x) => x.verdict)).toEqual(['APPROVE', 'BLOCKERS']);
      expect(parseVerdicts([approve('2026-01-01T00:00:00Z', HEAD, '2026-01-09T00:00:00Z'), blockers('2026-01-05T00:00:00Z')], HEAD).map((x) => x.verdict)).toEqual(['BLOCKERS', 'APPROVE']);
    });
  });

  describe('evaluateApproval (B1)', () => {
    const ev = (tier: string, statuses: unknown[], comments: unknown[], headSha = HEAD) => evaluateApproval({ tier, headSha, statuses: statuses as never, comments: comments as never });

    it('green bypasses Testerit', () => {
      expect(ev('green', [], []).ok).toBe(true);
    });
    it('yellow and red need approval on the exact head', () => {
      expect(ev('yellow', [], []).ok).toBe(false);
      expect(ev('red', [], []).ok).toBe(false);
    });
    it('qa/approve success alone approves', () => {
      expect(ev('yellow', [qa('success', '2026-01-02T00:00:00Z')], []).ok).toBe(true);
      expect(ev('red', [qa('success', '2026-01-02T00:00:00Z')], []).ok).toBe(true);
    });
    it('qa/approve pending does not approve', () => {
      expect(ev('yellow', [qa('pending', '2026-01-02T00:00:00Z')], []).ok).toBe(false);
    });
    it('an APPROVE (head <sha>) comment alone approves', () => {
      expect(ev('yellow', [], [approve('2026-01-02T00:00:00Z')]).ok).toBe(true);
    });
    it('an APPROVE for another SHA does not approve', () => {
      expect(ev('yellow', [], [approve('2026-01-02T00:00:00Z', OTHER)]).ok).toBe(false);
    });
    it('a later BLOCKERS comment overrides an APPROVE comment', () => {
      expect(ev('yellow', [], [approve('2026-01-02T00:00:00Z'), blockers('2026-01-03T00:00:00Z')]).ok).toBe(false);
    });
    it('a later BLOCKERS comment overrides an earlier qa/approve success', () => {
      const r = ev('red', [qa('success', '2026-01-02T00:00:00Z')], [blockers('2026-01-03T00:00:00Z')]);
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/BLOCKERS/);
    });
    it('BLOCKERS and APPROVE comment plus qa success: the later BLOCKERS still refuses', () => {
      expect(ev('yellow', [qa('success', '2026-01-02T00:00:00Z')], [approve('2026-01-01T00:00:00Z'), blockers('2026-01-04T00:00:00Z')]).ok).toBe(false);
    });
    it('an equal-timestamp BLOCKERS refuses', () => {
      expect(ev('yellow', [qa('success', '2026-01-02T00:00:00Z')], [blockers('2026-01-02T00:00:00Z')]).ok).toBe(false);
    });
    it('an outsider APPROVE comment does not approve', () => {
      for (const assoc of ['NONE', 'FIRST_TIME_CONTRIBUTOR', 'CONTRIBUTOR', undefined]) {
        expect(ev('yellow', [], [approve('2026-01-02T00:00:00Z', HEAD, undefined, outsider(assoc))]).ok, String(assoc)).toBe(false);
      }
      expect(ev('red', [], [approve('2026-01-02T00:00:00Z', HEAD, undefined, {})]).ok).toBe(false);
    });
    it('MEMBER, COLLABORATOR and repo-owner APPROVE comments approve', () => {
      expect(ev('yellow', [], [approve('2026-01-02T00:00:00Z', HEAD, undefined, outsider('MEMBER'))]).ok).toBe(true);
      expect(ev('yellow', [], [approve('2026-01-02T00:00:00Z', HEAD, undefined, outsider('COLLABORATOR'))]).ok).toBe(true);
      expect(ev('red', [], [approve('2026-01-02T00:00:00Z', HEAD, undefined, { user: { login: 'tzoomy' } })]).ok).toBe(true);
    });
    it('an outsider BLOCKERS does not override a trusted approval', () => {
      const bad = blockers('2026-01-05T00:00:00Z', HEAD, undefined, outsider('NONE'));
      expect(ev('yellow', [], [approve('2026-01-02T00:00:00Z'), bad]).ok).toBe(true);
      expect(ev('red', [qa('success', '2026-01-02T00:00:00Z')], [bad]).ok).toBe(true);
    });
    it('a later trusted BLOCKERS still overrides, even next to an outsider APPROVE', () => {
      const forged = approve('2026-01-06T00:00:00Z', HEAD, undefined, outsider('NONE'));
      expect(ev('yellow', [qa('success', '2026-01-02T00:00:00Z')], [blockers('2026-01-03T00:00:00Z', HEAD, undefined, outsider('MEMBER')), forged]).ok).toBe(false);
      expect(ev('yellow', [], [approve('2026-01-02T00:00:00Z'), blockers('2026-01-03T00:00:00Z', HEAD, undefined, outsider('COLLABORATOR'))]).ok).toBe(false);
    });
    it('a qa/approve success after the BLOCKERS is a re-approval', () => {
      expect(ev('yellow', [qa('success', '2026-01-05T00:00:00Z')], [blockers('2026-01-03T00:00:00Z')]).ok).toBe(true);
    });
    it('an APPROVE comment after the BLOCKERS is a re-approval', () => {
      expect(ev('yellow', [], [blockers('2026-01-03T00:00:00Z'), approve('2026-01-04T00:00:00Z')]).ok).toBe(true);
    });
    it('a BLOCKERS on another SHA is ignored', () => {
      expect(ev('yellow', [qa('success', '2026-01-02T00:00:00Z')], [blockers('2026-01-03T00:00:00Z', OTHER)]).ok).toBe(true);
    });
    it('orders by max(created_at, updated_at): an edited BLOCKERS counts as newer', () => {
      expect(ev('yellow', [qa('success', '2026-01-04T00:00:00Z')], [blockers('2026-01-01T00:00:00Z', HEAD, '2026-01-06T00:00:00Z')]).ok).toBe(false);
      expect(ev('yellow', [], [blockers('2026-01-02T00:00:00Z'), approve('2026-01-01T00:00:00Z', HEAD, '2026-01-07T00:00:00Z')]).ok).toBe(true);
    });
    it('uses the newest qa/approve status', () => {
      expect(ev('yellow', [qa('success', '2026-01-01T00:00:00Z'), qa('pending', '2026-01-03T00:00:00Z')], []).ok).toBe(false);
      expect(ev('yellow', [qa('failure', '2026-01-01T00:00:00Z'), qa('success', '2026-01-03T00:00:00Z')], []).ok).toBe(true);
    });
    it('a newest qa/approve failure refuses even with an older APPROVE comment', () => {
      expect(ev('yellow', [qa('failure', '2026-01-03T00:00:00Z')], [approve('2026-01-01T00:00:00Z')]).ok).toBe(false);
    });
  });

  describe('evaluateChecks', () => {
    const run = (name: string, conclusion: string | null, status = 'completed') => ({ name, status, conclusion });
    const green = [run('test-and-build', 'success'), run('select', 'success'), run('e2e', 'success')];

    it('passes when every required check succeeded', () => {
      expect(evaluateChecks({ checkRuns: green }).ok).toBe(true);
      expect(evaluateChecks({ checkRuns: { check_runs: green } as never }).ok).toBe(true);
    });
    it('fails when a required check is missing, running or not successful', () => {
      expect(evaluateChecks({ checkRuns: [] }).ok).toBe(false);
      expect(evaluateChecks({ checkRuns: green.slice(0, 2) }).reasons.join()).toMatch(/e2e: missing/);
      expect(evaluateChecks({ checkRuns: [...green.slice(0, 2), run('e2e', null, 'in_progress')] }).ok).toBe(false);
      expect(evaluateChecks({ checkRuns: [...green.slice(0, 2), run('e2e', 'failure')] }).ok).toBe(false);
      expect(evaluateChecks({ checkRuns: [...green.slice(0, 2), run('e2e', 'skipped')] }).ok).toBe(false);
    });
    it('ignores unrelated check runs when not docs-only', () => {
      expect(evaluateChecks({ checkRuns: [...green, run('e2e-fold', 'failure')] }).ok).toBe(true);
    });
    it('docs-only: zero check runs is fine (ci.yml paths-ignore skipped CI)', () => {
      expect(evaluateChecks({ checkRuns: [], docsOnly: true }).ok).toBe(true);
    });
    it('docs-only: any failed, cancelled, timed-out or action-required run refuses', () => {
      for (const conclusion of ['failure', 'cancelled', 'timed_out', 'action_required']) {
        expect(evaluateChecks({ checkRuns: [run('classify', conclusion)], docsOnly: true }).ok, conclusion).toBe(false);
      }
      expect(evaluateChecks({ checkRuns: [run('classify', 'success')], docsOnly: true }).ok).toBe(true);
      expect(evaluateChecks({ checkRuns: [run('classify', null, 'in_progress')], docsOnly: true }).ok).toBe(false);
    });
  });

  describe('decide', () => {
    const pr = { state: 'OPEN', baseRefName: 'main', isDraft: false, mergeable: 'MERGEABLE', headRefOid: HEAD, changedFiles: 1 };
    const files = [{ filename: 'src/ui/hud.ts', status: 'modified' }];
    const run = (name: string) => ({ name, status: 'completed', conclusion: 'success' });
    const checkRuns = [run('test-and-build'), run('select'), run('e2e')];
    const input = (over: Record<string, unknown> = {}) => ({
      pr,
      files,
      statuses: [tierStatus('yellow'), qa('success', '2026-01-02T00:00:00Z')],
      checkRuns,
      comments: [],
      localTier: 'yellow',
      ...over,
    });
    const d = (over: Record<string, unknown> = {}) => decide(input(over) as never);

    it('merges a fully gated yellow PR', () => {
      const r = d();
      expect(r.ok, r.reasons.join('; ')).toBe(true);
      expect(r.effectiveTier).toBe('yellow');
      expect(formatChecklist(r)).toMatch(/All gates passed/);
    });
    it('green PRs need no Testerit approval', () => {
      const r = d({ statuses: [tierStatus('green')], files: [{ filename: 'public/art/a.webp', status: 'added' }], localTier: 'green' });
      expect(r.ok, r.reasons.join('; ')).toBe(true);
      expect(r.effectiveTier).toBe('green');
    });
    it('the effective tier is the highest of posted, local and min-tier', () => {
      expect(d({ statuses: [tierStatus('green'), qa('success', '2026-01-02T00:00:00Z')], localTier: 'red' }).effectiveTier).toBe('red');
      expect(d({ statuses: [tierStatus('red'), qa('success', '2026-01-02T00:00:00Z')], localTier: 'green' }).effectiveTier).toBe('red');
    });
    it('a tier the local classifier raises needs approval even when the posted tier was green', () => {
      const r = d({ statuses: [tierStatus('green')], localTier: 'yellow' });
      expect(r.ok).toBe(false);
      expect(r.reasons.join()).toMatch(/Testerit approval/);
    });
    it('--min-tier is raise-only', () => {
      const green = { statuses: [tierStatus('green')], localTier: 'green' };
      expect(d({ ...green, minTier: 'yellow' }).effectiveTier).toBe('yellow');
      expect(d({ ...green, minTier: 'yellow' }).ok).toBe(false);
      expect(d({ ...green, minTier: 'red' }).effectiveTier).toBe('red');
      expect(d({ minTier: 'yellow', statuses: [tierStatus('red'), qa('success', '2026-01-02T00:00:00Z')], localTier: 'red' }).effectiveTier).toBe('red');
      const lower = d({ ...green, minTier: 'green' });
      expect(lower.ok).toBe(false);
      expect(lower.reasons.join()).toMatch(/--min-tier/);
    });
    it('refuses a missing, pending or errored posted tier unless explicitly allowed', () => {
      expect(d({ statuses: [qa('success', '2026-01-02T00:00:00Z')] }).ok).toBe(false);
      expect(d({ statuses: [status('risk-tier', 'pending', '2026-01-01T00:00:00Z', { description: 'tier: green' }), qa('success', '2026-01-02T00:00:00Z')] }).ok).toBe(false);
      expect(d({ statuses: [status('risk-tier', 'error', '2026-01-01T00:00:00Z', { description: 'tier: unknown' }), qa('success', '2026-01-02T00:00:00Z')] }).ok).toBe(false);
      const allowed = d({ statuses: [qa('success', '2026-01-02T00:00:00Z')], allowMissingTierStatus: true });
      expect(allowed.ok, allowed.reasons.join('; ')).toBe(true);
    });
    it('a missing posted tier can never yield a green effective tier', () => {
      const r = d({ statuses: [], localTier: 'green', allowMissingTierStatus: false });
      expect(r.ok).toBe(false);
      expect(r.effectiveTier).not.toBe('green');
    });
    it.each([
      ['closed', { state: 'CLOSED' }],
      ['merged', { state: 'MERGED' }],
      ['wrong base', { baseRefName: 'develop' }],
      ['draft', { isDraft: true }],
      ['conflicting', { mergeable: 'CONFLICTING' }],
      ['unknown mergeable', { mergeable: 'UNKNOWN' }],
      ['short head', { headRefOid: 'abc123' }],
      ['missing head', { headRefOid: undefined }],
    ])('refuses: %s', (_name, patch) => {
      expect(d({ pr: { ...pr, ...patch } }).ok).toBe(false);
    });
    it('refuses an incomplete file list and treats it as red', () => {
      const r = d({ pr: { ...pr, changedFiles: 2 }, statuses: [tierStatus('yellow')] });
      expect(r.ok).toBe(false);
      expect(r.effectiveTier).toBe('red');
    });
    it('refuses when required checks are not green, but not docs-only PRs without check runs', () => {
      expect(d({ checkRuns: [] }).ok).toBe(false);
      const docs = d({
        files: [{ filename: 'docs/a.md', status: 'modified' }],
        checkRuns: [],
        statuses: [tierStatus('yellow'), qa('success', '2026-01-02T00:00:00Z')],
      });
      expect(docs.ok, docs.reasons.join('; ')).toBe(true);
    });
    it('a BLOCKERS comment on the head refuses despite qa/approve success', () => {
      expect(d({ comments: [blockers('2026-01-03T00:00:00Z')] }).ok).toBe(false);
    });
    it('decide ignores outsider verdicts and honours the repoOwner it is given', () => {
      const noQa = { statuses: [tierStatus('yellow')] };
      expect(d({ ...noQa, comments: [approve('2026-01-03T00:00:00Z', HEAD, undefined, outsider('NONE'))] }).ok).toBe(false);
      expect(d({ ...noQa, comments: [approve('2026-01-03T00:00:00Z', HEAD, undefined, outsider('MEMBER'))] }).ok).toBe(true);
      const byLogin = approve('2026-01-03T00:00:00Z', HEAD, undefined, { user: { login: 'acme' } });
      expect(d({ ...noQa, comments: [byLogin] }).ok).toBe(false);
      expect(d({ ...noQa, comments: [byLogin], repoOwner: 'acme' }).ok).toBe(true);
      expect(d({ comments: [blockers('2026-01-03T00:00:00Z', HEAD, undefined, outsider('NONE'))] }).ok).toBe(true);
    });
    it('an invalid local tier refuses', () => {
      expect(d({ localTier: undefined }).ok).toBe(false);
    });
  });

  describe('parseArgs', () => {
    it('parses flags and defaults', () => {
      expect(parseMergeArgs(['245'])).toEqual({ pr: 245, dryRun: false, minTier: undefined, deployWatch: true, repo: 'tzoomy/kids-app' });
      expect(parseMergeArgs(['245', '--dry-run', '--min-tier', 'red', '--no-deploy-watch', '--repo', 'a/b'])).toEqual({ pr: 245, dryRun: true, minTier: 'red', deployWatch: false, repo: 'a/b' });
    });
    it('rejects bad usage', () => {
      expect(() => parseMergeArgs([])).toThrow(/usage/);
      expect(() => parseMergeArgs(['abc'])).toThrow();
      expect(() => parseMergeArgs(['0'])).toThrow(/usage/);
      expect(() => parseMergeArgs(['1', '--min-tier', 'green'])).toThrow(/yellow or red/);
      expect(() => parseMergeArgs(['1', '--min-tier'])).toThrow();
      expect(() => parseMergeArgs(['1', '--repo', 'bad repo; rm'])).toThrow(/owner\/name/);
      expect(() => parseMergeArgs(['1', '--force'])).toThrow(/unknown/);
    });
  });
});

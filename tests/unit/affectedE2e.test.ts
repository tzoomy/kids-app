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
      'tests/e2e/picnic-train.portrait-phone.spec.ts',
    ];
    expect(selectAffectedE2e(['src/games/picnic/picnicLogic.ts'])).toEqual([GAMES_ROOM_REPLAY_SPEC, ...picnicSpecs].sort());
    expect(selectAffectedE2e(['src/content/games/picnic-train.json'])).toEqual(picnicSpecs);
    expect(selectAffectedE2e(['tests/unit/picnic-train.logic.test.ts'])).toEqual(picnicSpecs);
    const picker = selectAffectedE2e(['src/ui/picker/pickerModel.ts']);
    expect(picker).toContain('tests/e2e/picnic-train.picker.spec.ts');
    expect(picker).toContain('tests/e2e/picnic-train.portrait-phone.spec.ts');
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
      'tests/e2e/leisure-colouring.portrait-phone.spec.ts',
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
      'tests/e2e/sticker-board.portrait-phone.spec.ts',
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
      'tests/e2e/leisure-colouring.portrait-phone.spec.ts',
      'tests/e2e/sticker-board.journey.spec.ts',
      'tests/e2e/sticker-board.landscape-phone.spec.ts',
      'tests/e2e/sticker-board.portrait-phone.spec.ts',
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
    const trail = ['tests/e2e/station-trail.portrait-phone.spec.ts', 'tests/e2e/station-trail.spec.ts'];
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
      'tests/e2e/leisure-colouring.portrait-phone.spec.ts',
    ]);
    expect(selectAffectedE2e(['tests/e2e/helpers/picnic.ts'])).toEqual([
      'tests/e2e/home-game-hints.spec.ts',
      'tests/e2e/picnic-train.journey.spec.ts',
      'tests/e2e/picnic-train.picker.spec.ts',
      'tests/e2e/picnic-train.platform.spec.ts',
      'tests/e2e/picnic-train.portrait-phone.spec.ts',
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

  it('the game top bar spec is selected by hud.ts and shell.css, and by any picker change', () => {
    for (const f of ['src/ui/hud.ts', 'src/styles/shell.css', 'src/ui/picker/pickerModel.ts']) {
      expect(selectAffectedE2e([f]), f).toContain('tests/e2e/portrait-topbar.phone.spec.ts');
    }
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
      'tests/e2e/leisure-colouring.portrait-phone.spec.ts',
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
      'tests/e2e/picnic-train.portrait-phone.spec.ts',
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
      'tests/e2e/picnic-train.portrait-phone.spec.ts',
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

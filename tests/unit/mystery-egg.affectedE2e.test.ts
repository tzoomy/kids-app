import { describe, expect, it } from 'vitest';
import { SMOKE_SPECS, selectAffectedE2e } from '../../scripts/affected-e2e.mjs';

const SPEC = 'tests/e2e/mystery-egg.journey.spec.ts';
const SHELL_SPEC = 'tests/e2e/game-shell.journey.spec.ts';
const NITS_SPEC = 'tests/e2e/game-shell.nits.spec.ts';
const SPEAKER_SPEC = 'tests/e2e/game-shell.speaker.spec.ts';
const REPLAY_SPEC = 'tests/e2e/game-shell.games-room-replay.spec.ts';
const L20_SPEC = 'tests/e2e/workshop-l20.spec.ts';
const ROUTE_SPEC = 'tests/e2e/preview-route.spec.ts';
const FREE_SPEC = 'tests/e2e/workshop-free-placement.spec.ts';
const FEATURES_SPEC = 'tests/e2e/workshop-features.spec.ts';
const PACK_SPEC = 'tests/e2e/workshop-l2-l4.spec.ts';

describe('mystery-egg affected e2e mapping', () => {
  it('[AC-16] the game folder, manifest, media folders and unit tests select the Mystery Egg and game shell journeys, the shell nits spec, the Workshop L20 spec, the free-placement and workshop-features specs and the L2-L4 pack spec (and no other spec)', () => {
    for (const f of [
      'src/games/mysteryEgg/snap.ts',
      'src/content/mysteryEggAssets.json',
      'public/art/mystery-egg/hub-bg.webp',
      'public/audio/mystery-egg/vo-fr-instruction.ogg',
      'tests/unit/mystery-egg.snap.test.ts',
      'tests/unit/mystery-egg.physics.test.ts',
      'tests/unit/game-shell.progress.test.ts',
    ]) {
      expect([...selectAffectedE2e([f])].sort(), f).toEqual([SHELL_SPEC, NITS_SPEC, SPEAKER_SPEC, REPLAY_SPEC, SPEC, L20_SPEC, ROUTE_SPEC, FREE_SPEC, FEATURES_SPEC, PACK_SPEC].sort());
    }
    // The hub is the home screen since PR-H1 (docs/specs/home-workshop.md): it also selects the three H1 specs.
    expect([...selectAffectedE2e(['src/games/mysteryEgg/MysteryEggScene.ts'])].sort()).toEqual(
      [SHELL_SPEC, NITS_SPEC, SPEAKER_SPEC, REPLAY_SPEC, SPEC, L20_SPEC, ROUTE_SPEC, FREE_SPEC, FEATURES_SPEC, PACK_SPEC, 'tests/e2e/home-workshop.journey.spec.ts', 'tests/e2e/home-workshop.parent.spec.ts', 'tests/e2e/home-workshop.progression.spec.ts'].sort(),
    );
  });

  it('[AC-16] the Workshop L20 files (folder, manifest, preview route, unit tests) select the L20 spec, and a changed L20 spec selects itself', () => {
    for (const f of ['src/games/mysteryEgg/workshop/lever.ts', 'src/content/workshopAssets.json', 'src/content/workshopLibraryAssets.json', 'src/content/workshopVoiceAssets.json', 'src/content/workshopFeatureIcons.json', 'src/game/previewRoute.ts', 'tests/unit/workshop-l20.physics.test.ts']) {
      expect(selectAffectedE2e([f]), f).toContain(L20_SPEC);
    }
    expect(selectAffectedE2e([L20_SPEC])).toContain(L20_SPEC);
  });

  it('[AC-16] a changed Mystery Egg or game shell spec selects itself', () => {
    expect(selectAffectedE2e([SPEC])).toContain(SPEC);
    expect(selectAffectedE2e([SHELL_SPEC])).toContain(SHELL_SPEC);
    expect(selectAffectedE2e([NITS_SPEC])).toContain(NITS_SPEC);
  });

  it('[AC-16] the shared map files (MapScene, hud) still select the smoke set, so the existing map keeps being tested', () => {
    for (const f of ['src/worlds/MapScene.ts', 'src/ui/hud.ts']) {
      const picked = selectAffectedE2e([f]);
      for (const s of SMOKE_SPECS) expect(picked, f).toContain(s);
    }
  });

  it('[AC-16] the free-placement files select the free-placement spec: its unit tests, its engine folder, the parent screen and the settings schema; a changed spec selects itself', () => {
    for (const f of [
      'src/games/mysteryEgg/workshop/freePlacement/magnet.ts',
      'tests/unit/workshop-free-placement.engine.test.ts',
      'tests/unit/workshop-free-placement.sim.test.ts',
      'src/ui/parent.ts',
      'src/core/storage/schema.ts',
    ]) {
      expect(selectAffectedE2e([f]), f).toContain(FREE_SPEC);
    }
    expect(selectAffectedE2e([FREE_SPEC])).toContain(FREE_SPEC);
    // The parent screen is shared UI: it keeps selecting the smoke set and the parent profile spec too.
    const picked = selectAffectedE2e(['src/ui/parent.ts']);
    for (const s of SMOKE_SPECS) expect(picked).toContain(s);
    expect(picked).toContain('tests/e2e/parent-profile.spec.ts');
  });
});

// Loader library skip and alias wiring (docs/specs/workshop-engine.md, AC-19). The library JSON is mocked with a fixture
// (one prop with an alias) so the real, empty library file stays untouched. `planAssetLoads` is Phaser-free; the loader
// and `eggArt` are checked by a static source scan (vitest cannot instantiate a Phaser scene).
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/content/workshopLibraryAssets.json', () => ({
  default: {
    'prop-test': { path: 'art/mystery-egg/prop-test.webp', kind: 'webp', w: 100, h: 60, aliases: ['prop-test-alias'] },
    'prop-other': { path: 'art/mystery-egg/prop-other.webp', kind: 'webp', w: 40, h: 40 },
  },
}));

import {
  GAME_SHELL_ASSET_IDS,
  WORKSHOP_ASSET_IDS,
  allAssetsManifest,
  assetUrl,
  planAssetLoads,
  resolveAssetId,
  workshopLibraryManifest,
} from '../../src/games/mysteryEgg/assets';

const defaultSkip = (): Set<string> => new Set<string>([...GAME_SHELL_ASSET_IDS, ...WORKSHOP_ASSET_IDS, ...Object.keys(workshopLibraryManifest())]);

describe('[AC-19] loader library skip and alias wiring', () => {
  it('[AC-19] the fixture library is merged into the manifest (so the mock is live)', () => {
    expect(Object.keys(workshopLibraryManifest()).sort()).toEqual(['prop-other', 'prop-test']);
    expect(allAssetsManifest()['prop-test']).toBeDefined();
  });

  it('[AC-19] the default queue omits every library id and keeps the prototype art', () => {
    const plan = planAssetLoads(allAssetsManifest(), defaultSkip());
    expect(plan).not.toContain('prop-test');
    expect(plan).not.toContain('prop-other');
    expect(plan).toContain('part-ball');
    expect(plan.some((id) => id.startsWith('shell-') || id.startsWith('ws-l20'))).toBe(false);
  });

  it('[AC-19] a library id loads when it is listed in ids', () => {
    expect(planAssetLoads(allAssetsManifest(), defaultSkip(), ['prop-test'])).toEqual(['prop-test']);
  });

  it('[AC-19] an alias in ids queues exactly one load, keyed by the canonical id (also when both are listed)', () => {
    expect(planAssetLoads(allAssetsManifest(), defaultSkip(), ['prop-test-alias'])).toEqual(['prop-test']);
    expect(planAssetLoads(allAssetsManifest(), defaultSkip(), ['prop-test-alias', 'prop-test', 'prop-test-alias'])).toEqual(['prop-test']);
  });

  it('[AC-19] an unknown id or alias in ids throws and names it', () => {
    expect(() => planAssetLoads(allAssetsManifest(), defaultSkip(), ['part-ball', 'prop-nope'])).toThrow(/prop-nope/);
  });

  it('[AC-19] audio ids in ids are not queued as art', () => {
    expect(planAssetLoads(allAssetsManifest(), defaultSkip(), ['sfx-bell', 'part-ball'])).toEqual(['part-ball']);
  });

  it('[AC-19] assetUrl and the texture key of an alias equal the canonical ones', () => {
    expect(resolveAssetId('prop-test-alias')).toBe('prop-test');
    expect(assetUrl('prop-test-alias', '/kids-app/')).toBe(assetUrl('prop-test', '/kids-app/'));
    expect(assetUrl('prop-test-alias', '/kids-app/')).toBe('/kids-app/art/mystery-egg/prop-test.webp');
  });
});

describe('[AC-19] scene wiring (static scan)', () => {
  const read = (p: string): string => readFileSync(p, 'utf8');
  it('[AC-19] loadEggAssets plans through planAssetLoads and skips the library by default', () => {
    const src = read('src/games/mysteryEgg/eggAssetLoader.ts');
    expect(src).toMatch(/planAssetLoads\(/);
    expect(src).toMatch(/workshopLibraryManifest\(\)/);
    expect(src).toMatch(/UI_BUTTON_IDS/);
    expect(src).toMatch(/uiButtonUrl/);
  });

  it('[AC-19] eggArt and the sprite helpers resolve the texture key through resolveAssetId', () => {
    const src = read('src/games/mysteryEgg/art.ts');
    expect(src).toMatch(/export function eggArt[\s\S]*?resolveAssetId\(id\)[\s\S]*?textures\.exists\(key\)[\s\S]*?add\.image\(0, 0, key\)/);
    expect(src).toMatch(/export function ensureSpriteFrames[\s\S]*?resolveAssetId\(aliasOrId\)/);
  });
});

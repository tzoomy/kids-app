// Art registry extensions (design §8): library manifest, anchor/scale/aliases, the bg-* 1x rule. Spec: docs/specs/workshop-engine.md (AC-08).
import { describe, expect, it } from 'vitest';
import {
  ALL_ONE_X_ART_IDS,
  FREE_PLACEMENT_ASSET_IDS,
  HOME_GAMES_ROOM_ASSET_IDS,
  GAME_SHELL_ASSET_IDS,
  MYSTERY_EGG_ASSET_IDS,
  WORKSHOP_ASSET_IDS,
  WORKSHOP_FEATURE_ICON_IDS,
  allAssetsManifest,
  anchorOf,
  assertAliasesUnique,
  assetEntry,
  isOneXArt,
  mergeManifests,
  parseLibraryManifest,
  planAssetLoads,
  resolveAlias,
  resolveAssetId,
  scaleOf,
  workshopLibraryManifest,
  type AssetEntry,
  type AssetManifest,
} from '../../src/games/mysteryEgg/assets';
import rawLibrary from '../../src/content/workshopLibraryAssets.json';

const webp = (id: string, extra: Partial<AssetEntry> = {}): AssetEntry => ({ path: `art/mystery-egg/${id}.webp`, kind: 'webp', w: 100, h: 60, ...extra });
const sfx = (id: string): AssetEntry => ({ path: `audio/mystery-egg/${id}.ogg`, kind: 'sfx' });
const vo = (id: string, lang: 'he' | 'fr' | 'en'): AssetEntry => ({ path: `audio/mystery-egg/${id}.ogg`, kind: 'vo', transcript: 'x', lang });

describe('[AC-08] library manifest vocabulary', () => {
  it('[AC-08] the library manifest ships empty at P1 and is merged into allAssetsManifest', () => {
    expect(rawLibrary).toEqual({});
    expect(workshopLibraryManifest()).toEqual({});
    expect(parseLibraryManifest({})).toEqual({});
  });

  it('[AC-08] bg-moustache-sky passes the vocabulary regex; moustache-bg is rejected', () => {
    expect(Object.keys(parseLibraryManifest({ 'bg-moustache-sky': webp('bg-moustache-sky') }))).toEqual(['bg-moustache-sky']);
    expect(() => parseLibraryManifest({ 'moustache-bg': webp('moustache-bg') })).toThrow(/vocabulary/);
  });

  it('[AC-08] char, prop, sfx-ws and vo ids in the vocabulary pass', () => {
    const lib = parseLibraryManifest({
      'char-moustache-asleep': webp('char-moustache-asleep'),
      'prop-paint-pot': webp('prop-paint-pot'),
      'sfx-ws-nope': sfx('sfx-ws-nope'),
      'vo-en-hint-goal': vo('vo-en-hint-goal', 'en'),
      'bg-bruno-light-dawn': webp('bg-bruno-light-dawn'),
    });
    expect(Object.keys(lib)).toHaveLength(5);
  });

  it('[AC-08] ids outside the vocabulary are rejected (unknown layer, wrong prefix, uppercase, vo lang)', () => {
    for (const bad of ['bg-moustache-roof', 'ws-new-thing', 'char-moustache', 'prop-Paint', 'vo-de-x', 'sfx-nope', 'bg-bruno2-sky']) {
      expect(() => parseLibraryManifest({ [bad]: webp(bad) }), bad).toThrow(/vocabulary/);
    }
  });

  it('[AC-08] a library entry is still validated by assetEntrySchema (missing size)', () => {
    expect(() => parseLibraryManifest({ 'prop-paint-pot': { path: 'art/mystery-egg/prop-paint-pot.webp', kind: 'webp' } })).toThrow();
  });
});

describe('[AC-08] aliases', () => {
  const base = (): AssetManifest => ({ 'ws-a': webp('ws-a', { aliases: ['char-a'] }), 'ws-b': webp('ws-b') });

  it('[AC-08] an alias resolves to its entry and canonical id', () => {
    const m = base();
    expect(resolveAlias(m, 'char-a')).toBe('ws-a');
    expect(resolveAlias(m, 'ws-b')).toBe('ws-b');
    expect(resolveAlias(m, 'nope')).toBeUndefined();
    expect(() => assertAliasesUnique(m)).not.toThrow();
  });

  it('[AC-08] an alias equal to an existing id (capybara) throws at merge', () => {
    const bad: AssetManifest = { 'prop-x': webp('prop-x', { aliases: ['capybara'] }) };
    expect(() => mergeManifests(allAssetsManifest(), bad)).toThrow(/capybara/);
    expect(() => assertAliasesUnique({ ...allAssetsManifest(), ...bad })).toThrow(/capybara/);
  });

  it('[AC-08] an alias equal to an id in another merged file throws, whichever file comes first', () => {
    const a: AssetManifest = { 'ws-a': webp('ws-a', { aliases: ['ws-b'] }) };
    const b: AssetManifest = { 'ws-b': webp('ws-b') };
    expect(() => mergeManifests(a, b)).toThrow(/ws-b/);
    expect(() => mergeManifests(b, a)).toThrow(/ws-b/);
  });

  it('[AC-08] two equal aliases throw (across entries and within one entry)', () => {
    const across: AssetManifest = { 'ws-a': webp('ws-a', { aliases: ['dup'] }), 'ws-b': webp('ws-b', { aliases: ['dup'] }) };
    expect(() => assertAliasesUnique(across)).toThrow(/dup/);
    const within: AssetManifest = { 'ws-a': webp('ws-a', { aliases: ['dup', 'dup'] }) };
    expect(() => assertAliasesUnique(within)).toThrow(/dup/);
  });

  it('[AC-08] the alias pattern is [a-z0-9-]+', () => {
    expect(() => parseLibraryManifest({ 'prop-x': webp('prop-x', { aliases: ['Bad_Alias'] }) })).toThrow();
    expect(() => parseLibraryManifest({ 'prop-x': webp('prop-x', { aliases: ['good-alias'] }) })).not.toThrow();
  });

  it('[AC-08] resolveAssetId and assetEntry accept a real canonical id and reject unknown ids; aliases are not manifest keys', () => {
    expect(resolveAssetId('capybara')).toBe('capybara');
    expect(assetEntry('capybara')).toBe(allAssetsManifest()['capybara']);
    expect(() => assetEntry('char-nobody-asleep')).toThrow(/Unknown/);
    expect(() => resolveAssetId('char-nobody-asleep')).toThrow(/Unknown/);
    for (const e of Object.values(allAssetsManifest())) expect(e.aliases).toBeUndefined();
  });
});

describe('[AC-08] anchor and scale defaults', () => {
  it('[AC-08] anchorOf defaults to the centre of (w,h) and honours an explicit anchor', () => {
    expect(anchorOf(webp('x', { w: 140, h: 80 }))).toEqual([70, 40]);
    expect(anchorOf(webp('x', { w: 140, h: 80, anchor: [70, 10] }))).toEqual([70, 10]);
  });

  it('[AC-08] scaleOf defaults to 1 and honours an explicit scale; scale must be positive', () => {
    expect(scaleOf(webp('x'))).toBe(1);
    expect(scaleOf(webp('x', { scale: 0.5 }))).toBe(0.5);
    expect(() => parseLibraryManifest({ 'prop-x': webp('prop-x', { scale: 0 }) })).toThrow();
  });

  it('[AC-08] anchor must be a pair of numbers', () => {
    expect(() => parseLibraryManifest({ 'prop-x': { ...webp('prop-x'), anchor: [1] } })).toThrow();
  });
});

describe('[AC-08] the pinned manifests keep their exact id sets', () => {
  it('[AC-08] counts and the merged key set are exactly the six agreed lists, with no alias keys', () => {
    expect(WORKSHOP_ASSET_IDS).toHaveLength(50);
    expect([...FREE_PLACEMENT_ASSET_IDS]).toEqual(['shadow-ramp-float', 'fx-reject-halo', 'fx-reject-puff', 'sfx-ws-nope']);
    expect([...WORKSHOP_FEATURE_ICON_IDS]).toEqual(['ui-rotate-handle', 'ui-flip-handle']);
    const want = [...MYSTERY_EGG_ASSET_IDS, ...WORKSHOP_ASSET_IDS, ...FREE_PLACEMENT_ASSET_IDS, ...WORKSHOP_FEATURE_ICON_IDS, ...HOME_GAMES_ROOM_ASSET_IDS].sort();
    expect(Object.keys(allAssetsManifest()).sort()).toEqual(want);
  });
});

describe('[AC-08] every bg-* id is 1x', () => {
  it('[AC-08] isOneXArt: bg-* and the existing 1x ids are true, a normal 2x id is false', () => {
    expect(isOneXArt('bg-bruno-back')).toBe(true);
    expect(isOneXArt('ws-l20-bg-dawn')).toBe(true);
    expect(isOneXArt('capybara')).toBe(false);
    expect(isOneXArt('ws-l20-fixtures')).toBe(false);
    expect(isOneXArt('char-moustache-asleep')).toBe(false);
  });

  it('[AC-08] isOneXArt agrees with ALL_ONE_X_ART_IDS for every current manifest id (behaviour unchanged)', () => {
    for (const id of Object.keys(allAssetsManifest())) expect(isOneXArt(id), id).toBe(ALL_ONE_X_ART_IDS.includes(id));
  });
});

describe('[AC-19] the real (empty) library changes no queue', () => {
  // The pre-change logic of loadEggAssets, kept here as the reference: default = not shell and not Workshop; ids = exact.
  const SHELL = new Set<string>(GAME_SHELL_ASSET_IDS);
  const WORKSHOP = new Set<string>(WORKSHOP_ASSET_IDS);
  const before = (ids?: readonly string[]): string[] =>
    Object.entries(allAssetsManifest())
      .filter(([id, e]) => e.kind !== 'vo' && e.kind !== 'sfx' && (ids ? ids.includes(id) : !SHELL.has(id) && !WORKSHOP.has(id)))
      .map(([id]) => id);
  const skip = new Set<string>([...GAME_SHELL_ASSET_IDS, ...WORKSHOP_ASSET_IDS, ...Object.keys(workshopLibraryManifest())]);

  it('[AC-19] the default queue is identical before and after', () => {
    expect(planAssetLoads(allAssetsManifest(), skip)).toEqual(before());
  });

  it('[AC-19] an ids queue (the L20 scene list shape) is identical before and after', () => {
    const ids = [...Object.keys(allAssetsManifest()).filter((id) => id.startsWith('ws-') || id.startsWith('egg-nest-')), 'part-ramp', 'robot-blink', ...WORKSHOP_FEATURE_ICON_IDS];
    expect(planAssetLoads(allAssetsManifest(), skip, ids)).toEqual(before(ids));
  });
});

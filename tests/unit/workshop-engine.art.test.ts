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
import { existsSync, readFileSync } from 'node:fs';
import rawLibrary from '../../src/content/workshopLibraryAssets.json';
import rawVoice from '../../src/content/workshopVoiceAssets.json';
import { WORKSHOP_LIBRARY_IDS, WORKSHOP_VOICE_IDS } from './fixtures/workshopMedia';

const webp = (id: string, extra: Partial<AssetEntry> = {}): AssetEntry => ({ path: `art/mystery-egg/${id}.webp`, kind: 'webp', w: 100, h: 60, ...extra });
const sfx = (id: string): AssetEntry => ({ path: `audio/mystery-egg/${id}.ogg`, kind: 'sfx' });
const vo = (id: string, lang: 'he' | 'fr' | 'en'): AssetEntry => ({ path: `audio/mystery-egg/${id}.ogg`, kind: 'vo', transcript: 'x', lang });

describe('[AC-08] library manifest vocabulary', () => {
  it('[AC-08] the shipped library is exactly the pinned 80 art ids, every one in the vocabulary, webp, with its file; all merged into allAssetsManifest', () => {
    expect(Object.keys(rawLibrary).sort()).toEqual([...WORKSHOP_LIBRARY_IDS]);
    const lib = workshopLibraryManifest();
    expect(Object.keys(lib).sort()).toEqual([...WORKSHOP_LIBRARY_IDS]);
    const prefixes = { bg: 0, char: 0, prop: 0 } as Record<string, number>;
    for (const [id, entry] of Object.entries(lib)) {
      expect(entry.kind, id).toBe('webp');
      expect(existsSync(`public/${entry.path}`), `${id} -> public/${entry.path}`).toBe(true);
      prefixes[id.split('-')[0]] = (prefixes[id.split('-')[0]] ?? 0) + 1;
    }
    expect(prefixes).toEqual({ bg: 31, char: 21, prop: 28 });
    const merged = allAssetsManifest();
    for (const id of WORKSHOP_LIBRARY_IDS) expect(merged[id], id).toEqual(lib[id]);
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
    expect(WORKSHOP_ASSET_IDS).toHaveLength(58);
    expect([...FREE_PLACEMENT_ASSET_IDS]).toEqual(['shadow-ramp-float', 'fx-reject-halo', 'fx-reject-puff', 'sfx-ws-nope']);
    expect([...WORKSHOP_FEATURE_ICON_IDS]).toEqual(['ui-rotate-handle', 'ui-flip-handle']);
    // The six agreed lists plus the merged library art and voice files (pinned key by key in fixtures/workshopMedia.ts).
    expect(WORKSHOP_LIBRARY_IDS).toHaveLength(80);
    expect(WORKSHOP_VOICE_IDS).toHaveLength(166);
    expect(Object.keys(rawVoice).sort()).toEqual([...WORKSHOP_VOICE_IDS]);
    const want = [...MYSTERY_EGG_ASSET_IDS, ...WORKSHOP_ASSET_IDS, ...FREE_PLACEMENT_ASSET_IDS, ...WORKSHOP_FEATURE_ICON_IDS, ...HOME_GAMES_ROOM_ASSET_IDS, ...WORKSHOP_LIBRARY_IDS, ...WORKSHOP_VOICE_IDS].sort();
    const merged = Object.keys(allAssetsManifest()).sort();
    expect(merged).toEqual(want);
    // No id is shipped twice (the merge would throw; the sorted list would repeat it).
    expect(new Set(merged).size).toBe(merged.length);
  });

  it('[AC-30] the generic part view finds art for every registered part kind that has a body: `ws-<kind>` keys, lowercase files, display sizes pinned (the file is 2x)', () => {
    const all = allAssetsManifest();
    const want: Record<string, [string, number, number]> = {
      'ws-seesaw': ['ws-seesaw', 336, 30],
      'ws-lever': ['ws-lever', 200, 32],
      'ws-dominoRow': ['ws-dominorow', 28, 114],
      'ws-heavyBall': ['ws-heavyball', 80, 80],
      'ws-book': ['ws-book', 56, 76],
      'ws-catapult': ['ws-catapult', 368, 83],
      'ws-tippingTray': ['ws-tippingtray', 84, 16],
      'ws-peg': ['ws-peg', 16, 16],
      'ws-balloon': ['ws-balloon', 72, 72],
      'ws-plankHinge': ['ws-plankhinge', 180, 20],
    };
    // The art's point that sits on the body's centre of mass (display px; the default is the image centre). Measured on the files:
    // lever = pin (106.4, 16.2) + the body's pin->COM (33, 0); catapult = a fit of both arm ends and the cup to the body (the drawn ring is
    // ~60px off the real pivot); seesaw = recropped so the knob / plank axis is the image centre, so no anchor (its COM is the pivot only
    // while armLeft === armRight).
    expect(Object.fromEntries(Object.keys(want).filter((k) => all[k].anchor).map((k) => [k, all[k].anchor]))).toEqual({
      'ws-lever': [139.4, 16.2],
      'ws-catapult': [194, 42],
    });
    for (const [key, [file, w, h]] of Object.entries(want)) {
      expect(all[key], key).toMatchObject({ path: `art/mystery-egg/${file}.webp`, kind: 'webp', w, h });
      expect(isOneXArt(key), key).toBe(false);
      expect(existsSync(`public/art/mystery-egg/${file}.webp`), key).toBe(true);
    }
  });

  it('[AC-30] the ws-seesaw knob sits on the image centre (pivot recrop)', () => {
    const entry = allAssetsManifest()['ws-seesaw'];
    // Display px. Knob centre = plank axis at the knob, measured on the file.
    const knob: [number, number] = [168.15, 14.85];
    const [fw, fh] = webpSize('public/art/mystery-egg/ws-seesaw.webp');
    expect([fw / 2, fh / 2], 'manifest display size is half the 2x file').toEqual([entry.w, entry.h]);
    const centre: [number, number] = [entry.w! / 2, entry.h! / 2];
    expect(Math.hypot(knob[0] - centre[0], knob[1] - centre[1]), 'knob vs image centre').toBeLessThanOrEqual(0.5);
    // On screen the anchor (default: the image centre) lands on the COM, which is the pivot while armLeft === armRight (L17/L20/L28/L30).
    const [ax, ay] = anchorOf(entry);
    expect(Math.hypot(knob[0] - ax, knob[1] - ay), 'knob vs physics pivot on screen').toBeLessThanOrEqual(0.5);
  });
});

/** Canvas size from a WebP header (VP8X, VP8L or VP8 lossy), no image library needed. */
function webpSize(path: string): [number, number] {
  const b = readFileSync(path);
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (chunk === 'VP8L') {
    const bits = b.readUIntLE(21, 4);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe('[AC-08] every bg-* id is 1x', () => {
  it('[AC-08] isOneXArt: bg-* and the existing 1x ids are true, a normal 2x id is false', () => {
    expect(isOneXArt('bg-bruno-back')).toBe(true);
    expect(isOneXArt('ws-l20-bg-dawn')).toBe(true);
    expect(isOneXArt('capybara')).toBe(false);
    expect(isOneXArt('ws-l20-fixtures')).toBe(false);
    expect(isOneXArt('char-moustache-asleep')).toBe(false);
  });

  it('[AC-08] isOneXArt agrees with ALL_ONE_X_ART_IDS plus the bg-* rule for every current manifest id (the library backgrounds are 1x, its chars and props 2x)', () => {
    for (const id of Object.keys(allAssetsManifest())) expect(isOneXArt(id), id).toBe(ALL_ONE_X_ART_IDS.includes(id) || id.startsWith('bg-'));
    const libBg = WORKSHOP_LIBRARY_IDS.filter((id) => id.startsWith('bg-'));
    expect(libBg).toHaveLength(31);
    for (const id of libBg) expect(isOneXArt(id), id).toBe(true);
    for (const id of WORKSHOP_LIBRARY_IDS.filter((x) => !x.startsWith('bg-'))) expect(isOneXArt(id), id).toBe(false);
  });
});

describe('[AC-19] the real library changes no default queue', () => {
  // The pre-change logic of loadEggAssets, kept here as the reference: default = not shell, not Workshop and not the library (library art
  // loads only when a scene lists its ids: the L2-L4 pack); ids = exact.
  const SHELL = new Set<string>(GAME_SHELL_ASSET_IDS);
  const WORKSHOP = new Set<string>(WORKSHOP_ASSET_IDS);
  const LIBRARY = new Set<string>(WORKSHOP_LIBRARY_IDS);
  const before = (ids?: readonly string[]): string[] =>
    Object.entries(allAssetsManifest())
      .filter(([id, e]) => e.kind !== 'vo' && e.kind !== 'sfx' && (ids ? ids.includes(id) : !SHELL.has(id) && !WORKSHOP.has(id) && !LIBRARY.has(id)))
      .map(([id]) => id);
  const skip = new Set<string>([...GAME_SHELL_ASSET_IDS, ...WORKSHOP_ASSET_IDS, ...Object.keys(workshopLibraryManifest())]);

  it('[AC-19] the default queue is identical before and after, and holds no library id', () => {
    const queue = planAssetLoads(allAssetsManifest(), skip);
    expect(queue).toEqual(before());
    expect(queue.filter((id) => WORKSHOP_LIBRARY_IDS.includes(id))).toEqual([]);
  });

  it('[AC-19] an ids queue (the L20 scene list shape) is identical before and after', () => {
    const ids = [...Object.keys(allAssetsManifest()).filter((id) => id.startsWith('ws-') || id.startsWith('egg-nest-')), 'part-ramp', 'robot-blink', ...WORKSHOP_FEATURE_ICON_IDS];
    expect(planAssetLoads(allAssetsManifest(), skip, ids)).toEqual(before(ids));
  });
});

describe('service worker precache of the Workshop art', () => {
  it('the Workshop art (ws-*, prop-*, and the rest of art/mystery-egg) is in the precache globs, so the first level runs offline', () => {
    const config = readFileSync('vite.config.ts', 'utf8');
    const globs = [...config.slice(config.indexOf('globPatterns: ['), config.indexOf('runtimeCaching')).matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(globs).toContain('art/mystery-egg/*.webp');
    // The glob is flat, so every webp the Workshop and the hub load must sit directly in art/mystery-egg/.
    const webps = Object.entries(allAssetsManifest()).filter(([, e]) => e.path.startsWith('art/mystery-egg/') && e.kind !== 'vo' && e.kind !== 'sfx');
    expect(webps.filter(([id]) => id.startsWith('ws-')).length).toBeGreaterThan(30);
    expect(webps.filter(([id]) => id.startsWith('prop-')).length).toBeGreaterThan(20);
    for (const [id, e] of webps) expect(e.path, id).toMatch(/^art\/mystery-egg\/[^/]+\.webp$/);
  });
});

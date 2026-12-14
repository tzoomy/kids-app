// VO manifest wiring: `src/content/workshopVoiceAssets.json` is merged into the manifest after the library. Spec: docs/specs/workshop-engine.md (AC-21).
import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  allAssetsManifest,
  allVoiceIds,
  parseWorkshopVoiceManifest,
  workshopVoiceManifest,
  type AssetEntry,
} from '../../src/games/mysteryEgg/assets';
import rawVoice from '../../src/content/workshopVoiceAssets.json';
import { WORKSHOP_VOICE_IDS } from './fixtures/workshopMedia';

const vo = (id: string, lang: 'he' | 'fr' | 'en' = 'he', extra: Partial<AssetEntry> = {}): AssetEntry => ({
  path: `audio/mystery-egg/${id}.ogg`,
  kind: 'vo',
  transcript: 'x',
  lang,
  ...extra,
});

describe('[AC-21] parseWorkshopVoiceManifest', () => {
  it('[AC-21] an empty object is valid and a vo entry with the id vocabulary parses (temp stays optional)', () => {
    expect(parseWorkshopVoiceManifest({})).toEqual({});
    const parsed = parseWorkshopVoiceManifest({ 'vo-he-ws-test': vo('vo-he-ws-test'), 'vo-fr-ws-test': vo('vo-fr-ws-test', 'fr', { temp: true }), 'vo-en-ws-test': vo('vo-en-ws-test', 'en') });
    expect(Object.keys(parsed).sort()).toEqual(['vo-en-ws-test', 'vo-fr-ws-test', 'vo-he-ws-test']);
  });

  it('[AC-21] an id outside the vo vocabulary, a non-vo kind or an entry failing assetEntrySchema throws', () => {
    expect(() => parseWorkshopVoiceManifest({ 'ws-test': vo('ws-test') })).toThrow(/vocabulary/);
    expect(() => parseWorkshopVoiceManifest({ 'vo-de-ws-test': vo('vo-de-ws-test') })).toThrow(/vocabulary/);
    expect(() => parseWorkshopVoiceManifest({ 'vo-he-Bad': vo('vo-he-Bad') })).toThrow(/vocabulary/);
    expect(() => parseWorkshopVoiceManifest({ 'sfx-ws-test': vo('sfx-ws-test') })).toThrow(/vocabulary/);
    expect(() => parseWorkshopVoiceManifest({ 'vo-he-ws-test': { path: 'audio/mystery-egg/vo-he-ws-test.ogg', kind: 'sfx' } })).toThrow(/kind/);
    expect(() => parseWorkshopVoiceManifest({ 'vo-he-ws-test': { path: 'audio/mystery-egg/vo-he-ws-test.ogg', kind: 'vo' } })).toThrow();
  });
});

describe('[AC-21] the real voice file', () => {
  it('[AC-21] ships exactly the pinned 219 vo ids (he 60, fr 98, en 61), each kind vo with its lang matching the id and its file; all merged, none twice', () => {
    expect(Object.keys(rawVoice).sort()).toEqual([...WORKSHOP_VOICE_IDS].sort());
    const voice = workshopVoiceManifest();
    expect(Object.keys(voice).sort()).toEqual([...WORKSHOP_VOICE_IDS].sort());
    const langs: Record<string, number> = {};
    for (const [id, entry] of Object.entries(voice)) {
      expect(entry.kind, id).toBe('vo');
      expect(id.startsWith(`vo-${String(entry.lang)}-`), `${id} is lang ${String(entry.lang)}`).toBe(true);
      expect(existsSync(`public/${entry.path}`), `${id} -> public/${entry.path}`).toBe(true);
      langs[String(entry.lang)] = (langs[String(entry.lang)] ?? 0) + 1;
    }
    expect(langs).toEqual({ he: 60, fr: 98, en: 61 });
    const merged = allAssetsManifest();
    for (const id of WORKSHOP_VOICE_IDS) expect(merged[id], id).toEqual(voice[id]);
    const keys = Object.keys(merged);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.some((id) => id === 'vo-he-ws-test')).toBe(false);
    // The pack's lines are among them (docs/specs/workshop-l2-l4.md).
    for (const id of ['vo-he-ws-l02-hint', 'vo-he-ws-l03-hint', 'vo-he-ws-l04-hint', 'vo-fr-ws-l02-farine', 'vo-fr-ws-l03-debout', 'vo-fr-ws-l04-colis', 'vo-he-hint-look', 'vo-he-win-bravo', 'vo-fr-win-bravo', 'vo-fr-robot-help-slot', 'vo-fr-robot-help-goal', 'vo-fr-ws-l02-hint', 'vo-fr-ws-l03-hint', 'vo-fr-ws-l03-hint2', 'vo-fr-ws-l04-hint', 'vo-fr-ws-l04-hint2']) expect(WORKSHOP_VOICE_IDS, id).toContain(id);
  });
});

describe('[AC-21] a voice file merged into the manifest', () => {
  afterEach(() => {
    vi.doUnmock('../../src/content/workshopVoiceAssets.json');
    vi.resetModules();
  });

  async function loadWith(fixture: unknown): Promise<typeof import('../../src/games/mysteryEgg/assets')> {
    vi.resetModules();
    vi.doMock('../../src/content/workshopVoiceAssets.json', () => ({ default: fixture }));
    return import('../../src/games/mysteryEgg/assets');
  }

  it('[AC-21] a vo-he-ws-test entry appears in allAssetsManifest() and allVoiceIds()', async () => {
    const a = await loadWith({ 'vo-he-ws-test': vo('vo-he-ws-test') });
    expect(a.allAssetsManifest()['vo-he-ws-test']?.kind).toBe('vo');
    expect(a.allVoiceIds()).toContain('vo-he-ws-test');
    expect(a.workshopVoiceManifest()).toEqual({ 'vo-he-ws-test': vo('vo-he-ws-test') });
  });

  it('[AC-21] a duplicate of an existing manifest id throws at the merge', async () => {
    const a = await loadWith({ 'vo-he-robot-help-1': vo('vo-he-robot-help-1') });
    expect(() => a.allAssetsManifest()).toThrow(/Duplicate asset id/);
  });

  it('[AC-21] an id outside the vocabulary throws when the manifest is read', async () => {
    const a = await loadWith({ 'ws-test': vo('ws-test') });
    expect(() => a.workshopVoiceManifest()).toThrow(/vocabulary/);
    expect(() => a.allVoiceIds()).toThrow();
  });
});

describe('[AC-21] allVoiceIds with the real file', () => {
  it('[AC-21] lists exactly the vo entries of the merged manifest', () => {
    const expected = Object.entries(allAssetsManifest()).filter(([, e]) => e.kind === 'vo').map(([id]) => id);
    expect(allVoiceIds()).toEqual(expected);
  });
});

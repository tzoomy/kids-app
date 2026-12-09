// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/pwa', () => ({ applyPwaUpdate: vi.fn(), pwaNeedsRefresh: () => false }));

import fs from 'node:fs';
import path from 'node:path';
import worlds from '../../src/content/worlds.json';
import he from '../../src/content/i18n/he.json';
import { ART_MANIFEST } from '../../src/assets/art/manifest';
import { buildingArtKey, registerArtManifest, resetArtRegistry } from '../../src/anim/artRegistry';
import { PICKER_EMPTY_TEST_ID, WORLD_GAMES } from '../../src/ui/picker/pickerModel';
import { buildTrail, collectTrailGames, stationGamesForWorld, worldEntry } from '../../src/ui/picker/trailModel';
import { resolvePickerAsset } from '../../src/ui/picker/pickerAssets';
import { loadPotionLab, loadSinkOrFloat, loadMagicMagnet } from '../../src/content/loadContent';
import { renderGamePicker } from '../../src/ui/picker/gamePicker';
import { AppShell } from '../../src/ui/shell';
import { selectAffectedE2e } from '../../scripts/affected-e2e.mjs';

type World = { id: string; nameHe: string; status: string; earnsLeisure?: boolean; entryGameId?: string };
const list = (worlds as { worlds: World[] }).worlds;

function webpSize(buf: Buffer): { width: number; height: number } | undefined {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return undefined;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  if (chunk === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
  }
  return undefined;
}

describe('Science World map area (separate area: pending Maor decision)', () => {
  beforeAll(() => registerArtManifest(ART_MANIFEST));
  afterAll(() => resetArtRegistry());

  it('is registered in worlds.json as an open, leisure-earning world before Art Studio', () => {
    const ids = list.map((w) => w.id);
    const sw = list.find((w) => w.id === 'science-world');
    expect(sw).toBeDefined();
    expect(sw!.nameHe).toBe('עולם המדע');
    expect(sw!.status).toBe('open');
    expect(sw!.earnsLeisure).toBe(true);
    // No `entryGameId` hint needed: the registry (WORLD_GAMES + content) decides what the building does.
    expect(sw!.entryGameId).toBeUndefined();
    expect(ids.indexOf('science-world')).toBe(ids.indexOf('art-studio') - 1);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has Hebrew map label, picker title and empty-state text', () => {
    expect(he.worldMap.scienceWorld).toBe('עולם המדע');
    expect(he.gamePicker.scienceWorldTitle).toBe('עולם המדע');
    expect(he.gamePicker.scienceWorldEmpty.length).toBeGreaterThan(0);
  });

  it('registers its building art once (300x300 WebP, ground line y=262), and the file exists on disk', () => {
    const key = buildingArtKey('science-world');
    expect(key).toBe('building-science-world');
    const entries = ART_MANIFEST.filter((e) => e.key === key);
    expect(entries).toEqual([{ key, url: 'art/buildings/science-world.webp', width: 300, height: 300 }]);
    expect(fs.existsSync(path.join('public', entries[0].url))).toBe(true);
  });

  it('every world has its building art registered, with the file on disk', () => {
    for (const id of ['language-house', 'number-garden', 'nature-lab', 'science-world', 'art-studio', 'memory-world', 'leisure-corner']) {
      expect(buildingArtKey(id), id).toBe(`building-${id}`);
      const entry = ART_MANIFEST.find((e) => e.key === `building-${id}`)!;
      expect(fs.existsSync(path.join('public', entry.url)), id).toBe(true);
    }
  });

  it('the 7 building files are the 600x600 @2x masters (ground line y=524/600 = 262/300), manifest width/height stay 300 logical', () => {
    for (const id of ['language-house', 'number-garden', 'nature-lab', 'science-world', 'art-studio', 'memory-world', 'leisure-corner']) {
      const entry = ART_MANIFEST.find((e) => e.key === `building-${id}`)!;
      expect([entry.width, entry.height], id).toEqual([300, 300]);
      expect(webpSize(fs.readFileSync(path.join('public', entry.url))), id).toEqual({ width: 600, height: 600 });
    }
  });

  it('every picker card key resolves to its style A card art from the manifest (640x800), colouring via picker-card-colouring', () => {
    const cards: Array<[string, string]> = [
      ['picker-card-sorting-beds', 'card-sorting-beds'],
      ['picker-card-balloon-pop', 'card-balloon-pop'],
      ['picker-card-picnic-train', 'card-picnic-train'],
      ['picker-card-number-bridge', 'card-number-bridge'],
      ['picker-card-who-is-hiding', 'card-who-is-hiding'],
      ['picker-card-seed-to-flower', 'card-seed-to-flower'],
      ['picker-card-who-lives-here', 'card-who-lives-here'],
      ['picker-card-shadow-match', 'card-shadow-match'],
      ['picker-card-potion-lab', 'card-potion-lab'],
      ['picker-card-sink-or-float', 'card-sink-or-float'],
      ['picker-card-magic-magnet', 'card-magic-magnet'],
      ['picker-card-bubbles', 'card-bubbles'],
      ['picker-card-colouring', 'card-leisure-colouring'],
    ];
    for (const [key, file] of cards) {
      const asset = resolvePickerAsset(key);
      expect(asset, key).toEqual({ key, kind: 'manifest', url: `art/ui/picker/${file}.webp` });
      const entry = ART_MANIFEST.find((e) => e.key === key)!;
      expect([entry.width, entry.height], key).toEqual([640, 800]);
      expect(webpSize(fs.readFileSync(path.join('public', entry.url))), key).toEqual({ width: 640, height: 800 });
    }
  });

  it('registers the locked-building padlock overlay (72x96 RGBA file, drawn at 36x48)', () => {
    const rows = ART_MANIFEST.filter((e) => e.key === 'lock-overlay');
    expect(rows).toEqual([{ key: 'lock-overlay', url: 'art/scenes/games-room/lock-overlay.webp', width: 72, height: 96 }]);
    expect(webpSize(fs.readFileSync(path.join('public', rows[0].url)))).toEqual({ width: 72, height: 96 });
  });

  it('every world has its own padlock offset (mid-facade on the door), and the source falls back to (0, +14)', () => {
    const source = fs.readFileSync('src/assets/vectorArt.ts', 'utf8');
    const block = source.slice(source.indexOf('export const LOCK_OVERLAY_OFFSETS'));
    const table = block.slice(0, block.indexOf('};'));
    const offsets = new Map(
      [...table.matchAll(/'([a-z-]+)': \{ x: (-?\d+), y: (-?\d+) \}/g)].map((m) => [m[1], { x: Number(m[2]), y: Number(m[3]) }]),
    );
    for (const w of list) expect(offsets.has(w.id), w.id).toBe(true);
    expect(offsets.size).toBe(list.length);
    // Every lock sits lower than the old (0, +14), on the door rather than up by the eaves.
    for (const [id, o] of offsets) expect(o.y, id).toBeGreaterThan(14);
    expect(source).toContain('const LOCK_OVERLAY_FALLBACK = { x: 0, y: 14 };');
  });

  it('the world has potion-lab, then sink-or-float, then magic-magnet stations (registry + content world), with Hebrew labels and resolvable assets', () => {
    expect(loadPotionLab().world).toBe('science-world');
    expect(loadSinkOrFloat().world).toBe('science-world');
    expect(loadMagicMagnet().world).toBe('science-world');
    const stations = stationGamesForWorld(
      'science-world',
      WORLD_GAMES,
      collectTrailGames({ potion: loadPotionLab(), sink: loadSinkOrFloat(), magnet: loadMagicMagnet() }),
    );
    expect(stations.map((g) => [g.gameId, g.testId, g.sceneKey, g.assetKey, g.labelKey])).toEqual([
      ['potion-lab', 'game-picker-potion-lab', 'PotionScene', 'picker-card-potion-lab', 'potionLab'],
      ['sink-or-float', 'game-picker-sink-or-float', 'SinkFloatScene', 'picker-card-sink-or-float', 'sinkOrFloat'],
      ['magic-magnet', 'game-picker-magic-magnet', 'MagnetScene', 'picker-card-magic-magnet', 'magicMagnet'],
    ]);
    const labels = he.gamePicker as Record<string, string>;
    for (const entry of stations) {
      expect(() => resolvePickerAsset(entry.assetKey)).not.toThrow();
      expect(labels[entry.labelKey]).toBeTruthy();
    }
    expect(labels[stations[0].labelKey]).toBe('מעבדת השיקויים');
    expect(labels[stations[1].labelKey]).toBe('צף או שוקע?');
    expect(labels[stations[2].labelKey]).toBe('המגנט הקסום');
  });

  it('three Science World games open the trail picker; a world given only Potion Lab still enters it directly (AC-10)', () => {
    const all = collectTrailGames({ potion: loadPotionLab(), sink: loadSinkOrFloat(), magnet: loadMagicMagnet() });
    const allEntry = worldEntry(buildTrail({ worldId: 'science-world', registry: WORLD_GAMES, games: all, skills: {}, track: 'age2' }));
    expect(allEntry.kind).toBe('picker');
    expect(allEntry.kind === 'picker' && allEntry.stations.map((s) => s.game.gameId)).toEqual([
      'potion-lab',
      'sink-or-float',
      'magic-magnet',
    ]);

    // Synthetic one-game bundle: the entry rule itself is unchanged (pending Maor decision).
    const one = collectTrailGames({ potion: loadPotionLab() });
    const oneEntry = worldEntry(buildTrail({ worldId: 'science-world', registry: WORLD_GAMES, games: one, skills: {}, track: 'age2' }));
    expect(oneEntry.kind).toBe('direct');
    expect(oneEntry.kind === 'direct' && oneEntry.game.gameId).toBe('potion-lab');
    expect(worldEntry(buildTrail({ worldId: 'science-world', registry: WORLD_GAMES, games: [], skills: {}, track: 'age2' }))).toEqual({
      kind: 'none',
    });
  });
});

describe('game picker empty state', () => {
  it('renders the coming-soon card and no game cards when the list is empty', () => {
    const root = renderGamePicker({
      games: [],
      title: he.gamePicker.scienceWorldTitle,
      emptyText: he.gamePicker.scienceWorldEmpty,
      onPick: () => {},
      onClose: () => {},
    });
    const empty = root.querySelector(`[data-testid="${PICKER_EMPTY_TEST_ID}"]`);
    expect(empty?.textContent).toBe(he.gamePicker.scienceWorldEmpty);
    expect(root.querySelectorAll('.picker-card')).toHaveLength(0);
  });

  it('keeps presses on the picker, mounted by the shell, from reaching window listeners (the Phaser map underneath)', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    new AppShell(root).showGamePicker({ games: [], emptyText: 'x', onPick: () => {}, onClose: () => {} });
    const seen: string[] = [];
    const spy = (e: Event) => seen.push(e.type);
    // The events Phaser listens for on window (src/ui/pressGuard.ts).
    const types = ['mousedown', 'mouseup', 'touchstart', 'touchend'];
    for (const t of types) window.addEventListener(t, spy);
    const empty = root.querySelector(`[data-testid="${PICKER_EMPTY_TEST_ID}"]`)!;
    for (const t of types) empty.dispatchEvent(new Event(t, { bubbles: true }));
    for (const t of types) window.removeEventListener(t, spy);
    root.remove();
    expect(seen).toEqual([]);
  });

  it('does not render the empty card when games exist', () => {
    const root = renderGamePicker({ onPick: () => {}, onClose: () => {} });
    expect(root.querySelector(`[data-testid="${PICKER_EMPTY_TEST_ID}"]`)).toBeNull();
    expect(root.querySelectorAll('.picker-card').length).toBeGreaterThan(0);
  });
});

describe('Science World affected e2e mapping', () => {
  it('building art and picker changes select the Science World map spec', () => {
    expect(selectAffectedE2e(['public/art/buildings/science-world.webp'])).toContain('tests/e2e/science-world.map.spec.ts');
    expect(selectAffectedE2e(['src/ui/picker/pickerModel.ts'])).toContain('tests/e2e/science-world.map.spec.ts');
    expect(selectAffectedE2e(['tests/unit/science-world.area.test.ts'])).toEqual(['tests/e2e/science-world.map.spec.ts']);
  });
});

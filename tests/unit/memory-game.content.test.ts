// Memory Game content and wiring (docs/specs/memory-game.md AC-02, AC-13).
import { describe, expect, it } from 'vitest';
import { MemoryGameContentSchema } from '@/content/schema';
import { loadMemoryGame, loadWorlds } from '@/content/loadContent';
import memoryJson from '@/content/games/memory-game.json';
import { ART_MANIFEST } from '@/assets/art/manifest';
import fs from 'node:fs';
import path from 'node:path';
import { MEMORY_ART_IDS, isMemoryArt, memoryArtUrl, MEMORY_CARD_FACE_URL, MEMORY_CARD_BACK_URL } from '@/games/memory/artKeys';
import { WORLD_GAMES } from '@/ui/picker/pickerModel';
import { collectTrailGames, stationGamesForWorld, worldEntry, buildTrail } from '@/ui/picker/trailModel';

const content = loadMemoryGame();

describe('memory-game content', () => {
  it('[AC-02] the level table is 1-5 identical (4,6,8,10,12 pairs) and 6-8 related (12,14,16 pairs)', () => {
    expect(content.levels.map((l) => l.pairs)).toEqual([4, 6, 8, 10, 12, 12, 14, 16]);
    expect(content.levels.map((l) => l.mode)).toEqual(['identical', 'identical', 'identical', 'identical', 'identical', 'related', 'related', 'related']);
    expect(content.levels.map((l) => l.pairs * 2)).toEqual([8, 12, 16, 20, 24, 24, 28, 32]);
  });

  it('[AC-02] the schema rejects a broken level table', () => {
    const clone = () => JSON.parse(JSON.stringify(memoryJson)) as Record<string, any>;
    const tooMany = clone();
    tooMany.levels[0].pairs = 99;
    expect(MemoryGameContentSchema.safeParse(tooMany).success).toBe(false);
    const shrinking = clone();
    shrinking.levels[3].pairs = 3;
    expect(MemoryGameContentSchema.safeParse(shrinking).success).toBe(false);
    const gap = clone();
    gap.levels[2].level = 7;
    expect(MemoryGameContentSchema.safeParse(gap).success).toBe(false);
    const reusedItem = clone();
    reusedItem.related[1].a.id = reusedItem.related[0].a.id;
    expect(MemoryGameContentSchema.safeParse(reusedItem).success).toBe(false);
    expect(MemoryGameContentSchema.safeParse(clone()).success).toBe(true);
  });

  it('[AC-13] memory-world is an open world whose only game is memory-game (a direct entry)', () => {
    const world = loadWorlds().worlds.find((w) => w.id === 'memory-world');
    expect(world?.status).toBe('open');
    expect(world?.entryGameId).toBe('memory-game');
    expect(content.world).toBe('memory-world');
    const games = collectTrailGames({ memory: content as unknown as Record<string, unknown> });
    expect(stationGamesForWorld('memory-world', WORLD_GAMES, games).map((g) => g.gameId)).toEqual(['memory-game']);
    const stations = buildTrail({ worldId: 'memory-world', registry: WORLD_GAMES, games, skills: {}, track: 'age5' });
    const entry = worldEntry(stations);
    expect(entry.kind).toBe('direct');
    if (entry.kind === 'direct') expect(entry.game.sceneKey).toBe('MemoryScene');
  });

  it('[AC-13] every card art key is a registered texture or a memory-* SVG', () => {
    const registered = new Set(ART_MANIFEST.map((e) => e.key));
    const keys = [...content.identical.map((i) => i.art), ...content.related.flatMap((r) => [r.a.art, r.b.art])];
    const unresolved = keys.filter((k) => !registered.has(k) && !isMemoryArt(k));
    expect(unresolved).toEqual([]);
    // Every memory SVG is used by some card (no dead file).
    expect(MEMORY_ART_IDS.filter((id) => !keys.includes(id))).toEqual([]);
  });

  it('[AC-13] every memory SVG exists on disk, is SVG only (no PNG), and the card face and back exist', () => {
    const root = path.resolve(__dirname, '../../public');
    for (const url of [...MEMORY_ART_IDS.map(memoryArtUrl), MEMORY_CARD_FACE_URL, MEMORY_CARD_BACK_URL]) {
      const file = path.join(root, url);
      expect(fs.existsSync(file), url).toBe(true);
      expect(fs.readFileSync(file, 'utf8').trimStart().startsWith('<svg')).toBe(true);
    }
    const files = fs.readdirSync(path.join(root, 'art/memory'));
    expect(files.filter((f) => !f.endsWith('.svg'))).toEqual([]);
    expect(files.filter((f) => f.endsWith('.svg')).length).toBe(MEMORY_ART_IDS.length + 2);
  });

  it('[AC-13] every card has a Hebrew and a French name', () => {
    const items = [...content.identical, ...content.related.flatMap((r) => [r.a, r.b])];
    for (const item of items) {
      expect(item.he.trim().length).toBeGreaterThan(0);
      expect(item.fr.trim().length).toBeGreaterThan(0);
    }
  });
});

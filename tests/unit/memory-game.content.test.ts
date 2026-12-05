// Memory Game content and wiring (docs/specs/memory-game.md AC-02, AC-13, AC-17).
import { describe, expect, it } from 'vitest';
import { MemoryPairsFileSchema } from '@/content/schema';
import { loadMemoryGame, loadWorlds } from '@/content/loadContent';
import memoryPairsJson from '@/content/memory-pairs.json';
import { MEMORY_ART_IDS, MEMORY_SLOT_IDS, isMemoryArt } from '@/games/memory/artKeys';
import { MEMORY_PAIR_COUNTS } from '@/games/memory/deck';
import { WORLD_GAMES } from '@/ui/picker/pickerModel';
import { collectTrailGames, stationGamesForWorld, worldEntry, buildTrail } from '@/ui/picker/trailModel';

const content = loadMemoryGame();

describe('memory-game content', () => {
  it('[AC-02] the pool mixes identical and related pairs and offers counts 4, 6, 8, 10, 12, 14 and 16', () => {
    expect(MEMORY_PAIR_COUNTS).toEqual([4, 6, 8, 10, 12, 14, 16]);
    expect(content.pairs.filter((p) => p.kind === 'identical').length).toBeGreaterThanOrEqual(16);
    expect(content.pairs.filter((p) => p.kind === 'related').length).toBeGreaterThanOrEqual(16);
    expect(content.pairs.length).toBeGreaterThanOrEqual(16);
  });

  it('[AC-02] the schema rejects a broken pairs file', () => {
    const clone = () => JSON.parse(JSON.stringify(memoryPairsJson)) as { pairs: any[] };
    const dup = clone();
    dup.pairs[1].id = dup.pairs[0].id;
    expect(MemoryPairsFileSchema.safeParse(dup).success).toBe(false);
    const reused = clone();
    const related = reused.pairs.find((p) => p.kind === 'related');
    const other = reused.pairs.find((p) => p.id !== related.id);
    related.faces[0].id = other.faces[0].id;
    related.faces[0].art = `memory-${other.faces[0].id}`;
    expect(MemoryPairsFileSchema.safeParse(reused).success).toBe(false);
    const ident = clone();
    const same = ident.pairs.find((p) => p.kind === 'identical');
    same.faces[1].id = same.faces[0].id + '-other';
    same.faces[1].art = `memory-${same.faces[1].id}`;
    expect(MemoryPairsFileSchema.safeParse(ident).success).toBe(false);
    expect(MemoryPairsFileSchema.safeParse(clone()).success).toBe(true);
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

  it('[AC-13] every card art key is a memory art slot, and every face slot appears in the pairs file', () => {
    const keys = content.pairs.flatMap((p) => p.faces.map((f) => f.art));
    expect(keys.filter((k) => !isMemoryArt(k))).toEqual([]);
    expect(MEMORY_ART_IDS.filter((id) => !keys.includes(id))).toEqual([]);
    expect(MEMORY_SLOT_IDS).toEqual(expect.arrayContaining([...MEMORY_ART_IDS, 'memory-card-back', 'memory-world-building']));
  });

  it('[AC-13] every card has a Hebrew and a French name', () => {
    for (const pair of content.pairs) {
      for (const item of pair.faces) {
        expect(item.he.trim().length).toBeGreaterThan(0);
        expect(item.fr.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('[AC-17] every related pair has a French relation sentence and no identical pair has one', () => {
    for (const pair of content.pairs) {
      if (pair.kind === 'related') expect(pair.relationFr?.trim().length ?? 0, pair.id).toBeGreaterThan(0);
      else expect(pair.relationFr, pair.id).toBeUndefined();
    }
  });

  it('[AC-17] the schema rejects relationFr on an identical pair and a blank one on a related pair', () => {
    const clone = () => JSON.parse(JSON.stringify(memoryPairsJson)) as { pairs: any[] };
    const ident = clone();
    ident.pairs.find((p) => p.kind === 'identical').relationFr = 'Le chat et le chat.';
    expect(MemoryPairsFileSchema.safeParse(ident).success).toBe(false);
    const blank = clone();
    blank.pairs.find((p) => p.kind === 'related').relationFr = '  ';
    expect(MemoryPairsFileSchema.safeParse(blank).success).toBe(false);
  });
});

// PR-H2 hint registry (docs/specs/home-h2.md AC-02, AC-14).
import { describe, expect, test } from 'vitest';
import { WORLD_GAMES, PICKER_GAMES, LEISURE_PICKER_GAMES } from '../../src/ui/picker/pickerModel';
import { GAME_HINT_IDS, gameHelpFr, gameHelpHe, gameHintFrLineId, gameHintLineId, isGameHintDelivered } from '../../src/content/gameHints';
import { VOICE_ID_RE, allAssetsManifest, allVoiceIds } from '../../src/games/mysteryEgg/assets';

const CATALOG = [...new Set([...PICKER_GAMES, ...WORLD_GAMES, ...LEISURE_PICKER_GAMES].map((g) => g.gameId))];

describe('[AC-02] game hint registry', () => {
  test('[AC-02] one kebab-case vo-he-game-<id>-hint per catalog game, unique, matching VOICE_ID_RE', () => {
    expect(CATALOG.length).toBe(20);
    expect(Object.keys(GAME_HINT_IDS).sort()).toEqual([...CATALOG].sort());
    const ids = Object.values(GAME_HINT_IDS);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [game, id] of Object.entries(GAME_HINT_IDS)) {
      expect(id).toBe(`vo-he-game-${game}-hint`);
      expect(id).toMatch(VOICE_ID_RE);
    }
  });

  test('[AC-16] every catalog game and the Wardrobe have two different French help lines (the 2nd more explicit), a French line id per step, and Memory has Hebrew text for the Hebrew step', () => {
    for (const game of [...CATALOG, 'wardrobe'] as const) {
      const [a, b] = gameHelpFr(game);
      expect(a.trim().length, game).toBeGreaterThan(10);
      expect(b.trim().length, game).toBeGreaterThan(10);
      expect(a, game).not.toBe(b);
      expect(a, game).not.toMatch(/[\u0590-\u05FF]/);
      expect(b, game).not.toMatch(/[\u0590-\u05FF]/);
      expect(gameHintFrLineId(game, 1)).toBe(`vo-fr-game-${game}-hint`);
      expect(gameHintFrLineId(game, 2)).toBe(`vo-fr-game-${game}-hint-2`);
      expect(gameHintFrLineId(game, 1)).toMatch(VOICE_ID_RE);
      expect(gameHintFrLineId(game, 2)).toMatch(VOICE_ID_RE);
    }
    expect(gameHelpHe('memory-game')).toMatch(/[\u0590-\u05FF]/);
  });

  test('[AC-02] Shadow Match key is vo-he-game-shadow-match-hint; an unknown game throws', () => {
    expect(gameHintLineId('shadow-match')).toBe('vo-he-game-shadow-match-hint');
    expect(() => gameHintLineId('no-such-game')).toThrow(/no-such-game/);
  });
});

// #142 delivered 20 Hebrew game-hint clips; 8 of their ids match GAME_HINT_IDS exactly. The other 11 keys stay undelivered
// (#142's slugs differ, e.g. vo-he-game-restaurant-hint): aliasing them is deferred to H3, so those games wiggle only.
const DELIVERED = [
  'bubbles',
  'letter-monster',
  'magic-magnet',
  'number-bridge',
  'potion-lab',
  'shadow-match',
  'travel-suitcase',
  'word-train',
];

describe('[AC-14] delivered hint clips, no registry collision', () => {
  test('[AC-14] exactly the 8 matching hint ids are delivered (Shadow Match included), each from one manifest entry; the other keys are not; H2 adds no clip and no L20 bell', () => {
    const delivered = Object.entries(GAME_HINT_IDS).filter(([, id]) => isGameHintDelivered(id)).map(([game]) => game).sort();
    expect(delivered).toEqual(DELIVERED);
    expect(isGameHintDelivered(gameHintLineId('shadow-match'))).toBe(true);
    for (const [game, id] of Object.entries(GAME_HINT_IDS)) {
      const isDelivered = DELIVERED.includes(game);
      expect(id in allAssetsManifest(), id).toBe(isDelivered);
      expect(allVoiceIds().filter((v) => v === id).length, id).toBe(isDelivered ? 1 : 0);
    }
    // An undelivered key (a catalog game whose #142 slug differs) is the missing-clip path of AC-04.
    expect(isGameHintDelivered(gameHintLineId('animal-restaurant'))).toBe(false);
    // Already delivered by the Workshop manifest (once): H2 neither re-adds it nor adds a second source.
    expect(allVoiceIds().filter((id) => id === 'vo-fr-ws-l20-one-bell').length).toBe(1);
  });
});

// PR-H2 hint registry (docs/specs/home-h2.md AC-02, AC-14).
import { describe, expect, test } from 'vitest';
import { WORLD_GAMES, PICKER_GAMES, LEISURE_PICKER_GAMES } from '../../src/ui/picker/pickerModel';
import { GAME_HINT_IDS, gameHintLineId, isGameHintDelivered } from '../../src/content/gameHints';
import { VOICE_ID_RE, allAssetsManifest, allVoiceIds } from '../../src/games/mysteryEgg/assets';

const CATALOG = [...new Set([...PICKER_GAMES, ...WORLD_GAMES, ...LEISURE_PICKER_GAMES].map((g) => g.gameId))];

describe('[AC-02] game hint registry', () => {
  test('[AC-02] one kebab-case vo-he-game-<id>-hint per catalog game, unique, matching VOICE_ID_RE', () => {
    expect(CATALOG.length).toBe(19);
    expect(Object.keys(GAME_HINT_IDS).sort()).toEqual([...CATALOG].sort());
    const ids = Object.values(GAME_HINT_IDS);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [game, id] of Object.entries(GAME_HINT_IDS)) {
      expect(id).toBe(`vo-he-game-${game}-hint`);
      expect(id).toMatch(VOICE_ID_RE);
    }
  });

  test('[AC-02] Shadow Match key is vo-he-game-shadow-match-hint; an unknown game throws', () => {
    expect(gameHintLineId('shadow-match')).toBe('vo-he-game-shadow-match-hint');
    expect(() => gameHintLineId('no-such-game')).toThrow(/no-such-game/);
  });
});

describe('[AC-14] no new media, no registry collision', () => {
  test('[AC-14] no hint id is delivered yet, none is in the merged manifest, and the L20 bell is not re-added', () => {
    for (const id of Object.values(GAME_HINT_IDS)) {
      expect(isGameHintDelivered(id)).toBe(false);
      expect(id in allAssetsManifest()).toBe(false);
      expect(allVoiceIds()).not.toContain(id);
    }
    // Already delivered by the Workshop manifest (once): H2 neither re-adds it nor adds a second source for any id.
    expect(allAssetsManifest()['vo-fr-ws-l20-one-bell']).toBeDefined();
    expect(allVoiceIds().filter((id) => id.startsWith('vo-he-game-'))).toEqual([]);
  });
});

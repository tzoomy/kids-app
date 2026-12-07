import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpeechRequest } from '../../src/core/audio/types';
import { gameHelpFr } from '../../src/content/gameHints';
import { homeGameHintId, homeGameHintLang, homeGameHintRequest, resetHomeGameHintLadder } from '../../src/games/homeGameHint';

const picnicFallback: SpeechRequest = {
  lineId: 'picnic.help.he',
  lang: 'he',
  text: 'תני לכל חבר ברכבת את מה שחסר לו, וסופרים ביחד.',
};

describe('homeGameHintLang', () => {
  it('is French for every setting (French-first, French only)', () => {
    expect(homeGameHintLang('en')).toBe('fr');
    expect(homeGameHintLang('fr')).toBe('fr');
    expect(homeGameHintLang('both')).toBe('fr');
  });
});

/** The ladder's three steps for a game: French 1, French 2, then Hebrew. */
function steps(game: Parameters<typeof homeGameHintRequest>[0], fallback: SpeechRequest): SpeechRequest[] {
  resetHomeGameHintLadder();
  return [1, 2, 3].map(() => homeGameHintRequest(game, 'fr', fallback));
}

describe('homeGameHintRequest ladder', () => {
  beforeEach(() => resetHomeGameHintLadder());

  it('tap 1 and 2 are French help (vo-fr-game-<slug>-hint, then -hint-2) with the catalog text, tap 3 and later the Hebrew Puck clip', () => {
    const [a, b, c] = steps('picnic', picnicFallback);
    expect(a).toMatchObject({ lineId: 'vo-fr-game-picnic-hint', lang: 'fr', afterCurrent: true });
    expect(b).toMatchObject({ lineId: 'vo-fr-game-picnic-hint-2', lang: 'fr', afterCurrent: true });
    expect(a.text).toBe(gameHelpFr('picnic-train')[0]);
    expect(b.text).toBe(gameHelpFr('picnic-train')[1]);
    expect(c.lineId).toBe('vo-he-game-picnic-hint');
    expect(c.lang).toBe('he');
    expect(c.text.length).toBeGreaterThan(0);
    expect(c.lineId).toBe(homeGameHintId('picnic', 'he'));
    expect(c.afterCurrent).toBe(true);
    expect(homeGameHintRequest('picnic', 'fr', picnicFallback).lineId).toBe('vo-he-game-picnic-hint');
  });

  it('a different game, or resetHomeGameHintLadder, starts over in French', () => {
    homeGameHintRequest('picnic', 'fr', picnicFallback);
    homeGameHintRequest('picnic', 'fr', picnicFallback);
    expect(homeGameHintRequest('balloon', 'fr', picnicFallback).lineId).toBe('vo-fr-game-balloon-hint');
    homeGameHintRequest('balloon', 'fr', picnicFallback);
    homeGameHintRequest('balloon', 'fr', picnicFallback);
    resetHomeGameHintLadder();
    expect(homeGameHintRequest('balloon', 'fr', picnicFallback).lang).toBe('fr');
  });

  it('every hint slug has two different French lines, and the same Hebrew clip on tap 3', () => {
    const slugs = [
      'balloon', 'bubbles', 'colouring', 'habitat', 'hiding', 'letter-monster',
      'magic-magnet', 'number-bridge', 'orchestra', 'picnic', 'potion-lab',
      'restaurant', 'seed-flower', 'shadow-match', 'sink-float', 'sorting',
      'stickers', 'travel-suitcase', 'wardrobe', 'word-train',
    ] as const;
    for (const game of slugs) {
      const [a, b, c] = steps(game, { lineId: 'missing.help.he', lang: 'he', text: 'fallback' });
      expect([a.lang, b.lang, c.lang], game).toEqual(['fr', 'fr', 'he']);
      expect(a.text, game).not.toBe(b.text);
      expect(a.lineId).toBe(`vo-fr-game-${game}-hint`);
      expect(c.lineId, game).toBe(homeGameHintId(game, 'he'));
    }
  });
});

describe('homeGameHintRequest, Hebrew step', () => {
  beforeEach(() => resetHomeGameHintLadder());

  it('still chooses the Hebrew Puck hint on tap 3', () => {
    const req = steps('balloon', { lineId: 'he.balloon.help', lang: 'he', text: 'x' })[2];
    expect(req.lineId).toBe('vo-he-game-balloon-hint');
    expect(req.lang).toBe('he');
  });

  it('resolves every shipped Hebrew Puck hint slug in the voice manifest', () => {
    const slugs = [
      'balloon', 'bubbles', 'colouring', 'habitat', 'hiding', 'letter-monster',
      'magic-magnet', 'number-bridge', 'orchestra', 'picnic', 'potion-lab',
      'restaurant', 'seed-flower', 'shadow-match', 'sink-float', 'sorting',
      'stickers', 'travel-suitcase', 'wardrobe', 'word-train',
    ] as const;
    const fallback = { lineId: 'missing.help.he', lang: 'he' as const, text: 'fallback' };
    for (const game of slugs) {
      const req = steps(game, fallback)[2];
      expect(req.lineId, game).toBe(homeGameHintId(game, 'he'));
      expect(req.lang).toBe('he');
      expect(req.text.length, game).toBeGreaterThan(0);
      expect(req.lineId).not.toBe(fallback.lineId);
    }
  });
});

describe('homeGameHintRequest with a missing manifest entry (mocked)', () => {
  it('on tap 3 returns the fallback when the Hebrew hint id is not in the manifest', async () => {
    vi.resetModules();
    vi.doMock('../../src/games/mysteryEgg/assets', () => ({
      allAssetsManifest: () => ({}),
    }));
    const { homeGameHintRequest: isolated, resetHomeGameHintLadder: reset } = await import('../../src/games/homeGameHint');
    reset();
    isolated('hiding', 'he', picnicFallback);
    isolated('hiding', 'he', picnicFallback);
    expect(isolated('hiding', 'he', picnicFallback)).toEqual({ ...picnicFallback, afterCurrent: true });
    vi.doUnmock('../../src/games/mysteryEgg/assets');
    vi.resetModules();
  });
});

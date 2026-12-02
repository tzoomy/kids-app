import { describe, expect, it, vi } from 'vitest';
import type { SpeechRequest } from '../../src/core/audio/types';
import { homeGameHintId, homeGameHintLang, homeGameHintRequest } from '../../src/games/homeGameHint';

const picnicFallback: SpeechRequest = {
  lineId: 'picnic.help.he',
  lang: 'he',
  text: 'תני לכל חבר ברכבת את מה שחסר לו, וסופרים ביחד.',
};

describe('homeGameHintLang', () => {
  it('maps a locked English or French profile to that language, and both to Hebrew', () => {
    expect(homeGameHintLang('en')).toBe('en');
    expect(homeGameHintLang('fr')).toBe('fr');
    expect(homeGameHintLang('both')).toBe('he');
  });
});

describe('homeGameHintRequest', () => {
  it('chooses the Puck hint clip when that vo id is in the voice manifest', () => {
    const req = homeGameHintRequest('picnic', 'he', picnicFallback);
    expect(req.lineId).toBe('vo-he-game-picnic-hint');
    expect(req.lang).toBe('he');
    expect(req.text.length).toBeGreaterThan(0);
    expect(req.lineId).toBe(homeGameHintId('picnic', 'he'));
    expect(req.afterCurrent).toBe(true);
  });

  it('falls back to the existing help line when the hint clip is absent', () => {
    const req = homeGameHintRequest('picnic', 'fr', picnicFallback);
    expect(req).toEqual({ ...picnicFallback, afterCurrent: true });
    expect(req.lineId).toBe('picnic.help.he');
  });

  it('gives a French or English profile the old help line, not the Hebrew Puck clip', () => {
    const frFallback: SpeechRequest = { lineId: 'picnic.help.he', lang: 'he', text: picnicFallback.text };
    const enFallback: SpeechRequest = { lineId: 'he.balloon.help', lang: 'en', text: 'Tap the balloon.' };
    expect(homeGameHintRequest('picnic', homeGameHintLang('fr'), frFallback)).toEqual({ ...frFallback, afterCurrent: true });
    expect(homeGameHintRequest('picnic', homeGameHintLang('fr'), frFallback).lineId).not.toBe('vo-he-game-picnic-hint');
    expect(homeGameHintRequest('balloon', homeGameHintLang('en'), enFallback)).toEqual({ ...enFallback, afterCurrent: true });
    expect(homeGameHintRequest('balloon', homeGameHintLang('en'), enFallback).lineId).not.toBe('vo-he-game-balloon-hint');
  });

  it('still chooses the Hebrew Puck hint for the default both setting', () => {
    const req = homeGameHintRequest('picnic', homeGameHintLang('both'), picnicFallback);
    expect(req.lineId).toBe('vo-he-game-picnic-hint');
    expect(req.lang).toBe('he');
    expect(homeGameHintRequest('balloon', 'he', { lineId: 'he.balloon.help', lang: 'he', text: 'x' }).lineId).toBe(
      'vo-he-game-balloon-hint',
    );
  });

  it('falls back when the requested language has no hint even if Hebrew does', () => {
    const enFallback: SpeechRequest = { lineId: 'he.balloon.help', lang: 'en', text: 'Tap the balloon.' };
    expect(homeGameHintRequest('balloon', 'en', enFallback)).toEqual({ ...enFallback, afterCurrent: true });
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
      const req = homeGameHintRequest(game, 'he', fallback);
      expect(req.lineId, game).toBe(homeGameHintId(game, 'he'));
      expect(req.lang).toBe('he');
      expect(req.text.length, game).toBeGreaterThan(0);
      expect(req.lineId).not.toBe(fallback.lineId);
    }
  });
});

describe('homeGameHintRequest with a missing manifest entry (mocked)', () => {
  it('returns the fallback when the Hebrew hint id is not in the manifest', async () => {
    vi.resetModules();
    vi.doMock('../../src/games/mysteryEgg/assets', () => ({
      allAssetsManifest: () => ({}),
    }));
    const { homeGameHintRequest: isolated } = await import('../../src/games/homeGameHint');
    expect(isolated('hiding', 'he', picnicFallback)).toEqual({ ...picnicFallback, afterCurrent: true });
    vi.doUnmock('../../src/games/mysteryEgg/assets');
    vi.resetModules();
  });
});

import { describe, it, expect } from 'vitest';
import {
  shouldPraise,
  shouldSayRetry,
  crossedWholeMinute,
  isRestaurantIntroLine,
  RESTAURANT_INTRO_LINE_ID,
} from '../../src/games/restaurant/voiceRules';
import { fr, frVariant } from '../../src/games/languageHouse/frenchLines';

describe('restaurant voice rules', () => {
  it('praises only every 3rd correct answer', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(shouldPraise)).toEqual([false, false, true, false, false, true, false]);
    expect(shouldPraise(0)).toBe(false);
  });
  it('says the retry line only on the first wrong try', () => {
    expect([0, 1, 2, 3].map(shouldSayRetry)).toEqual([false, true, false, false]);
  });
  it('detects whole-minute gains', () => {
    expect(crossedWholeMinute(59, 60)).toBe(true);
    expect(crossedWholeMinute(60, 61)).toBe(false);
    expect(crossedWholeMinute(30, 29)).toBe(false);
    expect(crossedWholeMinute(119, 181)).toBe(true);
  });
  it('builds French narrator requests with <key>.fr line ids', () => {
    expect(fr('restaurant.intro').lineId).toBe('restaurant.intro.fr');
    expect(frVariant('retry', () => 0).lineId).toBe('lh.retry.0.fr');
    expect(frVariant('praise', () => 0.99).lineId).toBe('lh.praise.2.fr');
  });
  it('marks the French intro as playing (so the idle hint cannot cut it off), never the old Hebrew id', () => {
    expect(RESTAURANT_INTRO_LINE_ID).toBe(fr('restaurant.intro').lineId);
    expect(RESTAURANT_INTRO_LINE_ID).toBe('restaurant.intro.fr');
    expect(isRestaurantIntroLine('restaurant.intro.fr')).toBe(true);
    expect(isRestaurantIntroLine('he.restaurant.intro')).toBe(false);
    expect(isRestaurantIntroLine('restaurant.help.fr')).toBe(false);
    expect(isRestaurantIntroLine(undefined)).toBe(false);
  });
});

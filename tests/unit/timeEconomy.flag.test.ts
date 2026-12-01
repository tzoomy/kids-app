import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TIME_ECONOMY_ENABLED, setTimeEconomyOverride, timeEconomyEnabled } from '@/config/features';
import { isTimeEarningEnabled, isTimeEarningSettingOn, normalizeSettings, type LeisureSettings } from '@/core/storage/schema';

function settingsWith(enabled: boolean): LeisureSettings {
  return {
    learnMinutes: 10,
    leisureMinutes: 5,
    dailyEarnCapMinutes: 30,
    idleSeconds: 20,
    languages: 'both',
    timeEarning: { enabled },
  };
}

describe('time-economy build flag', () => {
  beforeEach(() => setTimeEconomyOverride(null));
  afterEach(() => setTimeEconomyOverride(null));

  it('[flag] default build const is off', () => {
    expect(TIME_ECONOMY_ENABLED).toBe(false);
    expect(timeEconomyEnabled()).toBe(TIME_ECONOMY_ENABLED);
  });

  it('override true/false/null forces on, off, and back to the const', () => {
    setTimeEconomyOverride(true);
    expect(timeEconomyEnabled()).toBe(true);
    setTimeEconomyOverride(false);
    expect(timeEconomyEnabled()).toBe(false);
    setTimeEconomyOverride(null);
    expect(timeEconomyEnabled()).toBe(TIME_ECONOMY_ENABLED);
  });

  it('isTimeEarningEnabled is the AND of the flag and the parent setting', () => {
    setTimeEconomyOverride(false);
    expect(isTimeEarningEnabled(settingsWith(true))).toBe(false);
    setTimeEconomyOverride(true);
    expect(isTimeEarningEnabled(settingsWith(true))).toBe(true);
    expect(isTimeEarningEnabled(settingsWith(false))).toBe(false);
    expect(isTimeEarningSettingOn(settingsWith(true))).toBe(true);
  });

  it('normalizeSettings keeps the stored parent setting while the flag is off', () => {
    setTimeEconomyOverride(false);
    expect(normalizeSettings(settingsWith(true)).timeEarning.enabled).toBe(true);
  });
});

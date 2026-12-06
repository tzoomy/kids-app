import { describe, expect, it } from 'vitest';
import { loadAppState, type StorageDriver } from '@/core/storage/store';
import { LEGACY_STORAGE_KEY } from '@/core/storage/legacyMigration';
import {
  DEFAULT_PROFILES,
  STORAGE_KEY,
  defaultAppState,
  normalizeAppState,
  normalizeSettings,
  profileLanguageSetting,
  profileStartPrefs,
  seedProfileLanguage,
  type AppState,
} from '@/core/storage/schema';

function memoryDriver(seed: Record<string, string> = {}): StorageDriver {
  const map = new Map(Object.entries(seed));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

const NOW = new Date('2026-11-23T10:00:00');

function v2Blob(overrides: { languages?: unknown; profiles?: unknown[] } = {}): string {
  return JSON.stringify({
    schemaVersion: 2,
    settings: { learnMinutes: 10, leisureMinutes: 5, dailyEarnCapMinutes: 30, idleSeconds: 20, languages: overrides.languages ?? 'both' },
    profiles: overrides.profiles ?? [
      { id: 'a', name: 'הקטנה', avatar: 'bunny', ageTrack: 'age2' },
      { id: 'b', name: 'הגדולה', avatar: 'butterfly', ageTrack: 'age5' },
    ],
    data: {},
  });
}

describe('per-profile language defaults', () => {
  it('DEFAULT_PROFILES and a fresh state give every profile languages fr, startFrenchHigher off, regular difficulty', () => {
    for (const p of [...DEFAULT_PROFILES, ...defaultAppState().profiles]) {
      expect(p.languages).toBe('fr');
      expect(p.startFrenchHigher).toBe(false);
      expect(p.difficulty).toBe('regular');
    }
  });
});

describe('normalizeAppState', () => {
  it('migrates a stored global settings.languages of fr onto profiles that lack a language, as fr', () => {
    const state = JSON.parse(v2Blob({ languages: 'fr' })) as AppState;
    normalizeAppState(state);
    expect(state.profiles.map((p) => p.languages)).toEqual(['fr', 'fr']);
  });

  it('migrates absent or invalid profile and global language values to fr', () => {
    const state = JSON.parse(v2Blob({ languages: 'klingon' })) as AppState;
    normalizeAppState(state);
    expect(state.profiles.map((p) => p.languages)).toEqual(['fr', 'fr']);
    const noGlobal = JSON.parse(v2Blob()) as AppState;
    delete (noGlobal.settings as { languages?: unknown }).languages;
    normalizeAppState(noGlobal);
    expect(noGlobal.profiles.map((p) => p.languages)).toEqual(['fr', 'fr']);
  });

  it('migrates stored both and en profile values to fr, and replaces an invalid one', () => {
    const state = JSON.parse(
      v2Blob({
        languages: 'en',
        profiles: [
          { id: 'a', name: 'x', avatar: 'bunny', ageTrack: 'age2', languages: 'en' },
          { id: 'b', name: 'y', avatar: 'butterfly', ageTrack: 'age5', languages: 'both' },
          { id: 'c', name: 'z', avatar: 'butterfly', ageTrack: 'age5', languages: 'nope' },
        ],
      }),
    ) as AppState;
    normalizeAppState(state);
    expect(state.profiles.map((p) => p.languages)).toEqual(['fr', 'fr', 'fr']);
    expect(state.settings.languages).toBe('fr');
  });

  it('defaults startFrenchHigher and difficulty, keeps valid values, and repairs invalid ones', () => {
    const state = JSON.parse(
      v2Blob({
        profiles: [
          { id: 'a', name: 'x', avatar: 'bunny', ageTrack: 'age2' },
          { id: 'b', name: 'y', avatar: 'butterfly', ageTrack: 'age5', startFrenchHigher: true, difficulty: 'challenging' },
          { id: 'c', name: 'z', avatar: 'butterfly', ageTrack: 'age5', startFrenchHigher: 'yes', difficulty: 'insane' },
        ],
      }),
    ) as AppState;
    normalizeAppState(state);
    expect(state.profiles.map((p) => [p.startFrenchHigher, p.difficulty])).toEqual([
      [false, 'regular'],
      [true, 'challenging'],
      [false, 'regular'],
    ]);
  });

  it('migrates the deprecated global settings.languages to fr', () => {
    const state = JSON.parse(v2Blob({ languages: 'en' })) as AppState;
    normalizeAppState(state);
    expect(state.settings.languages).toBe('fr');
    expect(normalizeSettings({ ...state.settings, languages: 'both' }).languages).toBe('fr');
  });
});

describe('loadAppState', () => {
  it('an old v2 blob without per-profile fields loads and migrates every language to fr', () => {
    const state = loadAppState(NOW, memoryDriver({ [STORAGE_KEY]: v2Blob({ languages: 'en' }) }));
    expect(state.profiles.map((p) => [p.languages, p.startFrenchHigher, p.difficulty])).toEqual([
      ['fr', false, 'regular'],
      ['fr', false, 'regular'],
    ]);
  });

  it('a saved per-profile both/en language migrates to fr on reload', () => {
    const blob = v2Blob({
      languages: 'both',
      profiles: [
        { id: 'a', name: 'x', avatar: 'bunny', ageTrack: 'age2', languages: 'en' },
        { id: 'b', name: 'y', avatar: 'butterfly', ageTrack: 'age5', languages: 'fr' },
      ],
    });
    const state = loadAppState(NOW, memoryDriver({ [STORAGE_KEY]: blob }));
    expect(profileLanguageSetting(state, 'a')).toBe('fr');
    expect(profileLanguageSetting(state, 'b')).toBe('fr');
  });

  it('legacy ar_state settings.langs lands on every migrated profile', () => {
    const legacy = {
      settings: { langs: 'fr' },
      profiles: [
        { id: 'a', name: 'x', avatar: 'y', mode: 'little' },
        { id: 'b', name: 'z', avatar: 'w', mode: 'big' },
      ],
    };
    const state = loadAppState(NOW, memoryDriver({ [LEGACY_STORAGE_KEY]: JSON.stringify(legacy) }));
    expect(state.profiles.map((p) => p.languages)).toEqual(['fr', 'fr']);
    expect(state.profiles.map((p) => p.difficulty)).toEqual(['regular', 'regular']);
  });

  it('legacy ar_state without langs defaults to fr', () => {
    const legacy = { profiles: [{ id: 'a', name: 'x', avatar: 'y', mode: 'little' }] };
    const state = loadAppState(NOW, memoryDriver({ [LEGACY_STORAGE_KEY]: JSON.stringify(legacy) }));
    expect(state.profiles[0].languages).toBe('fr');
  });
});

describe('profileLanguageSetting', () => {
  const base = (): AppState => defaultAppState();

  it('reads the profile value first, including an in-memory test seed of en', () => {
    const s = base();
    s.settings.languages = 'en';
    s.profiles[1].languages = 'en';
    expect(profileLanguageSetting(s, 'b')).toBe('en');
    s.profiles[1].languages = 'fr';
    expect(profileLanguageSetting(s, 'b')).toBe('fr');
  });

  it('falls back to the deprecated global value when the profile has none', () => {
    const s = base();
    delete s.profiles[0].languages;
    s.settings.languages = 'en';
    expect(profileLanguageSetting(s, 'a')).toBe('en');
  });

  it('falls back to fr for an unknown profile or no usable value', () => {
    const s = base();
    delete s.profiles[0].languages;
    (s.settings as { languages?: unknown }).languages = undefined;
    expect(profileLanguageSetting(s, 'a')).toBe('fr');
    expect(profileLanguageSetting(s, 'zzz')).toBe('fr');
  });
});

describe('profileStartPrefs', () => {
  it('reads the profile flags with safe defaults', () => {
    const s = defaultAppState();
    expect(profileStartPrefs(s, 'b')).toEqual({ difficulty: 'regular', startFrenchHigher: false });
    s.profiles[1].startFrenchHigher = true;
    s.profiles[1].difficulty = 'challenging';
    expect(profileStartPrefs(s, 'b')).toEqual({ difficulty: 'challenging', startFrenchHigher: true });
    expect(profileStartPrefs(s, 'missing')).toEqual({ difficulty: 'regular', startFrenchHigher: false });
  });
});

describe('seedProfileLanguage', () => {
  it('sets the active profile language and the deprecated global value, leaving the other profile alone', () => {
    const s = defaultAppState();
    seedProfileLanguage(s, 'b', 'en');
    expect(profileLanguageSetting(s, 'b')).toBe('en');
    expect(profileLanguageSetting(s, 'a')).toBe('fr');
    expect(s.settings.languages).toBe('en');
  });

  it('with no profile selected, sets only the global fallback and does not coerce', () => {
    const s = defaultAppState();
    seedProfileLanguage(s, null, 'en');
    expect(s.settings.languages).toBe('en');
    expect(s.profiles.map((p) => p.languages)).toEqual(['fr', 'fr']);
  });
});

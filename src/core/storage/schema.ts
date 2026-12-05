// Storage schema v2. No Phaser dependency. localStorage only, device-local.
import { timeEconomyEnabled } from '@/config/features';

export const STORAGE_KEY = 'kids-app-state-v2';
export const SCHEMA_VERSION = 2;

export type AgeTrack = 'age2' | 'age5';
export type LanguageSetting = 'both' | 'en' | 'fr';
export type DifficultyPreference = 'regular' | 'challenging';

/**
 * Only French is an active learning language (Maor, 2026-12-05).
 * The `LanguageSetting` union still includes `'both'` and `'en'` so other lanes compile;
 * runtime storage, defaults and the parent control use `'fr'` only.
 */
export const LANGUAGE_SETTINGS: readonly LanguageSetting[] = ['fr'];
/** Historical values that may still appear in types, test seeds, or unmigrated in-memory state. */
const STORED_LANGUAGE_SETTINGS: readonly LanguageSetting[] = ['both', 'en', 'fr'];
export const DIFFICULTY_PREFERENCES: readonly DifficultyPreference[] = ['regular', 'challenging'];

export function isLanguageSetting(v: unknown): v is LanguageSetting {
  return typeof v === 'string' && (STORED_LANGUAGE_SETTINGS as readonly string[]).includes(v);
}

/** Maps a stored or historical language value to French. */
export function coerceLanguageSetting(_v: unknown): 'fr' {
  return 'fr';
}

export function isDifficultyPreference(v: unknown): v is DifficultyPreference {
  return typeof v === 'string' && (DIFFICULTY_PREFERENCES as readonly string[]).includes(v);
}

export interface ProfileSettings {
  id: string;
  /** Display name only — never store the child's real name if the parent prefers a nickname. */
  name: string;
  avatar: string;
  ageTrack: AgeTrack;
  /** Learning language of this child. Missing in older payloads: `normalizeAppState` fills it on load. */
  languages?: LanguageSetting;
  /** age5 only: new French skills start `START_FRENCH_HIGHER_OFFSET` levels higher. Default false. */
  startFrenchHigher?: boolean;
  /** age5 only: 'challenging' raises the start level of new skills by `CHALLENGING_LEVEL_OFFSET`. Default 'regular'. */
  difficulty?: DifficultyPreference;
}

export interface LeisureSettings {
  /** PLACEHOLDER policy, pending owner decision. */
  learnMinutes: number;
  /** PLACEHOLDER policy, pending owner decision. */
  leisureMinutes: number;
  /** PLACEHOLDER policy, pending owner decision. */
  dailyEarnCapMinutes: number;
  /** PLACEHOLDER policy, pending owner decision. */
  idleSeconds: number;
  /** Deprecated: the learning language now lives on each profile. Kept as a fallback for older payloads. */
  languages: LanguageSetting;
  /** Master switch for the time-earning mechanic (earn, spend, balance UI). Off by default. */
  timeEarning: { enabled: boolean };
  /** Parent switch: show the Workshop slot / socket markers in every level from the first Play. Off by default; per device. */
  alwaysShowMarkers?: boolean;
  /** Parent switch: parts snap to the nearest right place when released close to it. On by default; per device. Only an explicit false turns it off. */
  snapMagnet?: boolean;
  /** Parent choice: how fast the Workshop chain runs (a playback rate over the same physics). Default 'normal'; per device. */
  gameSpeed?: GameSpeed;
}

/** The Workshop game speed (docs/specs/workshop-features.md). The rates live in `src/games/mysteryEgg/gameSpeed.ts`. */
export type GameSpeed = 'slow' | 'normal' | 'fast';
export const GAME_SPEEDS: readonly GameSpeed[] = ['slow', 'normal', 'fast'];
export const DEFAULT_GAME_SPEED: GameSpeed = 'normal';

export interface ProfileState {
  /** Total seconds of qualifying active participation, lifetime. */
  activeSec: number;
  /** Current redeemable leisure balance, in seconds. */
  balanceSec: number;
  /** Leisure seconds earned so far on `day`. Resets on local day rollover. */
  earnedTodaySec: number;
  /** Fractional leisure-second carry, so partial earning isn't lost to rounding. */
  carry: number;
  /** Local calendar day (YYYY-MM-DD) that earnedTodaySec applies to. */
  day: string;
  stars: number;
  /**
   * Visits started per game id (optional; absent in older payloads, read as 0). Sorting Beds uses it to cycle
   * colour, shape, size across visits (AC-21) so the cycle survives an app restart.
   */
  gameVisits?: Record<string, number>;
}

export interface AppState {
  schemaVersion: typeof SCHEMA_VERSION;
  settings: LeisureSettings;
  profiles: ProfileSettings[];
  data: Record<string, ProfileState>;
}

export const DEFAULT_SETTINGS: LeisureSettings = {
  learnMinutes: 10,
  leisureMinutes: 5,
  dailyEarnCapMinutes: 30,
  idleSeconds: 20,
  languages: 'fr',
  timeEarning: { enabled: false },
  alwaysShowMarkers: false,
  snapMagnet: true,
  gameSpeed: DEFAULT_GAME_SPEED,
};

export const DEFAULT_PROFILES: ProfileSettings[] = [
  { id: 'a', name: 'הקטנה', avatar: 'bunny', ageTrack: 'age2', languages: 'fr', startFrenchHigher: false, difficulty: 'regular' },
  { id: 'b', name: 'הגדולה', avatar: 'butterfly', ageTrack: 'age5', languages: 'fr', startFrenchHigher: false, difficulty: 'regular' },
];

export function defaultAppState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: { ...DEFAULT_SETTINGS, timeEarning: { ...DEFAULT_SETTINGS.timeEarning } },
    profiles: DEFAULT_PROFILES.map((p) => ({ ...p })),
    data: {},
  };
}

/** The raw parent setting: true only when explicitly enabled; a missing or malformed field reads as off. */
export function isTimeEarningSettingOn(settings: Pick<LeisureSettings, 'timeEarning'> | null | undefined): boolean {
  return settings?.timeEarning?.enabled === true;
}

/** The single runtime gate for the time economy: the build flag AND the parent setting. */
export function isTimeEarningEnabled(settings: Pick<LeisureSettings, 'timeEarning'> | null | undefined): boolean {
  return timeEconomyEnabled() && isTimeEarningSettingOn(settings);
}

/** Coerces settings read from storage so `timeEarning.enabled` always exists. */
export function normalizeSettings(settings: LeisureSettings): LeisureSettings {
  return {
    ...settings,
    languages: coerceLanguageSetting(settings.languages),
    timeEarning: { enabled: isTimeEarningSettingOn(settings) },
    alwaysShowMarkers: isAlwaysShowMarkers(settings),
    snapMagnet: isSnapMagnet(settings),
    gameSpeed: gameSpeedOf(settings),
  };
}

/** The snap magnet is on unless the parent explicitly turned it off; a missing or malformed value reads as ON (the safe default). */
export function isSnapMagnet(settings: Pick<LeisureSettings, 'snapMagnet'> | null | undefined): boolean {
  return settings?.snapMagnet !== false;
}

export function isGameSpeed(v: unknown): v is GameSpeed {
  return v === 'slow' || v === 'normal' || v === 'fast';
}

/** The stored game speed; a missing or malformed value reads as 'normal'. */
export function gameSpeedOf(settings: { gameSpeed?: unknown } | null | undefined): GameSpeed {
  const v = settings?.gameSpeed;
  return isGameSpeed(v) ? v : DEFAULT_GAME_SPEED;
}

/** True only when the parent switch "always show markers" is explicitly on; a missing or malformed value reads as off. */
export function isAlwaysShowMarkers(settings: Pick<LeisureSettings, 'alwaysShowMarkers'> | null | undefined): boolean {
  return settings?.alwaysShowMarkers === true;
}

export function defaultProfileState(day: string): ProfileState {
  return { activeSec: 0, balanceSec: 0, earnedTodaySec: 0, carry: 0, day, stars: 0 };
}

/**
 * Fills the per-profile fields of a state read from storage, in place: `languages` is coerced to `'fr'`
 * (stored `'both'` / `'en'` / invalid values migrate to French), `startFrenchHigher` (false) and
 * `difficulty` ('regular'). A valid existing start-preference value is never overwritten.
 */
export function normalizeAppState(state: AppState): AppState {
  state.settings.languages = coerceLanguageSetting(state.settings?.languages);
  for (const p of state.profiles) {
    p.languages = coerceLanguageSetting(p.languages);
    if (typeof p.startFrenchHigher !== 'boolean') p.startFrenchHigher = false;
    if (!isDifficultyPreference(p.difficulty)) p.difficulty = 'regular';
  }
  return state;
}

/**
 * The learning language of a profile.
 * After `normalizeAppState`, stored profiles are `'fr'`. An in-memory test seed may still set `'en'` or
 * `'both'` (the type is kept for compile stability); a missing or invalid value falls back to `'fr'`.
 */
export function profileLanguageSetting(
  state: Pick<AppState, 'profiles' | 'settings'>,
  profileId: string | null | undefined,
): LanguageSetting {
  const own = state.profiles.find((p) => p.id === profileId)?.languages;
  if (isLanguageSetting(own)) return own;
  return isLanguageSetting(state.settings?.languages) ? state.settings.languages : 'fr';
}

/** Start-level preferences of a profile, with safe defaults. */
export function profileStartPrefs(
  state: Pick<AppState, 'profiles'>,
  profileId: string | null | undefined,
): { difficulty: DifficultyPreference; startFrenchHigher: boolean } {
  const p = state.profiles.find((pr) => pr.id === profileId);
  return {
    difficulty: isDifficultyPreference(p?.difficulty) ? p.difficulty : 'regular',
    startFrenchHigher: p?.startFrenchHigher === true,
  };
}

/** E2E seed: sets the profile's language and also the deprecated global value (any leftover reader). Without a profile, only the global one. Does not coerce, so a test can still seed `'en'` or `'both'` in memory. */
export function seedProfileLanguage(state: AppState, profileId: string | null | undefined, lang: LanguageSetting): void {
  const p = state.profiles.find((pr) => pr.id === profileId);
  if (p) p.languages = lang;
  state.settings.languages = lang;
}

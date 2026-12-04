// Memory Game progress per child profile (docs/specs/memory-game.md). Its own localStorage key, no Phaser.
// Shape: { v: 1, cleared: number } where `cleared` is the highest level the child has cleared (0 = none).
// No migration: a value that does not parse is treated as "nothing cleared".

export const MEMORY_KEY_PREFIX = 'kids-app-memory:';
export const MEMORY_SAVE_VERSION = 1 as const;

export type MemoryStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface MemoryProgress {
  v: typeof MEMORY_SAVE_VERSION;
  cleared: number;
}

export function memoryKey(profileId: string): string {
  return `${MEMORY_KEY_PREFIX}${profileId}`;
}

export function emptyMemoryProgress(): MemoryProgress {
  return { v: MEMORY_SAVE_VERSION, cleared: 0 };
}

export function loadMemoryProgress(storage: Pick<Storage, 'getItem'>, profileId: string, levelCount: number): MemoryProgress {
  let raw: string | null = null;
  try {
    raw = storage.getItem(memoryKey(profileId));
  } catch {
    return emptyMemoryProgress();
  }
  if (!raw) return emptyMemoryProgress();
  try {
    const parsed = JSON.parse(raw) as Partial<MemoryProgress> | null;
    const cleared = parsed?.cleared;
    if (parsed?.v !== MEMORY_SAVE_VERSION || typeof cleared !== 'number' || !Number.isInteger(cleared) || cleared < 0) return emptyMemoryProgress();
    return { v: MEMORY_SAVE_VERSION, cleared: Math.min(cleared, levelCount) };
  } catch {
    return emptyMemoryProgress();
  }
}

/** Highest level the child may open: L1 is always open and clearing level n opens n+1, up to the last level. */
export function unlockedLevel(progress: MemoryProgress, levelCount: number): number {
  return Math.min(progress.cleared + 1, levelCount);
}

/** The level a fresh visit opens: the first one not yet cleared (the last level once everything is cleared). */
export function resumeLevel(progress: MemoryProgress, levelCount: number): number {
  return unlockedLevel(progress, levelCount);
}

/** Records a cleared level (never lowers the stored value, so replaying L1 keeps L5 open) and saves. Returns the new progress. */
export function recordLevelCleared(storage: MemoryStorage, profileId: string, level: number, levelCount: number): MemoryProgress {
  const current = loadMemoryProgress(storage, profileId, levelCount);
  const next: MemoryProgress = { v: MEMORY_SAVE_VERSION, cleared: Math.max(current.cleared, Math.min(Math.max(0, Math.floor(level)), levelCount)) };
  try {
    storage.setItem(memoryKey(profileId), JSON.stringify(next));
  } catch {
    // A full or blocked storage leaves the in-memory result only; the game keeps playing.
  }
  return next;
}

/** "איפוס התקדמות": drops this profile's Memory Game progress (other profiles are not touched). */
export function resetMemoryProgress(storage: Pick<Storage, 'setItem'>, profileId: string): void {
  try {
    storage.setItem(memoryKey(profileId), JSON.stringify(emptyMemoryProgress()));
  } catch {
    // a blocked storage keeps whatever it had
  }
}

/** Seed-only writer for the `?e2e=1` hook: writes the highest cleared level raw (no navigation, no game action). */
export function seedMemoryProgress(storage: Pick<Storage, 'setItem'>, profileId: string, cleared: number): void {
  storage.setItem(memoryKey(profileId), JSON.stringify({ v: MEMORY_SAVE_VERSION, cleared }));
}

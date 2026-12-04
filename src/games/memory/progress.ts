// Memory Game progress per child profile (docs/specs/memory-game.md). Its own localStorage key, no Phaser.
// Shape v2: { v: 2, pairCount, selected } — the last pair count and the last chosen pair ids.
// A v1 `{ cleared }` save, or a value that does not parse, is treated as "no selection" (the picker randomizes).

import { MEMORY_PAIR_COUNTS, isPairCount, type MemoryPairCount } from './deck';

export { MEMORY_PAIR_COUNTS, isPairCount, type MemoryPairCount };

export const MEMORY_KEY_PREFIX = 'kids-app-memory:';
export const MEMORY_SAVE_VERSION = 2 as const;

export type MemoryStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface MemoryProgress {
  v: typeof MEMORY_SAVE_VERSION;
  pairCount: MemoryPairCount;
  selected: string[];
}

export function memoryKey(profileId: string): string {
  return `${MEMORY_KEY_PREFIX}${profileId}`;
}

export function emptyMemoryProgress(): MemoryProgress {
  return { v: MEMORY_SAVE_VERSION, pairCount: 4, selected: [] };
}

export function loadMemoryProgress(storage: Pick<Storage, 'getItem'>, profileId: string): MemoryProgress {
  let raw: string | null = null;
  try {
    raw = storage.getItem(memoryKey(profileId));
  } catch {
    return emptyMemoryProgress();
  }
  if (!raw) return emptyMemoryProgress();
  try {
    const parsed = JSON.parse(raw) as Partial<MemoryProgress> | null;
    if (parsed?.v !== MEMORY_SAVE_VERSION) return emptyMemoryProgress();
    const pairCount = parsed.pairCount;
    const selected = parsed.selected;
    if (typeof pairCount !== 'number' || !isPairCount(pairCount) || !Array.isArray(selected) || selected.some((id) => typeof id !== 'string')) {
      return emptyMemoryProgress();
    }
    return { v: MEMORY_SAVE_VERSION, pairCount, selected: [...selected] };
  } catch {
    return emptyMemoryProgress();
  }
}

/** Writes the last pair count and selection. Returns the stored progress. */
export function saveMemoryProgress(
  storage: MemoryStorage,
  profileId: string,
  pairCount: MemoryPairCount,
  selected: readonly string[],
): MemoryProgress {
  const next: MemoryProgress = { v: MEMORY_SAVE_VERSION, pairCount, selected: [...selected] };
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

/** Seed-only writer for the `?e2e=1` hook: writes the last count and selection raw (no navigation, no game action). */
export function seedMemoryProgress(
  storage: Pick<Storage, 'setItem'>,
  profileId: string,
  pairCount: number,
  selected: readonly string[],
): void {
  if (!isPairCount(pairCount)) throw new Error(`memory-game: invalid pair count ${pairCount}`);
  storage.setItem(memoryKey(profileId), JSON.stringify({ v: MEMORY_SAVE_VERSION, pairCount, selected: [...selected] }));
}

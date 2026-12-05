// Memory Game progress per child profile (docs/specs/memory-game.md). Its own localStorage key, no Phaser.
// Shape v3: { v: 3, mode, pairCount, selected } — the last mode, pair count and chosen pair ids.
// A v2 `{ pairCount, selected }` save migrates as mode `identical`. A v1 `{ cleared }` save, or a value
// that does not parse, is treated as "no selection" (the picker randomizes in the identical mode).

import { MEMORY_PAIR_COUNTS, isMemoryMode, isPairCount, type MemoryMode, type MemoryPairCount } from './deck';

export { MEMORY_PAIR_COUNTS, isMemoryMode, isPairCount, type MemoryMode, type MemoryPairCount };

export const MEMORY_KEY_PREFIX = 'kids-app-memory:';
export const MEMORY_SAVE_VERSION = 3 as const;

export type MemoryStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface MemoryProgress {
  v: typeof MEMORY_SAVE_VERSION;
  mode: MemoryMode;
  pairCount: MemoryPairCount;
  selected: string[];
}

export function memoryKey(profileId: string): string {
  return `${MEMORY_KEY_PREFIX}${profileId}`;
}

export function emptyMemoryProgress(): MemoryProgress {
  return { v: MEMORY_SAVE_VERSION, mode: 'identical', pairCount: 4, selected: [] };
}

function readSelection(selected: unknown): string[] | null {
  if (!Array.isArray(selected) || selected.some((id) => typeof id !== 'string')) return null;
  return [...selected];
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
    const parsed = JSON.parse(raw) as Partial<MemoryProgress> & { v?: number } | null;
    const pairCount = parsed?.pairCount;
    const selected = readSelection(parsed?.selected);
    if (typeof pairCount !== 'number' || !isPairCount(pairCount) || !selected) {
      return emptyMemoryProgress();
    }
    if (parsed?.v === MEMORY_SAVE_VERSION) {
      if (!isMemoryMode(parsed.mode)) return emptyMemoryProgress();
      return { v: MEMORY_SAVE_VERSION, mode: parsed.mode, pairCount, selected };
    }
    // v2 had no mode: the first visit of the split picker defaults to identical.
    if (parsed?.v === 2) {
      return { v: MEMORY_SAVE_VERSION, mode: 'identical', pairCount, selected };
    }
    return emptyMemoryProgress();
  } catch {
    return emptyMemoryProgress();
  }
}

/** Writes the last mode, pair count and selection. Returns the stored progress. */
export function saveMemoryProgress(
  storage: MemoryStorage,
  profileId: string,
  pairCount: MemoryPairCount,
  selected: readonly string[],
  mode: MemoryMode = 'identical',
): MemoryProgress {
  const next: MemoryProgress = { v: MEMORY_SAVE_VERSION, mode, pairCount, selected: [...selected] };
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

/** Seed-only writer for the `?e2e=1` hook: writes the last mode, count and selection raw (no navigation, no game action). */
export function seedMemoryProgress(
  storage: Pick<Storage, 'setItem'>,
  profileId: string,
  pairCount: number,
  selected: readonly string[],
  mode: MemoryMode = 'identical',
): void {
  if (!isPairCount(pairCount)) throw new Error(`memory-game: invalid pair count ${pairCount}`);
  if (!isMemoryMode(mode)) throw new Error(`memory-game: invalid mode ${String(mode)}`);
  storage.setItem(memoryKey(profileId), JSON.stringify({ v: MEMORY_SAVE_VERSION, mode, pairCount, selected: [...selected] }));
}

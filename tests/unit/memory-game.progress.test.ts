// Memory Game progress and unlock (docs/specs/memory-game.md AC-07, AC-08, AC-15).
import { describe, expect, it } from 'vitest';
import { emptyMemoryProgress, loadMemoryProgress, memoryKey, recordLevelCleared, resetMemoryProgress, resumeLevel, unlockedLevel } from '@/games/memory/progress';
import { resetProfileProgress } from '@/ui/parentProfileEdits';

const LEVELS = 8;

function memoryStorage(initial: Record<string, string> = {}): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

describe('memory-game progress', () => {
  it('[AC-07] saves and loads under kids-app-memory:<profileId>, independent per profile', () => {
    const s = memoryStorage();
    recordLevelCleared(s, 'p-a', 3, LEVELS);
    expect(memoryKey('p-a')).toBe('kids-app-memory:p-a');
    expect(loadMemoryProgress(s, 'p-a', LEVELS).cleared).toBe(3);
    expect(loadMemoryProgress(s, 'p-b', LEVELS)).toEqual(emptyMemoryProgress());
    recordLevelCleared(s, 'p-b', 1, LEVELS);
    expect(loadMemoryProgress(s, 'p-a', LEVELS).cleared).toBe(3);
    expect(loadMemoryProgress(s, 'p-b', LEVELS).cleared).toBe(1);
  });

  it('[AC-07] garbage reads as nothing cleared', () => {
    const bad = ['{', 'null', '"x"', '{"v":1,"cleared":-1}', '{"v":1,"cleared":1.5}', '{"v":1,"cleared":"3"}', '{"v":2,"cleared":3}', '{"cleared":3}', ''];
    for (const raw of bad) {
      const s = memoryStorage({ [memoryKey('p')]: raw });
      expect(loadMemoryProgress(s, 'p', LEVELS)).toEqual(emptyMemoryProgress());
    }
  });

  it('[AC-07] replaying a lower level never lowers the value; the value is capped at the last level', () => {
    const s = memoryStorage();
    recordLevelCleared(s, 'p', 5, LEVELS);
    recordLevelCleared(s, 'p', 1, LEVELS);
    expect(loadMemoryProgress(s, 'p', LEVELS).cleared).toBe(5);
    recordLevelCleared(s, 'p', 50, LEVELS);
    expect(loadMemoryProgress(s, 'p', LEVELS).cleared).toBe(LEVELS);
    const huge = memoryStorage({ [memoryKey('q')]: '{"v":1,"cleared":900}' });
    expect(loadMemoryProgress(huge, 'q', LEVELS).cleared).toBe(LEVELS);
  });

  it('[AC-07] a storage that throws never breaks the game', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadMemoryProgress(broken, 'p', LEVELS)).toEqual(emptyMemoryProgress());
    expect(recordLevelCleared(broken, 'p', 2, LEVELS).cleared).toBe(2);
  });
});

describe('memory-game unlock', () => {
  it('[AC-08] level 1 is open with no progress, clearing n opens n+1, the last level stays the last', () => {
    expect(unlockedLevel(emptyMemoryProgress(), LEVELS)).toBe(1);
    for (let n = 1; n < LEVELS; n++) expect(unlockedLevel({ v: 1, cleared: n }, LEVELS)).toBe(n + 1);
    expect(unlockedLevel({ v: 1, cleared: LEVELS }, LEVELS)).toBe(LEVELS);
  });

  it('[AC-08] a fresh visit resumes at the first level not yet cleared', () => {
    expect(resumeLevel(emptyMemoryProgress(), LEVELS)).toBe(1);
    expect(resumeLevel({ v: 1, cleared: 4 }, LEVELS)).toBe(5);
    expect(resumeLevel({ v: 1, cleared: LEVELS }, LEVELS)).toBe(LEVELS);
  });

  it('[AC-08] resetting one profile clears only that profile', () => {
    const s = memoryStorage();
    recordLevelCleared(s, 'a', 4, LEVELS);
    recordLevelCleared(s, 'b', 2, LEVELS);
    resetMemoryProgress(s, 'a');
    expect(loadMemoryProgress(s, 'a', LEVELS).cleared).toBe(0);
    expect(loadMemoryProgress(s, 'b', LEVELS).cleared).toBe(2);
  });

  it('[AC-15] the parent progress reset also clears the Memory Game progress of that child only', () => {
    const s = memoryStorage();
    recordLevelCleared(s, 'a', 6, LEVELS);
    recordLevelCleared(s, 'b', 3, LEVELS);
    const adaptive = { clearSkills: () => {}, persist: () => {} };
    resetProfileProgress(adaptive, 'a', s);
    expect(loadMemoryProgress(s, 'a', LEVELS).cleared).toBe(0);
    expect(loadMemoryProgress(s, 'b', LEVELS).cleared).toBe(3);
  });
});

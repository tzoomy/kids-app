// [AC-28] The L1 win path against a fake StorageDriver (Grok review of PR #130, should-fix 2): `applyL1Win` is the pure part of
// `MysteryEggBuildScene.onLevelWon`: record mission 1.1, move the Workshop resume level on only when the won level IS the resume
// level, save only when that changed. The base `WorkshopScene.onWin` (recordWorkshopWinAndSave) is not part of the L1 path.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyL1Win } from '../../src/games/mysteryEgg/workshop/l1Win';
import { createProgress, loadProgress, mysteryEggKey, saveProgress } from '../../src/games/mysteryEgg/progress';
import { availableWorkshopLevels, nextAvailableLevel } from '../../src/games/mysteryEgg/workshopLevels';

const PROFILE = 'p1';

function memory(): { getItem(k: string): string | null; setItem(k: string, v: string): void; data: Map<string, string>; writes: string[] } {
  const data = new Map<string, string>();
  const writes: string[] = [];
  return {
    data,
    writes,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      writes.push(k);
      data.set(k, v);
    },
  };
}

function seeded(resume: number | undefined) {
  const storage = memory();
  saveProgress(storage, PROFILE, { ...createProgress(), ...(resume === undefined ? {} : { workshopLevel: resume }) });
  storage.writes.length = 0;
  return storage;
}

describe('[AC-28] the L1 win saves mission 1.1 and advances the resume level only from the resume level', () => {
  it('[AC-28] resume at 1 (or never set): mission recorded, workshopLevel moves to the next available level, one save per change (two writes)', () => {
    const next = nextAvailableLevel(1, availableWorkshopLevels());
    expect(next).toBeGreaterThan(1);
    for (const resume of [1, undefined]) {
      const storage = seeded(resume);
      const res = applyL1Win(storage, PROFILE, 1);
      expect(res.newlyCompleted).toBe(true);
      expect(res.progress.workshopLevel).toBe(next);
      expect(loadProgress(storage, PROFILE).workshopLevel).toBe(next); // persisted
      expect(storage.writes).toEqual([mysteryEggKey(PROFILE), mysteryEggKey(PROFILE)]); // mission save + advance save, nothing else
    }
  });

  it('[AC-28] resume at the last available level (20): workshopLevel unchanged, a replay of L1 never rewinds it', () => {
    const storage = seeded(20);
    const res = applyL1Win(storage, PROFILE, 1);
    expect(res.progress.workshopLevel).toBe(20);
    expect(loadProgress(storage, PROFILE).workshopLevel).toBe(20);
    expect(storage.writes).toHaveLength(1); // only the mission save; no advance save
    // A second win (mission already complete): nothing is written at all, and the level stays.
    storage.writes.length = 0;
    const again = applyL1Win(storage, PROFILE, 1);
    expect(again.newlyCompleted).toBe(false);
    expect(again.progress.workshopLevel).toBe(20);
    expect(storage.writes).toEqual([]);
  });

  it('[AC-28] with a level 7 registered: resume 7 stays at 7, resume 1 moves to 7 (the injected level map decides, not a hardcoded 20)', () => {
    const available = [1, 7, 20];
    expect(applyL1Win(seeded(7), PROFILE, 1, available).progress.workshopLevel).toBe(7);
    expect(applyL1Win(seeded(1), PROFILE, 1, available).progress.workshopLevel).toBe(7);
    expect(applyL1Win(seeded(20), PROFILE, 1, available).progress.workshopLevel).toBe(20);
  });

  it('[AC-28] a blocked save still returns the earned heart and the advanced level in memory (setItem throws)', () => {
    const storage = seeded(1);
    storage.setItem = () => {
      throw new Error('quota');
    };
    // saveProgress swallows storage errors (progress.ts); the in-memory result must not depend on the write.
    const res = applyL1Win(storage, PROFILE, 1);
    expect(res.newlyCompleted).toBe(true);
    expect(res.progress.workshopLevel).toBe(nextAvailableLevel(1, availableWorkshopLevels()));
  });

  it('[AC-28] the L1 path does not also run the base win (no second recordWorkshopWinAndSave): neither l1Win.ts nor the scene calls it or super.onWin', () => {
    const win = readFileSync('src/games/mysteryEgg/workshop/l1Win.ts', 'utf8');
    const scene = readFileSync('src/games/mysteryEgg/MysteryEggBuildScene.ts', 'utf8');
    expect(win).not.toContain('recordWorkshopWinAndSave');
    expect(scene).not.toContain('recordWorkshopWinAndSave');
    expect(scene).not.toMatch(/super\.onWin\s*\(/);
    // The scene's seam calls the pure function with its own level id (not a literal 1) and emits the same id.
    expect(scene).toMatch(/applyL1Win\(window\.localStorage, this\.profileId, this\.def\.id\)/);
    expect(scene).toMatch(/this\.events\.emit\('level-won', \{ level: this\.def\.id \}\)/);
  });
});

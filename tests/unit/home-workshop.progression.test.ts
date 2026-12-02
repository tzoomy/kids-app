// Workshop level progression per profile (docs/specs/home-workshop.md AC-13, AC-14, AC-16 unit half). Pure logic, no Phaser.
import { describe, expect, it } from 'vitest';
import { PREVIEW_LEVELS, WORKSHOP_PACK_SCENES } from '../../src/game/previewRoute';
import {
  L1_SCENE,
  advanceAfterWin,
  availableWorkshopLevels,
  nextAvailableLevel,
  recordWorkshopWinAndSave,
  resumeLevel,
  workshopLevelScenes,
  workshopSceneFor,
} from '../../src/games/mysteryEgg/workshopLevels';
import {
  createProgress,
  loadProgress,
  markIntroSeen,
  mysteryEggKey,
  recordEggPiece,
  recordLevel,
  repairProgress,
  saveProgress,
  seedToSave,
} from '../../src/games/mysteryEgg/progress';

function memory(): { getItem(k: string): string | null; setItem(k: string, v: string): void; data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('workshop level registry', () => {
  it('[AC-13] L1 plus every registered level, sorted ascending, no hardcoded 20', () => {
    expect(workshopLevelScenes()).toEqual({ 1: L1_SCENE, ...WORKSHOP_PACK_SCENES });
    expect(availableWorkshopLevels({ 20: 'A', 7: 'B', 1: L1_SCENE })).toEqual([1, 7, 20]);
    expect(workshopLevelScenes({ 7: 'S7' })).toEqual({ 1: L1_SCENE, 7: 'S7' });
  });

  it('[AC-13] next available level: 1 -> next registered; {1,7,20}: 1 -> 7 -> 20; the last level stays', () => {
    expect(nextAvailableLevel(1, availableWorkshopLevels())).toBe(Math.min(...availableWorkshopLevels().filter((l) => l > 1)));
    expect(nextAvailableLevel(1, [1, 7, 20])).toBe(7);
    expect(nextAvailableLevel(7, [1, 7, 20])).toBe(20);
    expect(nextAvailableLevel(20, [1, 7, 20])).toBe(20);
    expect(nextAvailableLevel(1, [1])).toBe(1);
    expect(nextAvailableLevel(5, [1, 7, 20])).toBe(7);
    expect(nextAvailableLevel(25, [1, 7, 20])).toBe(20);
  });

  it('[AC-13] workshopSceneFor maps a level to its scene, falling back to L1', () => {
    expect(workshopSceneFor(1)).toBe('MysteryEggBuildScene');
    expect(workshopSceneFor(4)).toBe('WorkshopL4Scene');
    expect(workshopSceneFor(20, { 1: L1_SCENE, ...PREVIEW_LEVELS })).toBe('WorkshopL20Scene');
    expect(workshopSceneFor(7, { 1: L1_SCENE, 7: 'S7' })).toBe('S7');
    expect(workshopSceneFor(99)).toBe(L1_SCENE);
  });
});

describe('resume level and persistence', () => {
  it('[AC-14] missing resume point = the first available level; a stored one is used when available', () => {
    expect(resumeLevel(createProgress(), [1, 7, 20])).toBe(1);
    expect(resumeLevel(repairProgress({ workshopLevel: 7 }), [1, 7, 20])).toBe(7);
  });

  it('[AC-14] a stored level that is not available falls back to the largest available level below it, else the first', () => {
    expect(resumeLevel(repairProgress({ workshopLevel: 9 }), [1, 7, 20])).toBe(7);
    expect(resumeLevel(repairProgress({ workshopLevel: 30 }), [1, 7, 20])).toBe(20);
    expect(resumeLevel(repairProgress({ workshopLevel: 3 }), [5, 7])).toBe(5);
  });

  it('[AC-14] workshopLevel survives save/load and repairs garbage', () => {
    const s = memory();
    saveProgress(s, 'a', repairProgress({ workshopLevel: 20 }));
    expect(loadProgress(s, 'a').workshopLevel).toBe(20);
    for (const bad of [0, -1, 1.5, 'x', null, NaN]) expect(repairProgress({ workshopLevel: bad }).workshopLevel, String(bad)).toBeUndefined();
    expect(repairProgress({}).workshopLevel).toBeUndefined();
    expect(JSON.parse(JSON.stringify(seedToSave({ v: 2, workshopLevel: 20 }))).workshopLevel).toBe(20);
  });

  it('[AC-14] it is independent per profile key', () => {
    const s = memory();
    recordWorkshopWinAndSave(s, 'a', 1, [1, 20]);
    expect(loadProgress(s, 'a').workshopLevel).toBe(20);
    expect(loadProgress(s, 'b').workshopLevel).toBeUndefined();
    expect(s.data.has(mysteryEggKey('b'))).toBe(false);
  });

  it('[AC-14] it survives recordLevel, recordEggPiece and markIntroSeen', () => {
    const p = repairProgress({ workshopLevel: 7 });
    expect(recordLevel(p, 'workshop', 1).progress.workshopLevel).toBe(7);
    expect(recordEggPiece(p).progress.workshopLevel).toBe(7);
    expect(markIntroSeen(p).workshopLevel).toBe(7);
  });
});

describe('advance after a win', () => {
  it('[AC-13] winning the resume level moves to the next available one; the last stays', () => {
    const a = advanceAfterWin(createProgress(), 1, [1, 7, 20]);
    expect(a.workshopLevel).toBe(7);
    const b = advanceAfterWin(a, 7, [1, 7, 20]);
    expect(b.workshopLevel).toBe(20);
    expect(advanceAfterWin(b, 20, [1, 7, 20]).workshopLevel).toBe(20);
  });

  it('[AC-16] a win of a level other than the resume level (a ?level=20 preview) leaves the resume point unchanged', () => {
    const fresh = createProgress();
    expect(advanceAfterWin(fresh, 20, [1, 20])).toBe(fresh);
    const at7 = repairProgress({ workshopLevel: 7 });
    expect(advanceAfterWin(at7, 1, [1, 7, 20])).toBe(at7);
    const s = memory();
    recordWorkshopWinAndSave(s, 'a', 20, [1, 20]);
    expect(s.data.size).toBe(0);
    recordWorkshopWinAndSave(s, 'a', 1, [1, 20]);
    const before = s.data.get(mysteryEggKey('a'));
    recordWorkshopWinAndSave(s, 'a', 1, [1, 20]);
    expect(s.data.get(mysteryEggKey('a'))).toBe(before);
    expect(loadProgress(s, 'a').workshopLevel).toBe(20);
  });
});

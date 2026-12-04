// Workshop level progression per profile (docs/specs/home-workshop.md AC-13, AC-14, AC-16 unit half). Pure logic, no Phaser.
import { describe, expect, it } from 'vitest';
import { WORKSHOP_LEVEL_SCENES } from '../../src/game/previewRoute';
import {
  FINISHED_SCENE,
  advanceAfterWin,
  availableWorkshopLevels,
  nextAvailableLevel,
  recordWorkshopWinAndSave,
  resumeLevel,
  workshopFinished,
  workshopHubScene,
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
  it('[AC-13] every level config is a level, sorted ascending, no hardcoded 20', () => {
    expect(workshopLevelScenes()).toEqual({ ...WORKSHOP_LEVEL_SCENES });
    expect(availableWorkshopLevels({ 20: 'A', 7: 'B', 1: 'C' })).toEqual([1, 7, 20]);
    expect(workshopLevelScenes({ 7: 'S7' })).toEqual({ 7: 'S7' });
  });

  it('[AC-13] next available level: 1 -> next registered; {1,7,20}: 1 -> 7 -> 20; past the last level = finished (last + 1)', () => {
    expect(nextAvailableLevel(1, availableWorkshopLevels())).toBe(Math.min(...availableWorkshopLevels().filter((l) => l > 1)));
    expect(nextAvailableLevel(1, [1, 7, 20])).toBe(7);
    expect(nextAvailableLevel(7, [1, 7, 20])).toBe(20);
    expect(nextAvailableLevel(20, [1, 7, 20])).toBe(21);
    expect(nextAvailableLevel(1, [1])).toBe(2);
    expect(nextAvailableLevel(5, [1, 7, 20])).toBe(7);
    expect(nextAvailableLevel(25, [1, 7, 20])).toBe(26);
  });

  it('[AC-13] workshopSceneFor maps a level to its scene, falling back to the first level', () => {
    expect(workshopSceneFor(1)).toBe('WorkshopL1Scene');
    expect(workshopSceneFor(4)).toBe('WorkshopL4Scene');
    expect(workshopSceneFor(7, { 1: 'S1', 7: 'S7' })).toBe('S7');
    expect(workshopSceneFor(99)).toBe('WorkshopL1Scene');
  });

  it('[AC-13] the hub opens the resume level, and the end screen once every level is won', () => {
    expect(workshopHubScene(createProgress(), { 1: 'S1', 7: 'S7' })).toBe('S1');
    expect(workshopHubScene(repairProgress({ workshopLevel: 7 }), { 1: 'S1', 7: 'S7' })).toBe('S7');
    expect(workshopFinished(repairProgress({ workshopLevel: 8 }), [1, 7])).toBe(true);
    expect(workshopHubScene(repairProgress({ workshopLevel: 8 }), { 1: 'S1', 7: 'S7' })).toBe(FINISHED_SCENE);
  });
});

describe('resume level and persistence', () => {
  it('[AC-14] missing resume point = the first available level; a stored one is used when available', () => {
    expect(resumeLevel(createProgress(), [1, 7, 20])).toBe(1);
    expect(resumeLevel(repairProgress({ workshopLevel: 7 }), [1, 7, 20])).toBe(7);
  });

  it('[AC-14] a stored level that is not available falls back to the largest available level below it, else the first', () => {
    expect(resumeLevel(repairProgress({ workshopLevel: 9 }), [1, 7, 20])).toBe(7);
    // Past the last level (finished) resume is the last level; the hub shows the end screen instead (workshopHubScene).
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
  it('[AC-13] winning the resume level moves to the next available one; a win of the last level marks the Workshop finished', () => {
    const a = advanceAfterWin(createProgress(), 1, [1, 7, 20]);
    expect(a.workshopLevel).toBe(7);
    const b = advanceAfterWin(a, 7, [1, 7, 20]);
    expect(b.workshopLevel).toBe(20);
    const c = advanceAfterWin(b, 20, [1, 7, 20]);
    expect(c.workshopLevel).toBe(21);
    expect(workshopFinished(c, [1, 7, 20])).toBe(true);
    // Finished: a replay of any level changes nothing; a level config added later is where the child resumes.
    expect(advanceAfterWin(c, 20, [1, 7, 20])).toBe(c);
    expect(resumeLevel(c, [1, 7, 20, 21])).toBe(21);
    expect(workshopFinished(c, [1, 7, 20, 21])).toBe(false);
  });

  it('[AC-16] a win of a level other than the resume level (a ?level=N preview) leaves the resume point unchanged', () => {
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

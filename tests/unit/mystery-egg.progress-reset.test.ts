// Parent progress reset must clear Workshop progress, and a stale-tab save must not restore it (#150 monotonic merge).
import { afterEach, describe, expect, it } from 'vitest';
import {
  createProgress,
  epochOf,
  loadProgress,
  mergeProgressForSave,
  mysteryEggKey,
  repairProgress,
  resetLastProgressSaveResult,
  resetMysteryEggProgress,
  saveProgress,
} from '../../src/games/mysteryEgg/progress';
import { resumeLevel, workshopSceneFor } from '../../src/games/mysteryEgg/workshopLevels';

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

afterEach(resetLastProgressSaveResult);

const advanced = () =>
  repairProgress({
    workshopLevel: 4,
    worlds: { workshop: { completed: [1] }, bakery: { completed: [1, 2] } },
    pieces: ['feather'],
    eggPiece: true,
    entrySeen: ['workshop', 'bakery'],
    introSeenVersion: 2,
  });

describe('resetMysteryEggProgress', () => {
  it('clears workshop progress: resume level 1, no completions, nest/egg pieces or entrySeen', () => {
    const storage = memory();
    saveProgress(storage, 'p', advanced());
    const after = resetMysteryEggProgress(storage, 'p');
    expect(after.workshopLevel).toBe(1);
    expect(resumeLevel(after)).toBe(1);
    expect(workshopSceneFor(resumeLevel(after))).toBe('MysteryEggBuildScene');
    expect(after.worlds.workshop.completed).toEqual([]);
    expect(after.pieces).toEqual([]);
    expect(after.eggPiece).toBeUndefined();
    expect(after.entrySeen).toEqual([]);
    const loaded = loadProgress(storage, 'p');
    expect(loaded.workshopLevel).toBe(1);
    expect(loaded.worlds.workshop.completed).toEqual([]);
    expect(loaded.pieces).toEqual([]);
    expect(loaded.eggPiece).toBeUndefined();
    expect(loaded.entrySeen).toEqual([]);
  });

  it('bumps the epoch (a missing epoch counts as 0) and does not touch another profile', () => {
    const storage = memory();
    saveProgress(storage, 'p', advanced());
    saveProgress(storage, 'q', repairProgress({ workshopLevel: 3 }));
    expect(epochOf(loadProgress(storage, 'p'))).toBe(0);
    const after = resetMysteryEggProgress(storage, 'p');
    expect(epochOf(after)).toBe(1);
    expect(epochOf(loadProgress(storage, 'p'))).toBe(1);
    expect(loadProgress(storage, 'q').workshopLevel).toBe(3);
    expect(epochOf(loadProgress(storage, 'q'))).toBe(0);
  });
});

describe('save merge vs reset epoch', () => {
  it('a stale save with the old epoch and workshopLevel 4 after a reset does not restore 4', () => {
    const storage = memory();
    saveProgress(storage, 'p', advanced());
    const stale = loadProgress(storage, 'p');
    expect(stale.workshopLevel).toBe(4);
    expect(epochOf(stale)).toBe(0);
    resetMysteryEggProgress(storage, 'p');
    saveProgress(storage, 'p', stale);
    const stored = loadProgress(storage, 'p');
    expect(stored.workshopLevel).toBe(1);
    expect(stored.worlds.workshop.completed).toEqual([]);
    expect(stored.pieces).toEqual([]);
    expect(stored.eggPiece).toBeUndefined();
    expect(epochOf(stored)).toBe(1);
  });

  it('a raw setItem of a pre-reset blob (no epoch, workshopLevel 4) does not win once saveProgress re-reads and merges', () => {
    const storage = memory();
    saveProgress(storage, 'p', advanced());
    resetMysteryEggProgress(storage, 'p');
    // A stale tab that still holds the old JSON and writes it, then any later save re-reads storage.
    storage.setItem(mysteryEggKey('p'), JSON.stringify({ v: 2, workshopLevel: 4 }));
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 1, epoch: 1 }));
    expect(loadProgress(storage, 'p').workshopLevel).toBe(1);
    expect(epochOf(loadProgress(storage, 'p'))).toBe(1);
  });

  it('same-epoch saves still merge monotonically (max resume level, union of completions and pieces)', () => {
    const storage = memory();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 3, worlds: { workshop: { completed: [1] } }, pieces: ['feather'] }));
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 2 }));
    const stored = loadProgress(storage, 'p');
    expect(stored.workshopLevel).toBe(3);
    expect(stored.worlds.workshop.completed).toEqual([1]);
    expect(stored.pieces).toEqual(['feather']);
    expect(epochOf(stored)).toBe(0);
  });

  it('mergeProgressForSave: older epoch is dropped; newer epoch replaces; equal epochs stay monotonic', () => {
    const at4 = repairProgress({ workshopLevel: 4, epoch: 0 });
    const reset = repairProgress({ workshopLevel: 1, epoch: 1 });
    expect(mergeProgressForSave(reset, at4).workshopLevel).toBe(1);
    expect(epochOf(mergeProgressForSave(reset, at4))).toBe(1);
    expect(mergeProgressForSave(at4, reset).workshopLevel).toBe(1);
    expect(epochOf(mergeProgressForSave(at4, reset))).toBe(1);
    const a = repairProgress({ workshopLevel: 2, epoch: 3, worlds: { workshop: { completed: [1] } } });
    const b = repairProgress({ workshopLevel: 4, epoch: 3 });
    expect(mergeProgressForSave(a, b).workshopLevel).toBe(4);
    expect(mergeProgressForSave(a, b).worlds.workshop.completed).toEqual([1]);
    expect(epochOf(mergeProgressForSave(a, b))).toBe(3);
  });

  it('a missing epoch is 0, including createProgress and a legacy v2 blob', () => {
    expect(epochOf(undefined)).toBe(0);
    expect(epochOf(createProgress())).toBe(0);
    expect(epochOf(repairProgress({ v: 2, workshopLevel: 4 }))).toBe(0);
  });
});

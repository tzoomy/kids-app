// Parent progress reset must clear Workshop progress, and a stale-tab save must not restore it (#150 monotonic merge).
import { afterEach, describe, expect, it } from 'vitest';
import {
  createProgress,
  epochOf,
  loadProgress,
  mergeProgressForSave,
  mysteryEggKey,
  nextProgressEpoch,
  repairProgress,
  resetLastIssuedProgressEpoch,
  resetLastProgressSaveResult,
  resetMysteryEggProgress,
  saveProgress,
} from '../../src/games/mysteryEgg/progress';
import { applyLevelWin } from '../../src/games/mysteryEgg/workshop/levelWin';
import { resumeLevel, workshopSceneFor } from '../../src/games/mysteryEgg/workshopLevels';

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

afterEach(() => {
  resetLastProgressSaveResult();
  resetLastIssuedProgressEpoch();
});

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
    const after = resetMysteryEggProgress(storage, 'p', 1_700_000_000_000);
    expect(epochOf(after)).toBe(1_700_000_000_000);
    expect(epochOf(loadProgress(storage, 'p'))).toBe(1_700_000_000_000);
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
    const afterReset = resetMysteryEggProgress(storage, 'p', 1_700_000_000_200);
    saveProgress(storage, 'p', stale);
    const stored = loadProgress(storage, 'p');
    expect(stored.workshopLevel).toBe(1);
    expect(stored.worlds.workshop.completed).toEqual([]);
    expect(stored.pieces).toEqual([]);
    expect(stored.eggPiece).toBeUndefined();
    expect(epochOf(stored)).toBe(epochOf(afterReset));
    expect(epochOf(stored)).toBe(1_700_000_000_200);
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

describe('applyLevelWin after a parent reset', () => {
  it('winning L1 after the reset advances to 2 with the new epoch, and a stale epoch does not interfere', () => {
    const storage = memory();
    saveProgress(storage, 'p', advanced());
    const afterReset = resetMysteryEggProgress(storage, 'p', 1_700_000_000_000);
    expect(afterReset.workshopLevel).toBe(1);
    const resetEpoch = epochOf(afterReset);
    expect(resetEpoch).toBeGreaterThan(0);

    const won = applyLevelWin(storage, 'p', 1, '1.1');
    expect(won.newlyCompleted).toBe(true);
    expect(won.progress.workshopLevel).toBe(2);
    expect(epochOf(won.progress)).toBe(resetEpoch);
    expect(loadProgress(storage, 'p').workshopLevel).toBe(2);
    expect(epochOf(loadProgress(storage, 'p'))).toBe(resetEpoch);

    saveProgress(storage, 'p', repairProgress({ workshopLevel: 4, epoch: 0 }));
    const stored = loadProgress(storage, 'p');
    expect(stored.workshopLevel).toBe(2);
    expect(epochOf(stored)).toBe(resetEpoch);
  });
});

describe('reset epoch is monotonic and unique', () => {
  it('nextProgressEpoch is at least stored+1 and at least now, so two stale loads at different times cannot share an epoch', () => {
    expect(nextProgressEpoch(0, 1_700_000_000_000)).toBe(1_700_000_000_000);
    expect(nextProgressEpoch(0, 1_700_000_000_001)).toBe(1_700_000_000_001);
    expect(nextProgressEpoch(0, 1_700_000_000_000)).not.toBe(nextProgressEpoch(0, 1_700_000_000_001));
    // A stored epoch already ahead of the clock still moves forward by one.
    expect(nextProgressEpoch(9_000, 1_000)).toBe(9_001);
  });

  it('two overlapping resets that both read the same stale epoch still get unique increasing values', () => {
    const storage = memory();
    saveProgress(storage, 'p', advanced());
    const stale = epochOf(loadProgress(storage, 'p'));
    const now = 1_700_000_010_000;
    // Both tabs still hold the pre-reset epoch. A later issued floor makes the second unique even at the same now.
    const first = nextProgressEpoch(stale, now);
    const second = nextProgressEpoch(stale, now, first);
    expect(first).toBe(now);
    expect(second).toBe(now + 1);
    expect(second).toBeGreaterThan(first);

    const a = resetMysteryEggProgress(storage, 'p', now);
    const b = resetMysteryEggProgress(storage, 'p', now);
    expect(epochOf(b)).toBeGreaterThan(epochOf(a));
    expect(epochOf(loadProgress(storage, 'p'))).toBe(epochOf(b));
    expect(loadProgress(storage, 'p').workshopLevel).toBe(1);
  });
});

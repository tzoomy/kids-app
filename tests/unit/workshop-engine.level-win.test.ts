// [AC-28] The generic win path against a fake StorageDriver (PR #130 fix wave): `applyLevelWin` is the pure part of the base
// `WorkshopScene.onLevelWon` (called from `onWin`; the L1 scene only names its mission, `missionId()` = '1.1'): the optional mission is
// recorded and the Workshop resume level moved on only when the won level IS the resume level, IN MEMORY, then saved ONCE and only when
// something changed. Exact storage write counts are asserted.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyLevelWin } from '../../src/games/mysteryEgg/workshop/levelWin';
import { createProgress, loadProgress, mysteryEggKey, saveProgress } from '../../src/games/mysteryEgg/progress';
import { availableWorkshopLevels, nextAvailableLevel } from '../../src/games/mysteryEgg/workshopLevels';

const PROFILE = 'p1';
const KEY = mysteryEggKey(PROFILE);

function memory(): { getItem(k: string): string | null; setItem(k: string, v: string): void; data: Map<string, string>; writes: string[] } {
  const data = new Map<string, string>();
  const writes: string[] = [];
  return {
    data,
    writes,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      writes.push(v);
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
const stored = (s: ReturnType<typeof memory>) => JSON.parse(s.data.get(KEY) as string) as { workshopLevel?: number; worlds: Record<string, { completed?: unknown }> };
const missionDone = (s: ReturnType<typeof memory>) => loadProgress(s, PROFILE);

describe('[AC-28] one persist per win: mission and resume level are computed in memory and saved together', () => {
  it('[AC-28] L1 first win at resume 1 (or never set): exactly ONE write, holding the mission AND the advanced workshopLevel', () => {
    const next = nextAvailableLevel(1, availableWorkshopLevels());
    expect(next).toBeGreaterThan(1);
    for (const resume of [1, undefined]) {
      const storage = seeded(resume);
      const res = applyLevelWin(storage, PROFILE, 1, '1.1');
      expect(res.newlyCompleted).toBe(true);
      expect(res.progress.workshopLevel).toBe(next);
      expect(storage.writes).toHaveLength(1);
      const one = JSON.parse(storage.writes[0]) as { workshopLevel: number };
      expect(one.workshopLevel).toBe(next); // advanced level is in the one write
      expect(missionDone(storage).worlds).toEqual(res.progress.worlds); // and so is the mission (heart)
      expect(res.progress.worlds).not.toEqual(createProgress().worlds);
    }
  });

  it('[AC-28] L1 first win at resume 20: workshopLevel stays 20 (asserted in storage), exactly ONE write (the mission); a replay writes nothing', () => {
    const storage = seeded(20);
    const res = applyLevelWin(storage, PROFILE, 1, '1.1');
    expect(res.newlyCompleted).toBe(true);
    expect(res.progress.workshopLevel).toBe(20);
    expect(storage.writes).toHaveLength(1);
    expect(stored(storage).workshopLevel).toBe(20);
    storage.writes.length = 0;
    const again = applyLevelWin(storage, PROFILE, 1, '1.1');
    expect(again.newlyCompleted).toBe(false);
    expect(again.progress.workshopLevel).toBe(20);
    expect(storage.writes).toEqual([]); // nothing changed: zero persists
    expect(stored(storage).workshopLevel).toBe(20);
  });

  it('[AC-28] with a level 7 registered: resume 7 stays 7 (one write, the mission), resume 1 moves to 7 (one write), resume 20 stays 20', () => {
    const available = [1, 7, 20];
    for (const [resume, want] of [[7, 7], [1, 7], [20, 20]] as const) {
      const storage = seeded(resume);
      const res = applyLevelWin(storage, PROFILE, 1, '1.1', available);
      expect(res.progress.workshopLevel).toBe(want);
      expect(storage.writes).toHaveLength(1);
      expect(stored(storage).workshopLevel).toBe(want);
    }
    // Replay at resume 7 (mission already recorded): zero writes.
    const storage = seeded(7);
    applyLevelWin(storage, PROFILE, 1, '1.1', available);
    storage.writes.length = 0;
    expect(applyLevelWin(storage, PROFILE, 1, '1.1', available).newlyCompleted).toBe(false);
    expect(storage.writes).toEqual([]);
  });

  it('[AC-28] a mission-less win (the generic path): the resume level advances with ONE write; a win of the last level marks it finished; a preview or a replay once finished rewrites nothing', () => {
    const available = [1, 7, 20];
    const storage = seeded(7);
    const res = applyLevelWin(storage, PROFILE, 7, null, available);
    expect(res.newlyCompleted).toBe(false);
    expect(res.progress.workshopLevel).toBe(20);
    expect(storage.writes).toHaveLength(1);
    expect(stored(storage).workshopLevel).toBe(20);
    storage.writes.length = 0;
    expect(applyLevelWin(storage, PROFILE, 7, null, available).progress.workshopLevel).toBe(20); // a ?level=7 preview
    expect(storage.writes).toEqual([]);
    expect(applyLevelWin(storage, PROFILE, 20, null, available).progress.workshopLevel).toBe(21); // won the last level: finished
    expect(storage.writes).toHaveLength(1);
    storage.writes.length = 0;
    expect(applyLevelWin(storage, PROFILE, 20, null, available).progress.workshopLevel).toBe(21); // a replay once finished
    expect(storage.writes).toEqual([]);
    // A preview win (advance = false) of the resume level moves nothing.
    const at7 = seeded(7);
    expect(applyLevelWin(at7, PROFILE, 7, null, available, false).progress).toEqual(loadProgress(at7, PROFILE));
    expect(at7.writes).toEqual([]);
  });

  it('[AC-28] a blocked storage (setItem throws) still returns the earned heart and the advanced level in memory', () => {
    const storage = seeded(1);
    storage.setItem = () => {
      throw new Error('quota');
    };
    const res = applyLevelWin(storage, PROFILE, 1, '1.1');
    expect(res.newlyCompleted).toBe(true);
    expect(res.progress.workshopLevel).toBe(nextAvailableLevel(1, availableWorkshopLevels()));
    expect(res.progress.worlds).not.toEqual(createProgress().worlds);
  });

  it('[AC-28] wiring (source-level): the base onWin calls onLevelWon, which uses applyLevelWin and emits level-won with def.id; the level scene only names its mission (L1: 1.1) and never saves or emits itself', () => {
    const base = readFileSync('src/games/mysteryEgg/workshop/WorkshopScene.ts', 'utf8');
    const l1 = readFileSync('src/games/mysteryEgg/workshop/WorkshopLevelScene.ts', 'utf8');
    const win = readFileSync('src/games/mysteryEgg/workshop/levelWin.ts', 'utf8');
    expect(base).toMatch(/applyLevelWin\(window\.localStorage, this\.profileId, this\.def\.id, this\.missionId\(\), undefined, this\.fromHub\)/);
    expect(base).toMatch(/this\.events\.emit\('level-won', \{ level: this\.def\.id \}\)/);
    expect(base).toMatch(/protected onLevelWon\(\): boolean/);
    expect(base).toMatch(/protected missionId\(\): string \| null \{\s*return null;/);
    expect(base).not.toContain('recordWorkshopWinAndSave');
    expect(l1).toMatch(/protected missionId\(\): string \| null \{\s*return MISSIONS\.find\(/);
    for (const forbidden of ['recordMissionAndSave', 'advanceAfterWin', 'saveProgress', 'recordWorkshopWinAndSave', "emit('level-won'", 'protected onLevelWon']) expect(l1).not.toContain(forbidden);
    expect(win).not.toContain('recordWorkshopWinAndSave');
    expect(win).toMatch(/saveProgress\(/);
    expect(win.match(/saveProgress\(/g)).toHaveLength(1); // one persist site
  });
});

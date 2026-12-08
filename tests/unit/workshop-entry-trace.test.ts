// Parent-area diagnostic for the Workshop entry/win path: which level the hub opened (and from what resume point), the last win and
// whether it moved the resume level, and the page URL's preview route (a `?level=N` / `#/workshop/N` boot does not save).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatEntryDebug, lastWorkshopEntry, lastWorkshopWin, recordWorkshopEntry, recordWorkshopWin, resetEntryTrace } from '../../src/games/mysteryEgg/entryTrace';
import { applyLevelWin } from '../../src/games/mysteryEgg/workshop/levelWin';
import { LEVEL_NUMBERS } from '../../src/games/mysteryEgg/workshop/levels';
import { resumeLevel, workshopSceneFor } from '../../src/games/mysteryEgg/workshopLevels';
import { loadProgress, repairProgress, saveProgress } from '../../src/games/mysteryEgg/progress';

afterEach(resetEntryTrace);

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

const LAST = LEVEL_NUMBERS[LEVEL_NUMBERS.length - 1];

describe('Workshop entry with a saved level (read path)', () => {
  it('a saved workshopLevel of the last level resumes there and at its scene, on a fresh load of the stored value', () => {
    const storage = memory();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: LAST }));
    const loaded = loadProgress(storage, 'p');
    expect(resumeLevel(loaded)).toBe(LAST);
    expect(workshopSceneFor(resumeLevel(loaded))).toBe(`WorkshopL${LAST}Scene`);
  });

  it('winning a level other than the resume level (a ?level=2 preview) leaves the saved last level and saves nothing', () => {
    const storage = memory();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: LAST }));
    const won = applyLevelWin(storage, 'p', 2);
    expect(won.progress.workshopLevel).toBe(LAST);
    expect(workshopSceneFor(resumeLevel(loadProgress(storage, 'p')))).toBe(`WorkshopL${LAST}Scene`);
  });
});

describe('entry trace (parent debug)', () => {
  it('records the hub entry and the win, and formats both with the URL', () => {
    expect(lastWorkshopEntry()).toBeNull();
    recordWorkshopEntry({ scene: 'WorkshopL4Scene', resume: 4 });
    recordWorkshopWin({ level: 2, resumeBefore: 4, resumeAfter: 4 });
    expect(lastWorkshopEntry()).toEqual({ scene: 'WorkshopL4Scene', resume: 4 });
    expect(lastWorkshopWin()).toEqual({ level: 2, resumeBefore: 4, resumeAfter: 4 });
    expect(formatEntryDebug('?e2e=1&level=2', '')).toBe('hub-entry=WorkshopL4Scene(resume 4) · last-win=L2(resume 4→4) · url=?e2e=1&level=2');
  });

  it('shows dashes when nothing happened this page session and an empty URL as "-"', () => {
    expect(formatEntryDebug('', '')).toBe('hub-entry=— · last-win=— · url=-');
  });

  it('applyLevelWin records the win with the resume level before and after', () => {
    const storage = memory();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 3 }));
    applyLevelWin(storage, 'p', 3);
    expect(lastWorkshopWin()).toEqual({ level: 3, resumeBefore: 3, resumeAfter: 4 });
  });
});

describe('a preview launch (?level=N) never moves the resume level, even when it equals it', () => {
  it('a preview win of the resume level (L2 while the resume level is 2) keeps 2 and saves nothing', () => {
    const storage = memory();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 2 }));
    const setItem = vi.spyOn(storage, 'setItem');
    const won = applyLevelWin(storage, 'p', 2, null, undefined, false);
    expect(won.progress.workshopLevel).toBe(2);
    expect(loadProgress(storage, 'p').workshopLevel).toBe(2);
    expect(setItem).not.toHaveBeenCalled();
  });

  it('chained previews (?level=2 then ?level=3) cannot walk the resume level from 2 to 4', () => {
    const storage = memory();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 2 }));
    applyLevelWin(storage, 'p', 2, null, undefined, false);
    applyLevelWin(storage, 'p', 3, null, undefined, false);
    expect(loadProgress(storage, 'p').workshopLevel).toBe(2);
  });

  it('a hub win still advances by exactly one level, and a double-fired win does not advance twice', () => {
    const storage = memory();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 2 }));
    applyLevelWin(storage, 'p', 2);
    applyLevelWin(storage, 'p', 2);
    expect(loadProgress(storage, 'p').workshopLevel).toBe(3);
  });
});

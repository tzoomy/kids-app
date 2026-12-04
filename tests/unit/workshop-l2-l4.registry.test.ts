// Workshop levels (docs/specs/workshop-l2-l4.md AC-04, data-driven since the 30-level plan): every config in
// src/content/workshop-levels is registered and validated, every level is routable, and the per-profile progression walks
// L1 -> ... -> L6, then past L6 (finished: the hub shows the end screen) until the next level config lands.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAUNCH_STOP_SCENES } from '../../src/game/launchScenes';
import { PREVIEW_LEVELS, WORKSHOP_LEVEL_SCENES, parsePreviewRoute } from '../../src/game/previewRoute';
import { validateLevelDef } from '../../src/games/mysteryEgg/workshop/engine/loadDef';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { FINISHED_SCENE, advanceAfterWin, availableWorkshopLevels, nextAvailableLevel, resumeLevel, workshopHubScene, workshopLevelScenes, workshopSceneFor } from '../../src/games/mysteryEgg/workshopLevels';
import { createProgress } from '../../src/games/mysteryEgg/progress';

describe('workshop L2-L4 registry and progression', () => {
  it('[AC-04] LEVELS holds L1-L6 (one JSON config each), each validated against the real registries', () => {
    expect(Object.keys(LEVELS).map(Number)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(LEVELS[n]?.id).toBe(n);
      expect(validateLevelDef(LEVELS[n])).toBe(LEVELS[n]);
    }
  });

  it('[AC-04] every level is routable: PREVIEW_LEVELS = the level scenes; ?level=1..6 parses to them, ?level=20 boots normally', () => {
    expect(WORKSHOP_LEVEL_SCENES).toEqual({ 1: 'WorkshopL1Scene', 2: 'WorkshopL2Scene', 3: 'WorkshopL3Scene', 4: 'WorkshopL4Scene', 5: 'WorkshopL5Scene', 6: 'WorkshopL6Scene' });
    expect(PREVIEW_LEVELS).toEqual(WORKSHOP_LEVEL_SCENES);
    for (const n of [1, 2, 3, 4, 5, 6]) expect(parsePreviewRoute(`?level=${n}`, '')).toEqual({ level: n, scene: `WorkshopL${n}Scene` });
    expect(parsePreviewRoute('?level=20', '')).toBeNull();
  });

  it('[AC-04] progression = the level configs: 1 -> 2 -> ... -> 6, a win of L6 finishes the Workshop (the hub opens the end screen)', () => {
    expect(workshopLevelScenes()).toEqual({ ...WORKSHOP_LEVEL_SCENES });
    expect(availableWorkshopLevels()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(nextAvailableLevel(1, availableWorkshopLevels())).toBe(2);
    let p = createProgress();
    for (const [won, next] of [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6]] as const) {
      p = advanceAfterWin(p, won);
      expect(p.workshopLevel, `after a win of L${won}`).toBe(next);
      expect(resumeLevel(p)).toBe(next);
      expect(workshopHubScene(p)).toBe(`WorkshopL${next}Scene`);
    }
    p = advanceAfterWin(p, 6);
    expect(p.workshopLevel).toBe(7);
    expect(workshopSceneFor(resumeLevel(p))).toBe('WorkshopL6Scene');
    expect(workshopHubScene(p)).toBe(FINISHED_SCENE);
  });

  it('[AC-04] one generic scene per level is added to the game, stopped by a launch and by goToScreen, and read by getMysteryEggInfo', () => {
    const createGame = readFileSync('src/game/createGame.ts', 'utf8');
    expect(createGame).toMatch(/game\.scene\.add\(key, new WorkshopLevelScene\(Number\(level\)\), false\)/);
    expect(createGame).toMatch(/for \(const key of Object\.values\(WORKSHOP_LEVEL_SCENES\)\) game\.scene\.stop\(key\)/);
    expect(createGame).toMatch(/getWorkshopLevelInfo\(\)/);
    for (const key of [...Object.values(WORKSHOP_LEVEL_SCENES), FINISHED_SCENE]) expect(LAUNCH_STOP_SCENES).toContain(key);
    expect(readFileSync('src/main.ts', 'utf8')).toMatch(/for \(const key of Object\.values\(WORKSHOP_LEVEL_SCENES\)\) game\?\.scene\.stop\(key\)/);
  });
});

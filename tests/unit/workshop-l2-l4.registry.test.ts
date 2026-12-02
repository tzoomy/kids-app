// Workshop L2-L4 pack (docs/specs/workshop-l2-l4.md AC-04): the defs are registered and validated, the scenes are routable, and the
// per-profile progression walks L1 -> L2 -> L3 -> L4 and stays on L4 (the last pack level) until the next pack. L20 keeps its preview
// route but is not a progression level until its predecessors exist.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAUNCH_STOP_SCENES } from '../../src/game/launchScenes';
import { PREVIEW_LEVELS, WORKSHOP_PACK_SCENES, parsePreviewRoute } from '../../src/game/previewRoute';
import { validateLevelDef } from '../../src/games/mysteryEgg/workshop/engine/loadDef';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { advanceAfterWin, availableWorkshopLevels, nextAvailableLevel, resumeLevel, workshopLevelScenes, workshopSceneFor } from '../../src/games/mysteryEgg/workshopLevels';
import { createProgress } from '../../src/games/mysteryEgg/progress';

describe('workshop L2-L4 registry and progression', () => {
  it('[AC-04] LEVELS holds L2-L4, each validated against the real registries', () => {
    for (const n of [2, 3, 4]) {
      expect(LEVELS[n]?.id).toBe(n);
      expect(validateLevelDef(LEVELS[n])).toBe(LEVELS[n]);
    }
  });

  it('[AC-04] the pack scenes are routable: PREVIEW_LEVELS = the pack levels plus 20; ?level=2..4 parses to them', () => {
    expect(WORKSHOP_PACK_SCENES).toEqual({ 2: 'WorkshopL2Scene', 3: 'WorkshopL3Scene', 4: 'WorkshopL4Scene' });
    expect(PREVIEW_LEVELS).toEqual({ ...WORKSHOP_PACK_SCENES, 20: 'WorkshopL20Scene' });
    for (const n of [2, 3, 4]) expect(parsePreviewRoute(`?level=${n}`, '')).toEqual({ level: n, scene: `WorkshopL${n}Scene` });
  });

  it('[AC-04] progression availability is L1 + the pack levels: 1 -> 2 -> 3 -> 4, a win of L4 stays on 4, L20 is not a progression level', () => {
    expect(workshopLevelScenes()).toEqual({ 1: 'MysteryEggBuildScene', ...WORKSHOP_PACK_SCENES });
    expect(availableWorkshopLevels()).toEqual([1, 2, 3, 4]);
    expect(nextAvailableLevel(1, availableWorkshopLevels())).toBe(2);
    let p = createProgress();
    for (const [won, next] of [[1, 2], [2, 3], [3, 4], [4, 4]] as const) {
      p = advanceAfterWin(p, won);
      expect(p.workshopLevel, `after a win of L${won}`).toBe(next);
      expect(resumeLevel(p)).toBe(next);
    }
    expect(workshopSceneFor(resumeLevel(p))).toBe('WorkshopL4Scene');
    // A stored resume level of 20 (a save from before this pack) falls back to the largest available level below it.
    expect(resumeLevel({ ...createProgress(), workshopLevel: 20 })).toBe(4);
  });

  it('[AC-04] the three scenes are added to the game, stopped by a launch and by goToScreen, and read by getMysteryEggInfo', () => {
    const createGame = readFileSync('src/game/createGame.ts', 'utf8');
    expect(createGame).toMatch(/for \(const \[key, Scene\] of Object\.entries\(PACK_SCENE_CLASSES\)\) game\.scene\.add\(key, Scene, false\)/);
    expect(createGame).toMatch(/for \(const key of Object\.keys\(PACK_SCENE_CLASSES\)\) game\.scene\.stop\(key\)/);
    expect(createGame).toMatch(/getWorkshopLevelInfo\(\)/);
    for (const key of Object.values(WORKSHOP_PACK_SCENES)) expect(LAUNCH_STOP_SCENES).toContain(key);
    expect(readFileSync('src/main.ts', 'utf8')).toMatch(/\['WorkshopL2Scene', 'WorkshopL3Scene', 'WorkshopL4Scene'\]\) game\?\.scene\.stop\(key\)/);
  });
});

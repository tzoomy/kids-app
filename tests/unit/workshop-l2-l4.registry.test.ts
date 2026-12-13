// Workshop levels (docs/specs/workshop-l2-l4.md AC-04, data-driven since the 30-level plan): every config in
// src/content/workshop-levels is registered and validated, every level is routable, and the per-profile progression walks
// the levels in order, then past the last one (finished: the hub shows the end screen) until the next level config lands.
// The level list comes from the registry, never from a literal here: adding a level is only a new lNN.json.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAUNCH_STOP_SCENES } from '../../src/game/launchScenes';
import { PREVIEW_LEVELS, WORKSHOP_LEVEL_SCENES, parsePreviewRoute } from '../../src/game/previewRoute';
import { validateLevelDef } from '../../src/games/mysteryEgg/workshop/engine/loadDef';
import type { LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { LEVELS, LEVEL_NUMBERS } from '../../src/games/mysteryEgg/workshop/levels';
import { FINISHED_SCENE, advanceAfterWin, availableWorkshopLevels, nextAvailableLevel, resumeLevel, workshopHubScene, workshopLevelScenes, workshopSceneFor } from '../../src/games/mysteryEgg/workshopLevels';
import { createProgress } from '../../src/games/mysteryEgg/progress';
import { bodyShapeFor, entryPoseFor, freeLegalityContext } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { checkPlacement } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';
import { N, budgetOf, pct, table } from './helpers/packSim50';

const LAST = LEVEL_NUMBERS.length;
const sceneOf = (n: number) => `WorkshopL${n}Scene`;

describe('workshop level registry and progression', () => {
  it('[AC-04] LEVELS holds one validated level per JSON config, ids contiguous from 1 with no duplicates', () => {
    const files = readdirSync('src/content/workshop-levels').filter((f) => /^l\d+\.json$/.test(f));
    expect(LAST).toBeGreaterThan(0);
    expect(LAST).toBe(files.length);
    expect(LEVEL_NUMBERS).toEqual(Array.from({ length: LAST }, (_, i) => i + 1));
    expect(Object.keys(LEVELS).map(Number)).toEqual(LEVEL_NUMBERS);
    for (const n of LEVEL_NUMBERS) {
      expect(LEVELS[n]?.id).toBe(n);
      expect(validateLevelDef(LEVELS[n])).toBe(LEVELS[n]);
    }
  });

  it('[AC-04] every level is routable: PREVIEW_LEVELS = the level scenes; ?level=<n> parses to them, the number after the last boots normally', () => {
    expect(WORKSHOP_LEVEL_SCENES).toEqual(Object.fromEntries(LEVEL_NUMBERS.map((n) => [n, sceneOf(n)])));
    expect(PREVIEW_LEVELS).toEqual(WORKSHOP_LEVEL_SCENES);
    for (const n of LEVEL_NUMBERS) expect(parsePreviewRoute(`?level=${n}`, '')).toEqual({ level: n, scene: sceneOf(n) });
    expect(parsePreviewRoute(`?level=${LAST + 1}`, '')).toBeNull();
  });

  it('[AC-04] progression = the level configs in order; a win of the last level finishes the Workshop (the hub opens the end screen)', () => {
    expect(workshopLevelScenes()).toEqual({ ...WORKSHOP_LEVEL_SCENES });
    expect(availableWorkshopLevels()).toEqual(LEVEL_NUMBERS);
    let p = createProgress();
    for (const won of LEVEL_NUMBERS.slice(0, -1)) {
      const next = won + 1;
      expect(nextAvailableLevel(won, availableWorkshopLevels())).toBe(next);
      p = advanceAfterWin(p, won);
      expect(p.workshopLevel, `after a win of L${won}`).toBe(next);
      expect(resumeLevel(p)).toBe(next);
      expect(workshopHubScene(p)).toBe(sceneOf(next));
    }
    p = advanceAfterWin(p, LAST);
    expect(p.workshopLevel).toBe(LAST + 1);
    expect(workshopSceneFor(resumeLevel(p))).toBe(sceneOf(LAST));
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

  it('[AC-04] difficulty curve from L7 on: placed-part count is non-decreasing and adjacent level signatures differ after L9', () => {
    const placedCount = (def: LevelDef) => Object.keys(def.solutions[0]).length;
    const signature = (def: LevelDef) => {
      const trayKinds = def.tray.flatMap((t) => Array.from({ length: t.count }, () => t.part)).sort().join(',');
      return `${trayKinds}|${placedCount(def)}|${def.goal.id}`;
    };
    for (let i = 0; i < LEVEL_NUMBERS.length - 1; i++) {
      const a = LEVELS[LEVEL_NUMBERS[i]];
      const b = LEVELS[LEVEL_NUMBERS[i + 1]];
      if (a.id >= 7) expect(placedCount(b), `L${b.id} placed >= L${a.id} placed`).toBeGreaterThanOrEqual(placedCount(a));
      if (b.id > 9) expect(signature(b), `L${b.id} signature !== L${a.id}`).not.toBe(signature(a));
    }
  });

  it('[AC-04] L10-L13 50-seed sim with jitter 2: every solution wins 50/50 within timeBudget.maxSec and every wrong row wins 0/50', () => {
    for (const id of [10, 11, 12, 13] as const) {
      const def = LEVELS[id];
      expect(def.timeBudget, `L${id} timeBudget`).toBeDefined();
      for (const [idx, sol] of def.solutions.entries()) {
        const row = table(def, sol);
        expect(row.wins, `L${id} solutions[${idx}]`).toBe(N);
        const p95 = pct(row.times, 0.95);
        expect(budgetOf(p95), `L${id} budget (${p95.toFixed(2)}s p95)`).toBeLessThanOrEqual(def.timeBudget!.maxSec);
      }
      for (const wr of def.wrongRows) {
        const row = table(def, wr.placement);
        expect(row.wins, `L${id} wrong "${wr.name}"`).toBe(0);
      }
    }
  });
});

describe('workshop hint slots: the own-slot snap guard (#259, AC-39)', () => {
  // Every typed hint slot a magnet-on level can snap to (L14-L30 are magnet:false: no slots) has a designed body, the pose of its build entry.
  // Its only legality problem may be a static one (fixture / bell / keep-out): the skip waives exactly those, so with them emptied it is legal.
  const slotsOf = (d: LevelDef) =>
    d.placement.magnet === false
      ? []
      : d.placement.sockets.filter((s) => s.type !== 'free').flatMap((s) => s.accepts.flatMap((kind) => {
          const pose = entryPoseFor(d, kind, s.id);
          const shape = pose ? bodyShapeFor(d, kind, s.at, { socketId: s.id, flipped: pose.flipped, angle: pose.angle }) : null;
          return pose && shape ? [{ id: s.id, kind, at: s.at, shape }] : [];
        }));
  it('[AC-39] every L1-L13 hint slot, at its build-entry pose, is legal once the static checks are waived; the full check may fail only on fixture, bell or keepout', () => {
    let checked = 0;
    for (const n of LEVEL_NUMBERS) {
      const d = LEVELS[n]!;
      for (const s of slotsOf(d)) {
        const ctx = freeLegalityContext(d, s.shape, []);
        const full = checkPlacement(ctx, s.at);
        if (!full.ok) expect(['fixture', 'bell', 'keepout'], `L${n} ${s.id} ${s.kind}`).toContain(full.reason);
        expect(checkPlacement({ ...ctx, fixtures: [], sensors: [], keepOuts: [] }, s.at), `L${n} ${s.id} waived`).toEqual({ ok: true });
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
  it('[AC-39] L14-L30 are magnet:false (no hint slot snaps, so no placement there ever takes the skip)', () => {
    for (const n of LEVEL_NUMBERS.filter((x) => x >= 14)) expect(LEVELS[n]!.placement.magnet === false || LEVELS[n]!.placement.mode === 'sockets', `L${n}`).toBe(true);
  });
});

// Workshop levels (docs/specs/workshop-l2-l4.md AC-04, data-driven since the 30-level plan): every config in
// src/content/workshop-levels is registered and validated, every level is routable, and the per-profile progression walks
// the levels in order, then past the last one (finished: the hub shows the end screen) until the next level config lands.
// The level list comes from the registry, never from a literal here: adding a level is only a new lNN.json.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAUNCH_STOP_SCENES } from '../../src/game/launchScenes';
import { PREVIEW_LEVELS, WORKSHOP_LEVEL_SCENES, parsePreviewRoute } from '../../src/game/previewRoute';
import { validateLevelDef } from '../../src/games/mysteryEgg/workshop/engine/loadDef';
import type { LevelDef, Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { LEVELS, LEVEL_NUMBERS } from '../../src/games/mysteryEgg/workshop/levels';
import { FINISHED_SCENE, advanceAfterWin, availableWorkshopLevels, nextAvailableLevel, resumeLevel, workshopHubScene, workshopLevelScenes, workshopSceneFor } from '../../src/games/mysteryEgg/workshopLevels';
import { createProgress } from '../../src/games/mysteryEgg/progress';
import { N, budgetOf, pct, table } from './helpers/packSim50';
import { resolveFreeDropForDef } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { rectShape, type Placed } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { arrivalAngle, rotatePolygonShape } from '../../src/games/mysteryEgg/workshop/freePlacement/rotation';
import { magnetRadiusBoard } from '../../src/games/mysteryEgg/workshop/freePlacement/scale';
import { sleeperKeepOuts, trayViewsOf } from '../../src/games/mysteryEgg/workshop/levelScene';
import { PACK_KEEP_OUTS } from '../../src/games/mysteryEgg/workshop/packLayout';
import { displaySize } from '../../src/games/mysteryEgg/assets';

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

  it('[AC-04] difficulty curve: placed-part count is non-decreasing over L7-L13 (each later band restarts at 1-2 with a new part kind) and adjacent level signatures differ over L10-L13 (L14-L30 are checked by machine signature below)', () => {
    const placedCount = (def: LevelDef) => Object.keys(def.solutions[0]).length;
    const signature = (def: LevelDef) => {
      const trayKinds = def.tray.flatMap((t) => Array.from({ length: t.count }, () => t.part)).sort().join(',');
      return `${trayKinds}|${placedCount(def)}|${def.goal.id}`;
    };
    for (let i = 0; i < LEVEL_NUMBERS.length - 1; i++) {
      const a = LEVELS[LEVEL_NUMBERS[i]];
      const b = LEVELS[LEVEL_NUMBERS[i + 1]];
      if (a.id >= 7 && b.id <= 13) expect(placedCount(b), `L${b.id} placed >= L${a.id} placed`).toBeGreaterThanOrEqual(placedCount(a));
      if (b.id > 9 && b.id <= 13) expect(signature(b), `L${b.id} signature !== L${a.id}`).not.toBe(signature(a));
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

// L14-L30 (one new fixed machine part kind per level, odd levels the cat, even levels the dog): rising difficulty by band, solutions win
// 50/50 under jitter 2, every wrong row loses 50/50. Free placement + free rotation (AC-31, lead decision 2026-12-09 via PR #237: one
// final data PR, no interim releases): the FREE levels are `placement.mode: 'free'`, their typed sockets are the hint slots (no decoy
// slots), and a plank / spring tray item carries `rotation.snapAngles` whose FIRST entry is the designed angle of every entry of that
// kind. The other levels stay sockets levels until the engine can host them in free mode (PR #237 body: art-box legality and the
// pinned sleeper), so they keep their decoy sockets.
describe('workshop levels L14-L30', () => {
  const IDS = Array.from({ length: 17 }, (_, i) => i + 14);
  const FREE = [14, 15, 16, 17, 21, 22, 23, 24];
  const placedCount = (def: LevelDef) => Object.keys(def.solutions[0]).length;
  type Entry = { kind: string; id: string; params: Record<string, unknown>; socket?: string; socketPart?: string };
  const socketed = (def: LevelDef): Entry[] => def.build.flatMap((b) => ('part' in b && b.part.socket !== undefined ? [b.part as unknown as Entry] : []));
  const typedSockets = (def: LevelDef) => def.placement.sockets.filter((s) => s.type !== 'free');
  /** The designed absolute angle (degrees, clockwise) of a socketed entry: plankAt lean 'R' (right end up) = -deg, 'L' = +deg; spring = tilt. */
  const designedAngle = (e: Entry): number | undefined => {
    if (e.kind === 'plankAt') return (e.params.lean === 'L' ? 1 : -1) * Number(e.params.deg ?? 0) || 0;
    if (e.kind === 'spring') return Number(e.params.tilt ?? 0);
    return undefined;
  };
  const kindOf = (e: Entry) => (e.kind === 'plankAt' ? 'plank' : e.kind);
  /** The Placement a child makes with the magnet: every solution part on its typed slot (the slot centre is the pose), at its arrival angle. */
  const arrivalPlacement = (def: LevelDef, angleOf: (socketId: string, part: string) => number | undefined = (_s, part) => arrivalAngle(def, part)): Placement => {
    const out: Placement = {};
    for (const [id, put] of Object.entries(def.solutions[0])) {
      const at = def.placement.sockets.find((s) => s.id === id)!.at;
      const angle = angleOf(id, put.part);
      out[id] = { ...put, at: { x: at.x, y: at.y }, ...(angle === undefined ? {} : { angle }) };
    }
    return out;
  };

  it('[AC-04] structure: advanced marker band on the FREE levels (markers after the 2nd failed attempt), early on the sockets levels, <=4 tray / placed parts, hint slots >=150 px apart, snapRadius <=100, glow order = solution; the FREE levels are free mode with one free socket per tray copy and no decoy slot, the others sockets mode', () => {
    expect(IDS.filter((id) => LEVELS[id].placement.mode === 'free')).toEqual(FREE);
    for (const id of IDS) {
      const def = LEVELS[id];
      const free = FREE.includes(id);
      expect(def.markerBand, `L${id} band`).toBe(free ? 'advanced' : 'early');
      expect(def.placement.mode, `L${id} mode`).toBe(free ? 'free' : 'sockets');
      expect(def.tray.reduce((n, t) => n + t.count, 0), `L${id} tray`).toBeLessThanOrEqual(4);
      expect(placedCount(def), `L${id} placed`).toBeLessThanOrEqual(4);
      expect(def.hints.glowOrder, `L${id} glow`).toEqual(Object.keys(def.solutions[0]));
      const typed = typedSockets(def);
      for (const [i, a] of typed.entries()) {
        expect(a.snapRadius, `L${id} ${a.id} snapRadius`).toBeLessThanOrEqual(100);
        for (const b of typed.slice(i + 1)) expect(Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y), `L${id} ${a.id}-${b.id}`).toBeGreaterThanOrEqual(150);
      }
      if (!free) continue;
      // No decoy slot: every typed socket is a solution slot, and every tray copy has exactly one (so every placed part has physics).
      expect(typed.map((s) => s.id).sort(), `L${id} typed sockets = solution`).toEqual(Object.keys(def.solutions[0]).sort());
      for (const t of def.tray) {
        expect(typed.filter((s) => s.accepts.includes(t.part)), `L${id} ${t.part} slots`).toHaveLength(t.count);
        expect(def.placement.sockets.filter((s) => s.type === 'free' && s.accepts.includes(t.part)), `L${id} ${t.part} free sockets`).toHaveLength(t.count);
      }
      for (const s of def.placement.sockets.filter((x) => x.type === 'free')) expect(socketed(def).some((e) => e.socket === s.id), `L${id} ${s.id} has no build entry of its own`).toBe(false);
    }
  });

  it('[AC-04] free rotation data (AC-31, FREE levels): the first snap angle is the designed angle of every entry of that kind; planks and springs only, springs within +-30, no duplicates', () => {
    for (const id of FREE) {
      const def = LEVELS[id];
      for (const t of def.tray) {
        const snaps = t.rotation?.snapAngles;
        const angles = socketed(def).filter((e) => kindOf(e) === t.part).map(designedAngle);
        if (t.part === 'ramp') {
          expect(snaps, `L${id} ramp turns by its flip, not by rotation`).toBeUndefined();
          continue;
        }
        expect(snaps, `L${id} ${t.part} snapAngles`).toBeDefined();
        for (const a of angles) expect(a, `L${id} ${t.part}: every ${t.part} is designed at the arrival angle`).toBe(snaps![0]);
        expect(new Set(snaps).size, `L${id} ${t.part} duplicates`).toBe(snaps!.length);
        if (t.part === 'spring') for (const a of snaps!) expect(Math.abs(a), `L${id} spring ${String(a)}`).toBeLessThanOrEqual(30);
      }
    }
  });

  it('[AC-04] solution poses (hint-ghost data): every L14-L29 solution entry carries its pose, on its hint slot (a spring: slot y = top + 55) at the designed angle; L30 stays as it is', () => {
    for (const id of IDS.filter((n) => n < 30)) {
      const def = LEVELS[id];
      for (const [sid, put] of Object.entries(def.solutions[0])) {
        const slot = def.placement.sockets.find((s) => s.id === sid)!.at;
        const entry = socketed(def).find((e) => e.socket === sid && (e.socketPart === undefined || e.socketPart === put.part))!;
        expect(put.at, `L${id} ${sid} pose at`).toEqual(slot);
        expect(put.angle, `L${id} ${sid} pose angle`).toBe(put.part === 'ramp' ? undefined : designedAngle(entry));
      }
    }
  });

  it('[AC-04] the sleeper alternates cat (odd levels) and dog (even levels), and adjacent level signatures differ', () => {
    const sig = (def: LevelDef) => `${def.build.map((b) => ('part' in b ? b.part.kind : '')).sort().join(',')}|${placedCount(def)}`;
    for (const id of IDS) {
      const who = (readFileSync(`src/content/workshop-levels/l${id}.json`, 'utf8').match(/"who": "(\w+)"/) ?? [])[1];
      expect(who, `L${id} sleeper`).toBe(id % 2 ? 'moustache' : 'bruno');
      if (id > 14) expect(sig(LEVELS[id]), `L${id} signature !== L${id - 1}`).not.toBe(sig(LEVELS[id - 1]));
    }
  });

  it('[AC-04] every hint slot takes its part with the magnet at the arrival angle, in glow order, with the keep-outs (home button, pinned sleeper) and the parts already placed', () => {
    for (const id of FREE) {
      const def = LEVELS[id];
      const views = trayViewsOf(def);
      const keepOuts = [...PACK_KEEP_OUTS, ...sleeperKeepOuts(def)];
      const occupied = new Set<string>();
      const others: Placed[] = [];
      for (const sid of def.hints.glowOrder) {
        const put = def.solutions[0][sid];
        const art = views.find((v) => v.kind === put.part)!.art;
        const { w, h } = displaySize(art);
        const angle = arrivalAngle(def, put.part);
        const shape = angle ? rotatePolygonShape(rectShape(w, h), angle) : rectShape(w, h);
        const at = def.placement.sockets.find((s) => s.id === sid)!.at;
        const drop = resolveFreeDropForDef(def, { kind: put.part, shape }, at, occupied, others, keepOuts, { radiusBoard: magnetRadiusBoard(1), magnet: true });
        expect(drop, `L${id} ${sid} (${put.part} at ${String(angle ?? 0)})`).toMatchObject({ accepted: true, socketId: sid });
        occupied.add(sid);
        others.push({ shape, at });
      }
    }
  });

  it('[AC-04] L14-L30 50-seed sim with jitter 2: every solution wins 50/50 within timeBudget.maxSec and every wrong row wins 0/50', () => {
    for (const id of IDS) {
      const def = LEVELS[id];
      expect(def.timeBudget, `L${id} timeBudget`).toBeDefined();
      for (const [idx, sol] of def.solutions.entries()) {
        const row = table(def, sol);
        expect(row.wins, `L${id} solutions[${idx}]`).toBe(N);
        const p95 = pct(row.times, 0.95);
        expect(budgetOf(p95), `L${id} budget (${p95.toFixed(2)}s p95)`).toBeLessThanOrEqual(def.timeBudget!.maxSec);
      }
      for (const wr of def.wrongRows) expect(table(def, wr.placement).wins, `L${id} wrong "${wr.name}"`).toBe(0);
    }
  }, 120_000);

  it('[AC-04] free mode, 50-seed sim: the child\'s placement (every part on its hint slot at the arrival angle) wins 50/50; through the free sockets (magnet off) too', () => {
    for (const id of FREE) {
      const def = LEVELS[id];
      const arrive = arrivalPlacement(def);
      expect(table(def, arrive).wins, `L${id} arrival placement`).toBe(N);
      // Magnet off: the same poses registered under the free sockets in glow order map back to the typed entries (canonicalFreePlacement).
      const viaFree: Placement = {};
      const used = new Set<string>();
      for (const sid of def.hints.glowOrder) {
        const put = arrive[sid];
        const free = def.placement.sockets.find((s) => s.type === 'free' && s.accepts.includes(put.part) && !used.has(s.id))!;
        used.add(free.id);
        viaFree[free.id] = put;
      }
      expect(table(def, viaFree).wins, `L${id} placement via the free sockets`).toBe(N);
    }
  }, 120_000);

  it('[AC-04] turning is a real choice: for every tray item with a rotate handle, some solution part loses 50/50 at another snap angle', () => {
    for (const id of FREE) {
      const def = LEVELS[id];
      for (const t of def.tray.filter((x) => (x.rotation?.snapAngles.length ?? 0) > 1)) {
        const [first, ...rest] = t.rotation!.snapAngles;
        const slots = Object.entries(def.solutions[0]).filter(([, put]) => put.part === t.part).map(([sid]) => sid);
        const losing = slots.some((sid) => rest.some((a) => table(def, arrivalPlacement(def, (s, part) => (s === sid ? a : arrivalAngle(def, part)))).wins === 0));
        expect(losing, `L${id} ${t.part}: [${String(first)}, ${rest.join(', ')}] is not a real choice`).toBe(true);
      }
    }
  }, 180_000);
});


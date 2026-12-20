// Workshop levels (docs/specs/workshop-l2-l4.md AC-04, data-driven since the 30-level plan): every config in
// src/content/workshop-levels is registered and validated, every level is routable, and the per-profile progression walks
// the levels in order, then past the last one (finished: the hub shows the end screen) until the next level config lands.
// The level list comes from the registry, never from a literal here: adding a level is only a new lNN.json.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAUNCH_STOP_SCENES } from '../../src/game/launchScenes';
import { PREVIEW_LEVELS, WORKSHOP_LEVEL_SCENES, parsePreviewRoute } from '../../src/game/previewRoute';
import { validateLevelDef } from '../../src/games/mysteryEgg/workshop/engine/loadDef';
import type { LevelDef, Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { LEVELS, LEVEL_NUMBERS } from '../../src/games/mysteryEgg/workshop/levels';
import { FINISHED_SCENE, advanceAfterWin, availableWorkshopLevels, nextAvailableLevel, resumeLevel, workshopHubScene, workshopLevelScenes, workshopSceneFor } from '../../src/games/mysteryEgg/workshopLevels';
import { createProgress } from '../../src/games/mysteryEgg/progress';
import { checkPlacement } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';
import { N, budgetOf, pct, table } from './helpers/packSim50';
import { bodyShapeFor, entryPoseFor, freeLegalityContext, freeSocketTargets, resolveFreeDropForDef } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import type { Placed } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { arrivalAngle } from '../../src/games/mysteryEgg/workshop/freePlacement/rotation';
import { magnetRadiusBoard } from '../../src/games/mysteryEgg/workshop/freePlacement/scale';
import { levelSceneConfig, sleeperKeepOuts } from '../../src/games/mysteryEgg/workshop/levelScene';
import { allAssetsManifest } from '../../src/games/mysteryEgg/assets';
import { CONTINUE_AFTER_VO_MS, CONTINUE_MIN_DELAY_MS, SUCCESS_VO_CAP_MS } from '../../src/games/mysteryEgg/successTiming';
import { VOICE_RATE_BY_SPEED } from '../../src/games/mysteryEgg/speech';
import { VO_REGISTRY } from '../../src/games/mysteryEgg/workshop/voice/voRegistry';
import { FINALE_GAP_MS, GIFT_CAP_MS, GIFT_DELAY_MS, GIFT_FLIGHT_MS, GIFT_LAND_MS, GIFT_LANDING_DEFAULT, continueAfterWinMs, giftLandingOf } from '../../src/games/mysteryEgg/workshop/finaleTiming';
import { PACK_KEEP_OUTS } from '../../src/games/mysteryEgg/workshop/packLayout';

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
// 50/50 under jitter 2, every wrong row loses 50/50. Maor's Workshop §14 decisions (2026-12-13), engine PR #258: EVERY L14-L30 level is
// `placement.mode: 'free'` with `magnet: false` (no slot snap), one free socket per tray copy, and free rotation on every part
// (`rotation: { snapAngles, free: true }`; the FIRST entry is the arrival angle). Ramps arrive at 0, turn freely and keep their tap flip.
// The typed sockets are the hint slots (glow, ghost, markers after the 2nd failed run on the advanced band).
describe('workshop levels L14-L30', () => {
  const IDS = Array.from({ length: 17 }, (_, i) => i + 14);
  const FREE = IDS;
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

  it('[AC-04] structure: every L14-L30 level is free mode with the magnet off and the advanced marker band (markers after the 2nd failed attempt), <=4 tray / placed parts, hint slots >=150 px apart, snapRadius <=100, glow order = solution, one free socket per tray copy and no decoy slot', () => {
    expect(IDS.filter((id) => LEVELS[id].placement.mode === 'free')).toEqual(FREE);
    for (const id of IDS) {
      const def = LEVELS[id];
      const free = FREE.includes(id);
      expect(def.markerBand, `L${id} band`).toBe(free ? 'advanced' : 'early');
      expect(def.placement.mode, `L${id} mode`).toBe(free ? 'free' : 'sockets');
      expect(def.placement.magnet, `L${id} magnet off`).toBe(false);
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

  it('[AC-04] free rotation data (engine AC-33): every part turns freely; ramps arrive at 0 and keep their tap flip; a plank / spring arrives at the designed angle of its first solution slot; springs within +-30, no duplicates', () => {
    for (const id of FREE) {
      const def = LEVELS[id];
      for (const t of def.tray) {
        const snaps = t.rotation?.snapAngles;
        expect(t.rotation?.free, `L${id} ${t.part} turns freely`).toBe(true);
        if (t.part === 'ramp') {
          // Free (rotation optional: every solution is written at angle 0) and still flipped by a tap.
          expect(snaps, `L${id} ramp arrives unturned`).toEqual([0]);
          expect(t.flip, `L${id} ramp keeps its tap flip`).toBe('tap');
          continue;
        }
        expect(snaps, `L${id} ${t.part} snapAngles`).toBeDefined();
        // The arrival angle is the designed angle of the kind's first solution slot, except where two slots differ and another angle
        // solves the level untouched (L19 -10: designed 0 / -30; L20 13: designed 15 / 12), checked by the default-angle sweep below.
        const [firstSlot] = Object.entries(def.solutions[0]).filter(([, put]) => put.part === t.part);
        if (firstSlot && id !== 19 && id !== 20) {
          const entry = socketed(def).find((e) => e.socket === firstSlot[0] && (e.socketPart === undefined || e.socketPart === t.part))!;
          expect(designedAngle(entry), `L${id} ${t.part}: the first solution slot is designed at the arrival angle`).toBe(snaps![0]);
        }
        expect(new Set(snaps).size, `L${id} ${t.part} duplicates`).toBe(snaps!.length);
        if (t.part === 'spring') for (const a of snaps!) expect(Math.abs(a), `L${id} spring ${String(a)}`).toBeLessThanOrEqual(30);
      }
    }
  });

  it('[AC-04] solution poses (hint-ghost data): every L14-L30 solution entry carries its pose, on its hint slot (a spring: slot y = top + 55) at the designed angle', () => {
    for (const id of IDS) {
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

  it('[AC-04] magnet off: a drop on every hint slot (its physics body at the arrival angle, the keep-outs, the parts already placed, glow order) is legal, stays exactly where it was dropped on a free socket and counts as that slot', () => {
    const refused: string[] = [];
    for (const id of FREE) {
      const def = LEVELS[id];
      const keepOuts = [...PACK_KEEP_OUTS, ...sleeperKeepOuts(def)];
      const occupied = new Set<string>();
      const others: Placed[] = [];
      const made: Placement = {};
      for (const sid of def.hints.glowOrder) {
        const put = def.solutions[0][sid];
        const at = def.placement.sockets.find((s) => s.id === sid)!.at;
        const flipped = put.variant !== undefined && def.tray.find((t) => t.part === put.part)?.variants?.[1] === put.variant;
        const shape = bodyShapeFor(def, put.part, at, { socketId: sid, flipped, angle: put.angle ?? arrivalAngle(def, put.part) })!;
        const drop = resolveFreeDropForDef(def, { kind: put.part, shape }, at, occupied, others, keepOuts, { radiusBoard: magnetRadiusBoard(1), magnet: true });
        if (!drop.accepted) {
          refused.push(`L${id} ${sid} ${put.part}`);
          continue;
        }
        expect(drop, `L${id} ${sid} (${put.part})`).toMatchObject({ accepted: true, x: at.x, y: at.y });
        const socketId = (drop as { socketId: string }).socketId;
        expect(def.placement.sockets.find((s) => s.id === socketId)?.type, `L${id} ${sid}: no snap, a free socket`).toBe('free');
        occupied.add(socketId);
        others.push({ shape, at });
        made[socketId] = { ...put, at: { x: at.x, y: at.y } };
        expect(freeSocketTargets(def, made).get(socketId), `L${id} ${sid}: the free part counts as its slot`).toBe(sid);
      }
    }
    expect(refused, 'solution poses a child cannot reach (illegal drop)').toEqual([]);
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

  it('[AC-04] free mode, 50-seed sim: the child\'s placement (every part on its hint slot at its solution pose) wins 50/50; through the free sockets (magnet off) too', () => {
    for (const id of FREE) {
      const def = LEVELS[id];
      const arrive = arrivalPlacement(def, (sid, part) => def.solutions[0][sid].angle ?? arrivalAngle(def, part));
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

  it('[AC-04] default-angle sweep (free mode): every level wins 50/50 with every part on its hint slot at its ARRIVAL angle (ramps unturned, no handle touched): turning is optional', () => {
    const lost: string[] = [];
    for (const id of FREE) if (table(LEVELS[id], arrivalPlacement(LEVELS[id])).wins !== N) lost.push(`L${id}`);
    expect(lost, 'levels that need a turn').toEqual([]);
  }, 180_000);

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

// L1-L13: the far-drop shape (engine AC-36, PR #258 contract): free mode with the magnet ON (absent), one free socket per tray copy that no
// build entry names, no rotation (ramps flip-only, planks / springs fixed). A near drop snaps to the hint slot; a far legal drop stays.
describe('workshop levels L1-L13 far-drop shape', () => {
  const IDS = Array.from({ length: 13 }, (_, i) => i + 1);
  it('[AC-04] free mode, magnet absent (on), one unnamed free socket per tray copy, no rotation; a snap on every solution slot (slot centre = body point) wins 50/50', () => {
    for (const id of IDS) {
      const def = LEVELS[id];
      expect(def.placement.mode, `L${id} mode`).toBe('free');
      expect(def.placement.magnet, `L${id} magnet on`).toBeUndefined();
      const named = new Set(def.build.flatMap((b) => ('part' in b && b.part.socket !== undefined ? [b.part.socket] : [])));
      for (const t of def.tray) {
        expect(t.rotation, `L${id} ${t.part} has no rotation`).toBeUndefined();
        const free = def.placement.sockets.filter((s) => s.type === 'free' && s.accepts.includes(t.part));
        expect(free, `L${id} ${t.part} free sockets`).toHaveLength(t.count);
        for (const s of free) expect(named.has(s.id), `L${id} ${s.id} has no build entry`).toBe(false);
      }
      const snapped: Placement = {};
      for (const [sid, put] of Object.entries(def.solutions[0])) {
        const at = def.placement.sockets.find((s) => s.id === sid)!.at;
        snapped[sid] = { ...put, at: { x: at.x, y: at.y } };
      }
      expect(table(def, snapped).wins, `L${id} snapped solution`).toBe(N);
    }
  }, 120_000);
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
  it('[AC-39] L1-L13 on the shipped data: the designed body dropped within the magnet radius of each of its typed hint slots snaps to that slot, at the slot centre (the skip applies where the body overlaps a fixture)', () => {
    let checked = 0;
    for (const n of LEVEL_NUMBERS.filter((x) => x <= 13)) {
      const d = LEVELS[n]!;
      const none = new Set<string>();
      for (const s of slotsOf(d)) {
        const pose = entryPoseFor(d, s.kind, s.id)!;
        const near = { x: s.at.x + 6, y: s.at.y - 4 };
        const shape = bodyShapeFor(d, s.kind, near, { socketId: s.id, flipped: pose.flipped, angle: pose.angle })!;
        const drop = resolveFreeDropForDef(d, { kind: s.kind, shape, pose: { flipped: pose.flipped } }, near, none, [], [...PACK_KEEP_OUTS, ...sleeperKeepOuts(d)], { radiusBoard: magnetRadiusBoard(1), magnet: true });
        expect(drop, `L${n} ${s.id} ${s.kind}`).toEqual({ accepted: true, socketId: s.id, x: s.at.x, y: s.at.y });
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
  it('[AC-39] L14-L30 are magnet:false (no hint slot snaps, so no placement there ever takes the skip)', () => {
    for (const n of LEVEL_NUMBERS.filter((x) => x >= 14)) expect(LEVELS[n]!.placement.magnet === false || LEVELS[n]!.placement.mode === 'sockets', `L${n}`).toBe(true);
  });
});

/** The real length of a shipped Opus file in seconds: the last Ogg page's granule position (48 kHz) minus the pre-skip. */
function oggSeconds(path: string): number {
  const ogg = readFileSync(path);
  const granule = Number(ogg.readBigUInt64LE(ogg.lastIndexOf('OggS') + 6));
  const preSkip = ogg.readUInt16LE(ogg.indexOf('OpusHead') + 10);
  return (granule - preSkip) / 48000;
}
/** The shipped own-language clips of a level's win lines, as the finale plays them (VoRegistry key -> manifest id -> file). */
function winClipSeconds(n: number): number[] {
  const manifest = allAssetsManifest();
  return LEVELS[n]!.vo.win.map((key) => {
    const line = VO_REGISTRY.lines.get(key);
    const slot = line?.slots[line.lang];
    expect(slot && 'assetId' in slot, `L${n} win key ${key}`).toBe(true);
    const id = (slot as { assetId: string }).assetId;
    return oggSeconds(`public/${manifest[id]!.path}`);
  });
}
const GIFT_LEVELS = [3, 6, 12, 18, 24, 30];

describe('workshop group gifts (AC-16) and Continue waiting for the landing (AC-17)', () => {
  it('[AC-16] exactly L3 (the whisk) and the last level of each group of six (L6, L12, L18, L24, L30) fly a gift: its art is in art.extras and in the merged manifest', () => {
    const manifest = allAssetsManifest();
    const withReward = LEVEL_NUMBERS.filter((n) => levelSceneConfig(LEVELS[n]!).reward !== undefined);
    expect(withReward).toEqual(GIFT_LEVELS);
    const arts = withReward.map((n) => levelSceneConfig(LEVELS[n]!).reward!.art);
    expect(arts).toEqual(['prop-whisk', 'prop-chef-hat', 'prop-glasses', 'prop-boots', 'prop-telescope', 'prop-key']);
    expect(new Set(arts).size, 'one distinct gift per level').toBe(arts.length);
    withReward.forEach((n, i) => {
      expect(LEVELS[n]!.art.extras, `L${n}`).toContain(arts[i]);
      expect(manifest[arts[i]!], `L${n} ${arts[i]}`).toBeDefined();
      expect(existsSync(`public/${manifest[arts[i]!]!.path}`), `L${n} file`).toBe(true);
    });
  });
  it("[AC-16] the L6 chef toque is the existing art/characters/chef/hat.webp copied byte for byte, drawn at its 520:360 aspect, and lands on Bip's head above his face", () => {
    const entry = allAssetsManifest()['prop-chef-hat']!;
    expect(entry.path).toBe('art/mystery-egg/prop-chef-hat.webp');
    expect(readFileSync(`public/${entry.path}`).equals(readFileSync('public/art/characters/chef/hat.webp'))).toBe(true);
    expect(entry.w! / entry.h!).toBeCloseTo(520 / 360, 2);
    // AC-14 (mystery-egg.files): the file is 2x the display size, so the manifest says 260 x 180 for the 520 x 360 file.
    expect([entry.w, entry.h]).toEqual([260, 180]);
    // Bip is 77 x 99 board px (art 140 x 180 at 0.55) with the face screen from about 23 px above his centre: the toque's lower edge stays above that.
    const land = giftLandingOf('prop-chef-hat');
    // The drawn size is what the operator approved: 64 px wide while it flies from the sleeper, 44 px wide on Bip's head.
    expect(entry.w! * land.startScale).toBeCloseTo(64, 6);
    expect(entry.w! * land.scale).toBeCloseTo(44, 6);
    const faceTop = -23;
    expect(land.dy + (entry.h! * land.scale) / 2, 'the toque lower edge is above the face').toBeLessThanOrEqual(faceTop);
    expect(Math.abs(land.dx) + (entry.w! * land.scale) / 2, 'the toque is no wider than the head').toBeLessThanOrEqual(34);
    // Every other gift keeps the whisk's landing.
    for (const art of ['prop-whisk', 'prop-glasses', 'prop-boots', 'prop-telescope', 'prop-key']) expect(giftLandingOf(art)).toEqual(GIFT_LANDING_DEFAULT);
  });
  it('[AC-17] the L6 finale (the only line is the short « Bravo ! »): real clip length and the real voice rate put Continue after the gift lands and within 2 s of the win, at every game speed', () => {
    expect(LEVELS[6]!.vo.win).toEqual(['win-bravo']);
    const clips = winClipSeconds(6);
    expect(clips[0], 'vo-fr-win-bravo is about 0.77 s').toBeGreaterThan(0.7);
    expect(clips[0]).toBeLessThan(0.9);
    expect(GIFT_LAND_MS).toBe(GIFT_DELAY_MS + GIFT_FLIGHT_MS);
    for (const [speed, rate] of Object.entries(VOICE_RATE_BY_SPEED)) {
      const voicesEnd = (clips[0]! * 1000) / rate;
      expect(voicesEnd, `${speed}: the voice alone ends before the gift lands (the bug this fixes)`).toBeLessThan(GIFT_LAND_MS);
      const shows = continueAfterWinMs(clips, rate, GIFT_LAND_MS);
      expect(shows, `${speed}: Continue waits for the landing`).toBeGreaterThanOrEqual(GIFT_LAND_MS + CONTINUE_AFTER_VO_MS);
      expect(shows, `${speed}: Continue within 2 s of the win (pacing rule)`).toBeLessThanOrEqual(2000);
    }
    // Without a gift the old timing stands: Continue shows CONTINUE_AFTER_VO_MS after the voice ends (never before the minimum delay).
    const noGift = continueAfterWinMs(clips, VOICE_RATE_BY_SPEED.normal, null);
    expect(noGift).toBeCloseTo(Math.max(CONTINUE_MIN_DELAY_MS, (clips[0]! * 1000) / VOICE_RATE_BY_SPEED.normal + CONTINUE_AFTER_VO_MS), 6);
    expect(noGift, 'the gift is what delays Continue on these levels').toBeLessThan(continueAfterWinMs(clips, VOICE_RATE_BY_SPEED.normal, GIFT_LAND_MS));
  });
  it('[AC-17] every group gift level (L6, L12, L18, L24, L30) plays only « Bravo ! » and shows Continue within 2 s; the cap is beyond the flight and below the 8 s voice cap', () => {
    for (const n of GIFT_LEVELS.filter((x) => x !== 3)) {
      expect(LEVELS[n]!.vo.win, `L${n}`).toEqual(['win-bravo']);
      expect(continueAfterWinMs(winClipSeconds(n), VOICE_RATE_BY_SPEED.normal, GIFT_LAND_MS), `L${n}`).toBeLessThanOrEqual(2000);
    }
    expect(GIFT_CAP_MS).toBeGreaterThan(GIFT_LAND_MS);
    expect(GIFT_CAP_MS + CONTINUE_AFTER_VO_MS).toBeLessThan(SUCCESS_VO_CAP_MS);
  });
  it('[AC-17] L3 is unchanged in practice: its two real win clips (« Debout ! » then « Bravo ! ») outlast the gift flight, so the whisk landing adds no wait', () => {
    const clips = winClipSeconds(3);
    expect(LEVELS[3]!.vo.win).toEqual(['l3-debout', 'win-bravo']);
    for (const rate of Object.values(VOICE_RATE_BY_SPEED)) {
      expect(continueAfterWinMs(clips, rate, GIFT_LAND_MS)).toBe(continueAfterWinMs(clips, rate, null));
      expect(clips.reduce((sum, s, i) => sum + (i > 0 ? FINALE_GAP_MS : 0) + (s * 1000) / rate, 0)).toBeGreaterThan(GIFT_LAND_MS);
    }
  });
  it('[AC-17] the scene guards: the landing promise is combined with the voices, reward only on a real landing, the stale flight is settled by restart / shutdown / the next flight, the cap and reduced motion snap the gift to Bip', () => {
    const src = readFileSync('src/games/mysteryEgg/workshop/WorkshopLevelScene.ts', 'utf8');
    expect(src).toMatch(/Promise\.all\(\[voicesDone, landed\]\)/);
    expect(src).toMatch(/showContinueAfterVoice\(done,/);
    // settleGift is called from resetLevelState, onShutdown and the start of flyReward (the idempotent resolver).
    expect(src.match(/this\.settleGift\?\.\(\)/g)?.length).toBe(3);
    // reward is set in exactly one place, inside `landed` (the tween's onComplete or a snap), guarded by alive and the run token.
    expect(src.match(/this\.reward = true/g)?.length).toBe(1);
    expect(src).toMatch(/if \(this\.alive && token === this\.runToken\) this\.reward = true;\s*settle\(\);/);
    expect(src).toMatch(/onComplete: landed,/);
    expect(src).toMatch(/isReducedMotion\(\) \|\| \(typeof document !== 'undefined' && document\.hidden\)/);
    expect(src).toMatch(/cap = setTimeout\(snap, GIFT_CAP_MS\)/);
    expect(src).toMatch(/clearTimeout\(cap\)/);
    // No queued line is added to the finale for the gift.
    expect(src).not.toMatch(/speakQueued/);
  });
});

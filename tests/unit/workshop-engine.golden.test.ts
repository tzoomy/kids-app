// Workshop engine P1 goldens: today's L20 world (recorded at fc03542, before any refactor) is the reference the engine refactor must
// reproduce. The golden JSON lives in __golden__/workshop-l20.world.json. `RECORD=1 npx vitest run tests/unit/workshop-engine.golden.test.ts`
// re-records it from the CURRENT code; without RECORD=1 this file never writes anything (CI only compares).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import type { L20Config } from '../../src/games/mysteryEgg/workshop/l20Level';
import { L20World, simulateL20, type L20Matter } from '../../src/games/mysteryEgg/workshop/l20World';
import { trajectoryFor, type TrajectoryPoint } from '../../src/games/mysteryEgg/workshop/l20Trajectory';
import { trajectoryFor as engineTrajectoryFor } from '../../src/games/mysteryEgg/workshop/engine/trajectory';
import { parseLevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { simulate } from '../../src/games/mysteryEgg/workshop/engine/simulate';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { l20Def, placementFrom } from '../../src/games/mysteryEgg/workshop/levels/l20';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';

const Matter = MatterModule as unknown as L20Matter;
const GOLDEN_PATH = resolve(__dirname, '__golden__/workshop-l20.world.json');
const SAMPLE_EVERY = 5;
const SEEDS = 50;

interface WorldRow {
  name: string;
  config: L20Config;
  seed: number | null;
  jitter: number;
  run: { result: string | null; reason: string | null; endStep: number | null };
  events: { id: string; step: number }[];
  samples?: Array<{ step: number; bodies: Record<string, [number, number, number]> }>;
}
interface Sim50Row {
  name: string;
  wins: number;
  reasons: Record<string, number>;
  times: number[];
}
interface TrajectoryRow {
  name: string;
  points: TrajectoryPoint[];
}
interface Golden {
  recordedAt: string;
  world: WorldRow[];
  sim50: Sim50Row[];
  trajectory: TrajectoryRow[];
}

const sol = (slots: number[]): L20Config => ({ ramp: 'down-right', slots, scissors: 'A' });
const SOL_1 = sol([460, 620]);
const SOL_2 = sol([500, 620]);
const NO_RAMP: L20Config = { ramp: 'none', slots: [460, 620], scissors: 'A' };
const NO_SCISSORS: L20Config = { ramp: 'down-right', slots: [460, 620], scissors: 'none' };
// The 8 WRONG rows of workshop-l20.sim50.test.ts, copied verbatim.
const WRONG: Array<[string, L20Config]> = [
  ['scissors B', { ramp: 'down-right', slots: [460, 620], scissors: 'B' }],
  ['{460,500} + A', sol([460, 500])],
  ['{580,620} + A', sol([580, 620])],
  ['{500,580} + A', sol([500, 580])],
  ['{460,580} + A', sol([460, 580])],
  ['ramp down-left + {460,620} + A', { ramp: 'down-left', slots: [460, 620], scissors: 'A' }],
  ['no ramp + {460,620} + A', NO_RAMP],
  ['no scissors', NO_SCISSORS],
];
const EMPTY: L20Config = { ramp: 'none', slots: [], scissors: 'none' };
const SOLUTIONS: Array<[string, L20Config]> = [
  ['{460,620} + A', SOL_1],
  ['{500,620} + A', SOL_2],
];
const SEEDED: Array<[string, L20Config]> = [...SOLUTIONS, ['no ramp + {460,620} + A', NO_RAMP], ['no scissors', NO_SCISSORS]];
const SIM50: Array<[string, L20Config]> = [...SOLUTIONS, ...WRONG];
const TRAJECTORY: Array<[string, L20Config]> = [...SOLUTIONS, ['scissors B', WRONG[0][1]], ['no ramp + {460,620} + A', NO_RAMP]];

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** Every non-static body label -> [x, y, angle] rounded to 0.01 (a duplicate label gets a #n suffix). */
function snapshot(world: L20World): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};
  for (const b of Matter.Composite.allBodies(world.engine.world)) {
    if (b.isStatic) continue;
    let label = b.label;
    for (let i = 2; label in out; i++) label = `${b.label}#${i}`;
    out[label] = [r2(b.position.x), r2(b.position.y), r2(b.angle)];
  }
  return out;
}

function recordSamples(name: string, config: L20Config): WorldRow {
  const world = new L20World(Matter, config);
  world.release();
  const samples: NonNullable<WorldRow['samples']> = [{ step: 0, bodies: snapshot(world) }];
  let n = 0;
  while (world.step()) {
    n++;
    if (n % SAMPLE_EVERY === 0) samples.push({ step: n, bodies: snapshot(world) });
  }
  return { name, config, seed: null, jitter: 0, run: { ...world.run }, events: world.events.map((e) => ({ ...e })), samples };
}

function recordSeeded(name: string, config: L20Config, seed: number): WorldRow {
  const out = simulateL20(Matter, config, { seed, jitter: 2 });
  return { name: `${name} seed ${seed}`, config, seed, jitter: 2, run: { ...out.run }, events: out.events.map((e) => ({ ...e })) };
}

function recordSim50(name: string, config: L20Config): Sim50Row {
  const row: Sim50Row = { name, wins: 0, reasons: {}, times: [] };
  for (let seed = 1; seed <= SEEDS; seed++) {
    const out = simulateL20(Matter, config, { seed, jitter: 2 });
    const reason = out.run.reason ?? '-';
    row.reasons[reason] = (row.reasons[reason] ?? 0) + 1;
    if (out.run.result === 'win') {
      row.wins++;
      row.times.push(out.events.find((e) => e.id === 'goal:morning')?.step ?? NaN);
    }
  }
  return row;
}

function record(): Golden {
  const world: WorldRow[] = [
    ...SOLUTIONS.map(([n, c]) => recordSamples(n, c)),
    ...WRONG.map(([n, c]) => recordSamples(n, c)),
    recordSamples('empty board', EMPTY),
  ];
  for (const [n, c] of SEEDED) for (let seed = 1; seed <= 5; seed++) world.push(recordSeeded(n, c, seed));
  return {
    recordedAt: 'fc03542',
    world,
    sim50: SIM50.map(([n, c]) => recordSim50(n, c)),
    trajectory: TRAJECTORY.map(([n, c]) => ({ name: n, points: trajectoryFor(Matter, c).map((p) => ({ ...p })) })),
  };
}

/** One row per line keeps the file diffable and small. */
function serialize(g: Golden): string {
  const rows = (xs: unknown[]): string => `[\n${xs.map((x) => JSON.stringify(x)).join(',\n')}\n]`;
  return `{\n"recordedAt": ${JSON.stringify(g.recordedAt)},\n"world": ${rows(g.world)},\n"sim50": ${rows(g.sim50)},\n"trajectory": ${rows(g.trajectory)}\n}\n`;
}

// Inert unless RECORD=1 (CI never rewrites the golden).
if (process.env.RECORD === '1') {
  mkdirSync(dirname(GOLDEN_PATH), { recursive: true });
  writeFileSync(GOLDEN_PATH, serialize(record()));
}

const golden: Golden = existsSync(GOLDEN_PATH)
  ? (JSON.parse(readFileSync(GOLDEN_PATH, 'utf8')) as Golden)
  : { recordedAt: '', world: [], sim50: [], trajectory: [] };

describe('workshop engine goldens (recorded at fc03542)', () => {
  it('[AC-03] L20World still equals the fc03542 golden', () => {
    expect(golden.recordedAt).toBe('fc03542');
    // 2 solutions + 8 wrong + empty board without jitter, then 4 configs x seeds 1-5.
    expect(golden.world.length).toBe(11 + SEEDED.length * 5);
    for (const row of golden.world) {
      const now = row.seed === null ? recordSamples(row.name, row.config) : recordSeeded(row.name.replace(/ seed \d+$/, ''), row.config, row.seed);
      expect(now.run, `${row.name} run`).toEqual(row.run);
      expect(now.events, `${row.name} events`).toEqual(row.events);
      if (!row.samples) continue;
      expect(now.samples?.length, `${row.name} sample count`).toBe(row.samples.length);
      row.samples.forEach((s, i) => {
        const got = now.samples?.[i];
        expect(got?.step, `${row.name} sample ${i} step`).toBe(s.step);
        expect(Object.keys(got?.bodies ?? {}).sort(), `${row.name} step ${s.step} bodies`).toEqual(Object.keys(s.bodies).sort());
        for (const [label, want] of Object.entries(s.bodies)) {
          const have = got?.bodies[label] ?? [NaN, NaN, NaN];
          for (let k = 0; k < 3; k++) {
            expect(Math.abs(have[k] - want[k]), `${row.name} step ${s.step} ${label}[${k}]`).toBeLessThanOrEqual(0.0101);
          }
        }
      });
    }
  });

  it('[AC-04] sim50 rows equal the fc03542 golden', () => {
    expect(golden.sim50.length).toBe(10);
    for (const row of golden.sim50) {
      const config = SIM50.find(([n]) => n === row.name)?.[1];
      expect(config, `${row.name} config`).toBeDefined();
      const now = recordSim50(row.name, config as L20Config);
      expect(now.wins, `${row.name} wins`).toBe(row.wins);
      expect(now.reasons, `${row.name} reasons`).toEqual(row.reasons);
      expect(now.times, `${row.name} win steps`).toEqual(row.times);
    }
  });

  it('[AC-11] trajectory equals the golden within 0.1 px', () => {
    expect(golden.trajectory.length).toBe(TRAJECTORY.length);
    for (const row of golden.trajectory) {
      const config = TRAJECTORY.find(([n]) => n === row.name)?.[1];
      expect(config, `${row.name} config`).toBeDefined();
      const now = trajectoryFor(Matter, config as L20Config);
      expect(now.length, `${row.name} points`).toBe(row.points.length);
      row.points.forEach((p, i) => {
        expect(Math.abs(now[i].x - p.x), `${row.name} [${i}].x`).toBeLessThanOrEqual(0.1001);
        expect(Math.abs(now[i].y - p.y), `${row.name} [${i}].y`).toBeLessThanOrEqual(0.1001);
      });
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Task 6: the def-driven WorkshopWorld built from the L20 LevelDef must reproduce the same golden rows (events, run, samples).
const EM = MatterModule as unknown as WorkshopMatter;

function engineSnapshot(world: WorkshopWorld): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};
  for (const b of EM.Composite.allBodies(world.engine.world)) {
    if (b.isStatic) continue;
    let label = b.label;
    for (let i = 2; label in out; i++) label = `${b.label}#${i}`;
    out[label] = [r2(b.position.x), r2(b.position.y), r2(b.angle)];
  }
  return out;
}

function engineRow(row: WorldRow): WorldRow {
  const opts = row.seed === null ? { jitter: 0 } : { seed: row.seed, jitter: row.jitter };
  const world = new WorkshopWorld(EM, l20Def, placementFrom(row.config), opts);
  world.release();
  const samples: NonNullable<WorldRow['samples']> = [{ step: 0, bodies: engineSnapshot(world) }];
  let n = 0;
  while (world.step()) {
    n++;
    if (n % SAMPLE_EVERY === 0) samples.push({ step: n, bodies: engineSnapshot(world) });
  }
  const { result, reason, endStep } = world.run;
  return { ...row, run: { state: world.run.state, result, reason, endStep } as WorldRow['run'], events: world.events.map((e) => ({ ...e })), samples };
}

describe('workshop engine: L20 as a LevelDef', () => {
  it('[AC-03] WorkshopWorld(l20) equals the fc03542 golden', () => {
    expect(golden.world.length).toBe(11 + SEEDED.length * 5);
    for (const row of golden.world) {
      const now = engineRow(row);
      expect(now.events, `${row.name} events`).toEqual(row.events);
      expect(now.run, `${row.name} run`).toEqual(row.run);
      if (!row.samples) continue;
      expect(now.samples?.length, `${row.name} sample count`).toBe(row.samples.length);
      row.samples.forEach((s, i) => {
        const got = now.samples?.[i];
        expect(got?.step, `${row.name} sample ${i} step`).toBe(s.step);
        expect(Object.keys(got?.bodies ?? {}).sort(), `${row.name} step ${s.step} bodies`).toEqual(Object.keys(s.bodies).sort());
        for (const [label, want] of Object.entries(s.bodies)) {
          const have = got?.bodies[label] ?? [NaN, NaN, NaN];
          for (let k = 0; k < 3; k++) {
            expect(Math.abs(have[k] - want[k]), `${row.name} step ${s.step} ${label}[${k}]`).toBeLessThanOrEqual(0.0101);
          }
        }
      });
    }
  });

  it('[AC-04] sim50 rows equal the fc03542 golden on the engine', () => {
    expect(golden.sim50.length).toBe(10);
    for (const row of golden.sim50) {
      const config = SIM50.find(([n]) => n === row.name)?.[1];
      expect(config, `${row.name} config`).toBeDefined();
      const now: Sim50Row = { name: row.name, wins: 0, reasons: {}, times: [] };
      for (let seed = 1; seed <= SEEDS; seed++) {
        const out = simulate(EM, l20Def, placementFrom(config as L20Config), { seed, jitter: 2 });
        const reason = out.run.reason ?? '-';
        now.reasons[reason] = (now.reasons[reason] ?? 0) + 1;
        if (out.run.result === 'win') {
          now.wins++;
          now.times.push(out.events.find((e) => e.id === 'goal:morning')?.step ?? NaN);
        }
      }
      expect(now.wins, `${row.name} wins`).toBe(row.wins);
      expect(now.reasons, `${row.name} reasons`).toEqual(row.reasons);
      expect(now.times, `${row.name} win steps`).toEqual(row.times);
    }
  });

  it('[AC-03] placementFrom maps R1, slot-<x> and string-A|B, omitting empty sockets', () => {
    expect(placementFrom({ ramp: 'down-left', slots: [460, 620], scissors: 'B' })).toEqual({
      R1: { part: 'ramp', variant: 'down-left' },
      'slot-460': { part: 'domino' },
      'slot-620': { part: 'domino' },
      'string-B': { part: 'scissors' },
    });
    expect(placementFrom({ ramp: 'none', slots: [], scissors: 'none' })).toEqual({});
    expect(LEVELS[20]).toBe(l20Def);
  });

  it('[AC-03] the L20 def passes the load cross-checks (sockets, solutions, wrong rows, markerBand) against its own names', () => {
    const d = l20Def;
    const deps = {
      hooks: new Set(Object.values(d.hooks)),
      voKeys: new Set([...d.vo.intro, d.vo.ear, ...d.vo.win, ...Object.values(d.vo.failByReason).flat()]),
      artIds: new Set([...d.art.bg, ...d.art.extras]),
    };
    expect(() => parseLevelDef(d, deps)).not.toThrow();
    expect(d.wrongRows.map((r) => r.name)).toEqual(WRONG.map(([n]) => n));
    expect(d.wrongRows.map((r) => r.placement)).toEqual(WRONG.map(([, c]) => placementFrom(c)));
    expect(d.solutions).toEqual(SOLUTIONS.map(([, c]) => placementFrom(c)));
  });

  it('[AC-11] engine trajectoryFor equals the golden within 0.1 px', () => {
    expect(golden.trajectory.length).toBe(TRAJECTORY.length);
    for (const row of golden.trajectory) {
      const config = TRAJECTORY.find(([n]) => n === row.name)?.[1];
      expect(config, `${row.name} config`).toBeDefined();
      const now = engineTrajectoryFor(EM, l20Def, placementFrom(config as L20Config));
      expect(now.length, `${row.name} points`).toBe(row.points.length);
      row.points.forEach((p, i) => {
        expect(Math.abs(now[i].x - p.x), `${row.name} [${i}].x`).toBeLessThanOrEqual(0.1001);
        expect(Math.abs(now[i].y - p.y), `${row.name} [${i}].y`).toBeLessThanOrEqual(0.1001);
      });
    }
  });
});

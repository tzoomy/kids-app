// Workshop engine P1 goldens: the L20 world recorded at fc03542 (before any refactor, by the old l20World.ts / l20Trajectory.ts, both
// deleted in Task 14) is the permanent reference the engine must reproduce. The golden JSON lives in __golden__/workshop-l20.world.json
// and is frozen: this file only reads it (the old recorder went with the old modules; never re-record it from the engine).
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import type { L20Config } from './fixtures/workshop-l20/l20.constants';
import type { TrajectoryPoint } from '../../src/games/mysteryEgg/workshop/engine/trajectory';
import { trajectoryFor as engineTrajectoryFor } from '../../src/games/mysteryEgg/workshop/engine/trajectory';
import { parseLevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { simulate } from '../../src/games/mysteryEgg/workshop/engine/simulate';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { l20Def, placementFrom } from './fixtures/workshop-l20/l20';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';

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
const SOLUTIONS: Array<[string, L20Config]> = [
  ['{460,620} + A', SOL_1],
  ['{500,620} + A', SOL_2],
];
const SEEDED: Array<[string, L20Config]> = [...SOLUTIONS, ['no ramp + {460,620} + A', NO_RAMP], ['no scissors', NO_SCISSORS]];
const SIM50: Array<[string, L20Config]> = [...SOLUTIONS, ...WRONG];
const TRAJECTORY: Array<[string, L20Config]> = [...SOLUTIONS, ['scissors B', WRONG[0][1]], ['no ramp + {460,620} + A', NO_RAMP]];

const r2 = (v: number): number => Math.round(v * 100) / 100;

const golden: Golden = existsSync(GOLDEN_PATH)
  ? (JSON.parse(readFileSync(GOLDEN_PATH, 'utf8')) as Golden)
  : { recordedAt: '', world: [], sim50: [], trajectory: [] };

// ---------------------------------------------------------------------------------------------------------------------------------
// The def-driven WorkshopWorld built from the L20 LevelDef must reproduce the golden rows (events, run, samples).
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

/**
 * A golden win row cut at its goal step: the events up to it, the samples before it, and the run ending there (AC-24, `run.endOnGoal`).
 * A goal rung in the step's last phase (g) ends the run inside the step that reaches `goalStep`, so the engine has no sample AT the
 * goal step; one rung in phase b of the next step does. The sample at exactly the goal step is compared when the engine has it.
 */
function goldenUntilGoal(row: WorldRow, goalStep: number, now: WorldRow): WorldRow {
  const engineHasGoalSample = now.samples?.some((s) => s.step === goalStep) ?? false;
  return {
    ...row,
    run: { ...row.run, endStep: goalStep },
    events: row.events.filter((e) => e.step <= goalStep),
    samples: row.samples?.filter((s) => s.step < goalStep || (s.step === goalStep && engineHasGoalSample)),
  };
}

describe('workshop engine: L20 as a LevelDef', () => {
  // docs/specs/workshop-l20.md AC-24: L20 ends a winning run on the goal step (`run.endOnGoal`), so the town wakes on the morning bell.
  // The physics is unchanged: a win row equals the golden up to and including the goal step (events, samples) and ends there; a fail
  // row (no goal) equals the golden in full.
  it('[AC-03] [AC-24] WorkshopWorld(l20) equals the fc03542 golden (a win row up to its goal step, where it now ends)', () => {
    expect(golden.recordedAt).toBe('fc03542');
    expect(golden.world.length).toBe(11 + SEEDED.length * 5);
    for (const row of golden.world) {
      const now = engineRow(row);
      const goal = row.events.find((e) => e.id === l20Def.goal.id);
      const want = goal ? goldenUntilGoal(row, goal.step, now) : row;
      if (goal) expect(row.run.result, `${row.name} golden result`).toBe('win');
      expect(now.events, `${row.name} events`).toEqual(want.events);
      expect(now.run, `${row.name} run`).toEqual(want.run);
      if (!want.samples) continue;
      expect(now.samples?.length, `${row.name} sample count`).toBe(want.samples.length);
      want.samples.forEach((s, i) => {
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
    // The legacy L20 def lives on as an engine fixture only; the shipped L20 (Workshop levels 17-30) is a different, data-driven level.
    expect(LEVELS[20]).not.toBe(l20Def);
  });

  it('[AC-03] the L20 def passes the schema checks (sockets, solutions, wrong rows, markerBand) and matches the golden configs', () => {
    const d = l20Def;
    // The deps are built from the def's own names, so hooks / VO keys / art ids cannot fail here: the real-registry check is in
    // tests/unit/workshop-engine.schema.test.ts ('the real L20 def').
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

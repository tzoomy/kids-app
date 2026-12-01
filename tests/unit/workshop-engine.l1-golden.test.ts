// Workshop engine P2: the L1 (Mystery Egg) board recorded from the legacy `Machine` / `simulateRun` before any migration code.
// The JSON in __golden__/workshop-l1.machine.json is frozen: this file only reads it (never re-record it from the engine).
// Row names are fixed: the engine leg of the migration (Task 4) replays the same rows by name.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { Machine, RUN_WATCHER_CONFIG, simulateRun, type MatterLib, type Offset, type SimOptions } from '../../src/games/mysteryEgg/machine';
import { PHYSICS_TIME_SCALE } from '../../src/games/mysteryEgg/physicsConfig';
import { RUN_TIMEOUT_STEPS, RunWatcher, type RunResult } from '../../src/games/mysteryEgg/run';

const Matter = MatterModule as unknown as MatterLib;
const GOLDEN_PATH = resolve(__dirname, '__golden__/workshop-l1.machine.json');
const SAMPLE_EVERY = 10;

/** `SimOptions` plus the ramp angle (clockwise degrees about the art centre; `simulateRun` has no angle option). */
type GoldenOpts = SimOptions & { angle?: number };
interface Row {
  name: string;
  opts: GoldenOpts;
  result: RunResult;
  steps: number;
  final: { x: number; y: number };
  path: Array<{ step: number; x: number; y: number }>;
}

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

/** The `simulateRun` loop on a `Machine`, plus the ramp angle and a path sample every `SAMPLE_EVERY` steps. */
function runRow(name: string, opts: GoldenOpts): Row {
  const engine = Matter.Engine.create();
  const machine = new Machine(Matter, engine, opts.ballOffset, opts.timeScale ?? PHYSICS_TIME_SCALE);
  if (opts.rampPlaced) {
    if (opts.rampAt) machine.placeRampAt(opts.rampAt, opts.angle ?? 0);
    else if (opts.angle) machine.placeRampAt(undefined, opts.angle);
    else machine.placeRamp(opts.rampOffset);
  }
  machine.launch();
  const watcher = new RunWatcher(RUN_WATCHER_CONFIG);
  let result: RunResult = { status: 'running' };
  let steps = 0;
  let last: Offset = machine.ball.position;
  const path: Row['path'] = [];
  while (result.status === 'running' && steps < RUN_TIMEOUT_STEPS + 5) {
    const s = machine.step();
    steps = s.step;
    last = { x: s.x, y: s.y };
    if (steps % SAMPLE_EVERY === 0) path.push({ step: steps, x: r3(s.x), y: r3(s.y) });
    result = watcher.update(s);
  }
  machine.dispose();
  return { name, opts, result, steps, final: { x: r3(last.x), y: r3(last.y) }, path };
}

/** The fixed row list (names are used by the engine leg). */
function rowSpecs(): Array<[string, GoldenOpts]> {
  const rows: Array<[string, GoldenOpts]> = [['no-ramp', { rampPlaced: false }]];
  for (const [dx, dy] of [[0, 0], [2, 2], [-2, 2], [2, -2], [-2, -2]]) {
    rows.push([`slot:ball(${dx},${dy})`, { rampPlaced: true, ballOffset: { x: dx, y: dy } }]);
  }
  for (let y = 380; y <= 500; y += 20) {
    for (let x = 380; x <= 520; x += 20) rows.push([`pose:${x},${y}`, { rampPlaced: true, rampAt: { x, y } }]);
  }
  for (const angle of [15, 30, 45, 90]) rows.push([`slot:angle${angle}`, { rampPlaced: true, angle }]);
  for (const timeScale of [1, 1.4]) rows.push([`slot:timeScale${timeScale}`, { rampPlaced: true, timeScale }]);
  // One row per fail reason, found by experiment (the timeout pose is off the grid: the ball keeps drifting for the full 10 s).
  rows.push(['fail:out-of-bounds', { rampPlaced: true, rampAt: { x: 380, y: 380 } }]);
  rows.push(['fail:at-rest', { rampPlaced: true, rampAt: { x: 480, y: 380 } }]);
  rows.push(['fail:timeout', { rampPlaced: true, rampAt: { x: 490, y: 430 } }]);
  // Rotated ramps near the slot (found by a 10 px scan with Machine): three wins at 15 degrees (the only snap angle that wins there), a timeout and an at-rest row.
  for (const [angle, x, y] of [[15, 440, 380], [15, 440, 400], [15, 460, 390]]) rows.push([`angle${angle}:win(${x},${y})`, { rampPlaced: true, rampAt: { x, y }, angle }]);
  rows.push(['angle30:timeout(460,480)', { rampPlaced: true, rampAt: { x: 460, y: 480 }, angle: 30 }]);
  rows.push(['angle45:at-rest(440,380)', { rampPlaced: true, rampAt: { x: 440, y: 380 }, angle: 45 }]);
  return rows;
}

function readGolden(): { rows: Row[] } {
  return JSON.parse(readFileSync(GOLDEN_PATH, 'utf8')) as { rows: Row[] };
}

describe('workshop L1 golden (Machine leg)', () => {
  it('[AC-23] Machine reproduces the frozen L1 golden', () => {
    const golden = readGolden();
    expect(golden.rows.map((r) => [r.name, r.opts])).toEqual(rowSpecs());
    for (const row of golden.rows) {
      const got = runRow(row.name, row.opts);
      expect(got.result, `${row.name} result`).toEqual(row.result);
      expect(got.steps, `${row.name} steps`).toBe(row.steps);
      expect(got.final, `${row.name} final`).toEqual(row.final);
      expect(got.path, `${row.name} path`).toEqual(row.path);
    }
  });

  it('[AC-23] the golden covers success and every fail reason, and its steps match simulateRun at angle 0', () => {
    const golden = readGolden();
    const outcomes = new Set(golden.rows.map((r) => (r.result.status === 'fail' ? r.result.reason : r.result.status)));
    expect([...outcomes].sort()).toEqual(['at-rest', 'out-of-bounds', 'success', 'timeout']);
    for (const row of golden.rows.filter((r) => r.name.startsWith('angle15:win'))) expect(row.result, row.name).toEqual({ status: 'success' });
    for (const reason of ['out-of-bounds', 'at-rest', 'timeout']) {
      expect(golden.rows.find((r) => r.name === `fail:${reason}`)?.result, reason).toEqual({ status: 'fail', reason });
    }
    for (const row of golden.rows.filter((r) => !r.opts.angle)) {
      const sim = simulateRun(Matter, row.opts);
      expect({ result: sim.result, steps: sim.steps, final: sim.final }, row.name).toEqual({ result: row.result, steps: row.steps, final: row.final });
    }
  });
});

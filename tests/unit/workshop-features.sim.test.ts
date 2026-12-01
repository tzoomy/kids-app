// Workshop features AC-07 / AC-08 / AC-09: L1 and L20 on the app's own headless worlds at every game speed (slow 0.75, normal 1,
// fast 1.5). The speed is a playback rate over the certified physics (gameSpeed.ts), so the worlds are stepped here with the
// SAME accumulator the scenes use; each run must end with the same outcome and the same step count at every speed, and the
// real-time bell time is frames / 60. Also pins why the engine timeScale is not the speed knob (1.5 loses L20's first valid set).
// Runtime: about 30 s.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { Machine, RUN_WATCHER_CONFIG, simulateRun, type MatterLib } from '../../src/games/mysteryEgg/machine';
import { RunWatcher, STEP_MS, type RunResult } from '../../src/games/mysteryEgg/run';
import { GAME_SPEEDS, frameAccumulate, maxStepsPerFrame, stepRateFor, type GameSpeed } from '../../src/games/mysteryEgg/gameSpeed';
import type { L20Config } from '../../src/games/mysteryEgg/workshop/levels/l20.constants';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { simulate } from '../../src/games/mysteryEgg/workshop/engine/simulate';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { l20Def, placementFrom } from '../../src/games/mysteryEgg/workshop/levels/l20';

const M1 = MatterModule as unknown as MatterLib;
const M20 = MatterModule as unknown as WorkshopMatter;
const FRAME_MS = 1000 / 60;
const pct = (xs: number[], p: number): number => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const report: string[] = [];

/** The scene's loop: a 60 fps frame clock feeds the accumulator at the speed's rate; returns the frames until `done`. */
function frames(speed: GameSpeed, stepOnce: () => boolean): { frames: number; steps: number } {
  const rate = stepRateFor(speed);
  let acc = 0;
  let steps = 0;
  for (let frame = 1; frame < 100000; frame++) {
    acc = frameAccumulate(acc, FRAME_MS, rate);
    for (let n = 0; acc >= STEP_MS && n < maxStepsPerFrame(rate); n++) {
      acc -= STEP_MS;
      steps++;
      if (!stepOnce()) return { frames: frame, steps };
    }
  }
  throw new Error('run never ended');
}

describe('L1 at every speed', () => {
  const OFFS: Array<[number, number]> = [];
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) OFFS.push([dx, dy]);

  function l1(speed: GameSpeed, rampPlaced: boolean, off: [number, number], ramp = 0): { result: RunResult; steps: number; frames: number } {
    const engine = M1.Engine.create();
    const machine = new Machine(M1, engine, { x: off[0], y: off[1] });
    if (rampPlaced) machine.placeRamp({ x: ramp, y: ramp });
    machine.launch();
    const watcher = new RunWatcher(RUN_WATCHER_CONFIG);
    let result: RunResult = { status: 'running' };
    const r = frames(speed, () => {
      result = watcher.update(machine.step());
      return result.status === 'running';
    });
    machine.dispose();
    return { result, steps: r.steps, frames: r.frames };
  }

  for (const speed of GAME_SPEEDS) {
    it(`[AC-07] ${speed}: the ramp in the slot wins 50/50 (25 ball offsets x 2 ramp offsets), an empty board 0/25; same steps as the headless run`, () => {
      let wins = 0;
      const secs: number[] = [];
      for (const off of OFFS) {
        for (const ramp of [0, 2]) {
          const live = l1(speed, true, off, ramp);
          const ref = simulateRun(M1, { rampPlaced: true, ballOffset: { x: off[0], y: off[1] }, rampOffset: { x: ramp, y: ramp } });
          expect(live.result, `${speed} ${off} ${ramp}`).toEqual(ref.result);
          expect(live.steps).toBe(ref.steps);
          if (live.result.status === 'success') {
            wins++;
            secs.push(live.frames / 60);
          }
        }
      }
      expect(wins).toBe(50);
      let emptyWins = 0;
      for (const off of OFFS) if (l1(speed, false, off).result.status === 'success') emptyWins++;
      expect(emptyWins).toBe(0);
      report.push(`L1 ${speed.padEnd(6)} 50/50, empty 0/25, bell median/p95 ${pct(secs, 0.5).toFixed(2)} / ${pct(secs, 0.95).toFixed(2)} s`);
    });
  }
});

describe('L20 at every speed', () => {
  const N = 50;
  const sol = (slots: number[]): L20Config => ({ ramp: 'down-right', slots, scissors: 'A' });

  function live(speed: GameSpeed, config: L20Config, seed: number): { win: boolean; goalStep: number } {
    const world = new WorkshopWorld(M20, l20Def, placementFrom(config), { seed, jitter: 2 });
    world.release();
    frames(speed, () => world.step());
    const goal = world.events.find((e) => e.id === 'goal:morning');
    return { win: world.run.result === 'win', goalStep: goal ? goal.step : NaN };
  }

  for (const speed of GAME_SPEEDS) {
    it(`[AC-08] ${speed}: both valid sets win ${N}/${N} with the headless step counts; the real-time bell time is steps / (60 x rate)`, () => {
      for (const slots of [[460, 620], [500, 620]]) {
        let wins = 0;
        const secs: number[] = [];
        for (let seed = 1; seed <= N; seed++) {
          const out = live(speed, sol(slots), seed);
          const ref = simulate(M20, l20Def, placementFrom(sol(slots)), { seed, jitter: 2 });
          expect(out.win, `${slots} seed ${seed}`).toBe(ref.run.result === 'win');
          expect(out.goalStep).toBe(ref.events.find((e) => e.id === 'goal:morning')?.step);
          if (out.win) {
            wins++;
            secs.push(out.goalStep / (60 * stepRateFor(speed)));
          }
        }
        expect(wins, `${speed} ${slots}`).toBe(N);
        report.push(`L20 ${speed.padEnd(6)} {${slots}} + A  ${wins}/${N}  bell median/p95 ${pct(secs, 0.5).toFixed(2)} / ${pct(secs, 0.95).toFixed(2)} s`);
      }
    });
  }

  const WRONG: Array<[string, L20Config]> = [
    ['scissors B', { ramp: 'down-right', slots: [460, 620], scissors: 'B' }],
    ['{460,500} + A', sol([460, 500])],
    ['{580,620} + A', sol([580, 620])],
    ['{500,580} + A', sol([500, 580])],
    ['{460,580} + A', sol([460, 580])],
    ['ramp down-left', { ramp: 'down-left', slots: [460, 620], scissors: 'A' }],
    ['no ramp', { ramp: 'none', slots: [460, 620], scissors: 'A' }],
    ['no scissors', { ramp: 'down-right', slots: [460, 620], scissors: 'none' }],
  ];
  for (const speed of GAME_SPEEDS) {
    it(`[AC-08] ${speed}: every wrong row is 0/10 (the same worlds; the official 0/50 at normal is workshop-l20.sim50)`, () => {
      for (const [name, config] of WRONG) {
        let wins = 0;
        for (let seed = 1; seed <= 10; seed++) if (live(speed, config, seed).win) wins++;
        expect(wins, `${speed} ${name}`).toBe(0);
      }
      report.push(`L20 ${speed.padEnd(6)} 8 wrong rows 0 wins`);
    });
  }
});

describe('why the speed is not the engine timeScale', () => {
  it('[AC-09] at timeScale 1.5 L20 {460,620}+A no longer wins 50/50 (49/50 measured), at 1.0 and 1.25 it does', () => {
    const wins = (ts: number): number => {
      let w = 0;
      for (let seed = 1; seed <= 50; seed++) if (simulate(M20, l20Def, placementFrom({ ramp: 'down-right', slots: [460, 620], scissors: 'A' }), { seed, jitter: 2, timeScale: ts }).run.result === 'win') w++;
      return w;
    };
    expect(wins(1.0)).toBe(50);
    expect(wins(1.25)).toBe(50);
    expect(wins(1.5)).toBeLessThan(50);
  });

  it('[AC-09] prints the per-speed table (for the spec and the PR)', () => {
    // eslint-disable-next-line no-console
    console.log(`\nper-speed results\n${report.join('\n')}`);
    expect(report.length).toBeGreaterThan(0);
  });
});

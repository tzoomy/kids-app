// Workshop features AC-06 / AC-09: the game-speed model (docs/specs/workshop-features.md). Pure TS.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import {
  FRAME_CLAMP_MS,
  MAX_STEPS_PER_FRAME,
  SPEED_STEP_RATE,
  frameAccumulate,
  maxStepsPerFrame,
  speedInfo,
  stepRateFor,
} from '../../src/games/mysteryEgg/gameSpeed';
import { PHYSICS_TIME_SCALE, applyPhysicsConfig } from '../../src/games/mysteryEgg/physicsConfig';
import { RUN_TIMEOUT_STEPS, STEP_MS } from '../../src/games/mysteryEgg/run';
// The live L20 world is the engine's WorkshopWorld: its fixed step and the L20 def's timeout.
import { STEP_MS as L20_STEP_MS, WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { l20Def, placementFrom } from '../../src/games/mysteryEgg/workshop/levels/l20';
import { GAME_SPEECH_RATE, SLIDE_SPEECH_RATE, VOICE_RATE_BY_SPEED, eggSpeechRequest, gameSpeechRate } from '../../src/games/mysteryEgg/speech';
import { L1Board, l1PlacementFor } from './helpers/l1Sim';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';

const L20_TIMEOUT_STEPS = l20Def.run.timeoutSteps;

describe('game speed: a playback rate over the certified physics', () => {
  it('[AC-06] slow 0.75, normal 1, fast 1.5; a malformed value reads as normal', () => {
    expect(SPEED_STEP_RATE).toEqual({ slow: 0.75, normal: 1, fast: 1.5 });
    expect(stepRateFor('slow')).toBe(0.75);
    expect(stepRateFor('fast')).toBe(1.5);
    expect(stepRateFor(undefined)).toBe(1);
    expect(stepRateFor('turbo')).toBe(1);
  });

  it('[AC-06] the engine timeScale stays the certified 1.25 at every speed (the speed never changes the physics)', () => {
    expect(PHYSICS_TIME_SCALE).toBe(1.25);
    for (const speed of ['slow', 'normal', 'fast'] as const) {
      const info = speedInfo(speed);
      expect(info.timeScale, speed).toBe(1.25);
      expect(info.gameSpeed).toBe(speed);
      expect(info.stepRate).toBe(SPEED_STEP_RATE[speed]);
    }
    const Matter = MatterModule as unknown as WorkshopMatter;
    const l1 = new L1Board(l1PlacementFor({ rampPlaced: true }));
    expect(l1.ball).toBeDefined();
    expect(l1.world.engine.timing.timeScale).toBe(1.25);
    l1.dispose();
    expect(new WorkshopWorld(MatterModule as unknown as WorkshopMatter, l20Def, placementFrom({ ramp: 'down-right', slots: [460, 620], scissors: 'A' })).engine.timing.timeScale).toBe(1.25);
    const e2 = Matter.Engine.create();
    applyPhysicsConfig(e2);
    expect(e2.timing.timeScale).toBe(1.25);
  });

  it('[AC-06] frameAccumulate multiplies the clamped frame time by the rate; the per-frame step cap scales with the rate', () => {
    expect(FRAME_CLAMP_MS).toBe(100);
    expect(MAX_STEPS_PER_FRAME).toBe(6);
    expect(frameAccumulate(0, 16, 1)).toBeCloseTo(16, 9);
    expect(frameAccumulate(5, 16, 1.5)).toBeCloseTo(5 + 24, 9);
    expect(frameAccumulate(0, 16, 0.75)).toBeCloseTo(12, 9);
    expect(frameAccumulate(0, 500, 1)).toBe(100); // a stalled frame is clamped before the rate
    expect(frameAccumulate(0, 500, 1.5)).toBe(150);
    expect(maxStepsPerFrame(1)).toBe(6);
    expect(maxStepsPerFrame(1.5)).toBe(9);
    expect(maxStepsPerFrame(0.75)).toBe(5);
  });

  it('[AC-06] steps per real second = 60 x rate over a long run (the accumulator keeps the remainder)', () => {
    for (const speed of ['slow', 'normal', 'fast'] as const) {
      const rate = stepRateFor(speed);
      let acc = 0;
      let steps = 0;
      for (let frame = 0; frame < 600; frame++) { // 10 s at 60 fps
        acc = frameAccumulate(acc, 1000 / 60, rate);
        let n = 0;
        while (acc >= STEP_MS && n < maxStepsPerFrame(rate)) { acc -= STEP_MS; steps++; n++; }
      }
      expect(Math.abs(steps - 600 * rate), speed).toBeLessThanOrEqual(1);
    }
  });

  it('[AC-06] the run timeouts are in steps, so their real length scales with the rate (L20 16 s -> 21.3 s slow, 10.7 s fast; L1 10 s)', () => {
    expect(L20_STEP_MS).toBeCloseTo(STEP_MS, 9);
    const real = (steps: number, rate: number): number => steps / (60 * rate);
    expect(real(L20_TIMEOUT_STEPS, 1)).toBeCloseTo(16, 6);
    expect(real(L20_TIMEOUT_STEPS, 0.75)).toBeCloseTo(21.333, 2);
    expect(real(L20_TIMEOUT_STEPS, 1.5)).toBeCloseTo(10.667, 2);
    expect(real(RUN_TIMEOUT_STEPS, 1)).toBe(10);
  });
});

describe('the voice rate follows the game speed through ONE table (confirmed by the team lead)', () => {
  it('[AC-09] VOICE_RATE_BY_SPEED: slow 1.0, normal 1.2, fast 1.2; a malformed speed reads as normal', () => {
    expect(VOICE_RATE_BY_SPEED).toEqual({ slow: 1.0, normal: 1.2, fast: 1.2 });
    expect(VOICE_RATE_BY_SPEED.normal).toBe(GAME_SPEECH_RATE);
    expect(gameSpeechRate('slow')).toBe(1.0);
    expect(gameSpeechRate('normal')).toBe(1.2);
    expect(gameSpeechRate('fast')).toBe(1.2);
    expect(gameSpeechRate(undefined)).toBe(1.2);
    expect(gameSpeechRate('turbo')).toBe(1.2);
  });

  it('[AC-09] in-game requests carry the table rate of the speed (omitted speed = normal = today\'s 1.2); slide requests stay 1.0 at every speed', () => {
    expect(eggSpeechRequest('vo-he-robot-help-1', 'game')?.rate).toBe(1.2);
    expect(eggSpeechRequest('vo-he-robot-help-1', 'game', 'slow')?.rate).toBe(1.0);
    expect(eggSpeechRequest('vo-he-robot-help-1', 'game', 'normal')?.rate).toBe(1.2);
    expect(eggSpeechRequest('vo-he-robot-help-1', 'game', 'fast')?.rate).toBe(1.2);
    for (const speed of ['slow', 'normal', 'fast'] as const) expect(eggSpeechRequest('vo-shell-intro-1-hero', 'slide', speed)?.rate ?? 1).toBe(SLIDE_SPEECH_RATE);
  });

  it('[AC-09] the table is the only speed-dependent voice rule: the voice provider never reads the speed, and the game speed module never touches the voice rate', () => {
    expect(readFileSync('src/games/mysteryEgg/voiceProvider.ts', 'utf8')).not.toMatch(/gameSpeed|stepRate|VOICE_RATE_BY_SPEED/);
    expect(readFileSync('src/games/mysteryEgg/gameSpeed.ts', 'utf8')).not.toMatch(/playbackRate|VOICE_RATE/);
    // both scenes pass the speed they read at level start (the Workshop's speak() lives in the generic WorkshopScene since Task 13b)
    for (const f of ['src/games/mysteryEgg/MysteryEggBuildScene.ts', 'src/games/mysteryEgg/workshop/WorkshopScene.ts']) {
      expect(readFileSync(f, 'utf8'), f).toMatch(/eggSpeechRequest\(lineId, 'game', this\.speed\.gameSpeed\)/);
    }
  });
});

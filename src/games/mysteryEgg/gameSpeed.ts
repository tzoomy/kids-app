// Workshop game speed (the parent's slow / normal / fast choice): a PLAYBACK RATE over the certified physics. Pure TS, no Phaser.
// Spec: docs/specs/workshop-features.md (AC-05, AC-06, AC-09).
//
// The scenes step Matter at a fixed 1/60 s from an accumulator. The speed multiplies the real time that is fed to the accumulator,
// so a run takes the same number of steps (and has the same outcome) at every speed; only the wall-clock changes. The engine
// `timeScale` is NOT touched: raising it above 1.25 loses L20 (49/50) and, in the design sim, L8 and L17 (see the spec's sweep).
// The voice pace follows the speed through its own one-line table in speech.ts (confirmed by the team lead 2026-11-30); cosmetic tweens run in real time.
import { DEFAULT_GAME_SPEED, GAME_SPEEDS, gameSpeedOf, isGameSpeed, type GameSpeed } from '../../core/storage/schema';
import { PHYSICS_TIME_SCALE } from './physicsConfig';

export { DEFAULT_GAME_SPEED, GAME_SPEEDS, gameSpeedOf, isGameSpeed };
export type { GameSpeed };

/** Fixed steps per real second, relative to normal (60 per second). */
export const SPEED_STEP_RATE: Record<GameSpeed, number> = { slow: 0.75, normal: 1, fast: 1.5 };

/** A frame longer than this (a stalled tab) is clamped before the rate is applied. */
export const FRAME_CLAMP_MS = 100;
/** The per-frame cap of fixed steps at the normal rate; it scales with the rate (`maxStepsPerFrame`). */
export const MAX_STEPS_PER_FRAME = 6;

/** The rate of a stored speed; anything that is not one of the three choices reads as normal. */
export function stepRateFor(speed: unknown): number {
  return SPEED_STEP_RATE[isGameSpeed(speed) ? speed : DEFAULT_GAME_SPEED];
}

/** What the read hook reports: the setting, its rate and the (unchanged) engine timeScale. */
export interface SpeedInfo {
  gameSpeed: GameSpeed;
  stepRate: number;
  timeScale: number;
}
export function speedInfo(speed: unknown): SpeedInfo {
  const gameSpeed = isGameSpeed(speed) ? speed : DEFAULT_GAME_SPEED;
  return { gameSpeed, stepRate: SPEED_STEP_RATE[gameSpeed], timeScale: PHYSICS_TIME_SCALE };
}

/** The accumulator after a frame of `deltaMs` real time at `rate` (the frame is clamped first). */
export function frameAccumulate(accumulatorMs: number, deltaMs: number, rate: number): number {
  return accumulatorMs + Math.min(deltaMs, FRAME_CLAMP_MS) * rate;
}

/** How many fixed steps one frame may run at `rate`. */
export function maxStepsPerFrame(rate: number): number {
  return Math.ceil(MAX_STEPS_PER_FRAME * rate);
}

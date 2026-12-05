// Workshop L20 failure feedback and hint ladder as the `l20-fail-plan` hook (v4 §1.8). Pure TS, no Phaser. Spec: docs/specs/workshop-l20.md (AC-07, AC-09).
// No buzzer, no "wrong" sound, ever: a failed run is told through the sleepers, the capybara mime and Bip's hint voice. The yawn sfx is
// muted (tablet feedback: it sounds like a horse neigh); no substitute until the owner picks one.
// The ladder maths (rungFor, next-needed) is the shared engine/hints.ts; this module is the L20 voice and feedback plan on top of it.
import { lookup, register } from '../../../../src/games/mysteryEgg/workshop/engine/hooks/registry';
import type { FailPlanHook, WinFinaleHook } from '../../../../src/games/mysteryEgg/workshop/engine/hooks/sceneHooks';
import { nextNeeded as engineNextNeeded, partsFromPlacement, rungFor, RUNG_BIP, RUNG_GHOST, RUNG_TRAJECTORY, type NextNeeded as EngineNextNeeded, type PartState } from '../../../../src/games/mysteryEgg/workshop/engine/hints';
import type { EggSfx } from '../../../../src/games/mysteryEgg/eggSound';
import { SLEEPERS, type L20Config, type L20PartKind, type SleeperId } from './l20.constants';
import { l20Def, placementFrom } from './l20';

export type { PartState };

/** A tap on Bip (the robot): the goal hint (never the solution), any time. */
export const GOAL_LINE = 'vo-he-ws-l20-goal';

/** Which friends each bell wakes (cosmetic). Only Coco's small bell rings mid-chain: its friends stir and, if the chain then fails, fall back asleep. */
export const BELL_FRIENDS: Record<'coco' | 'morning', readonly SleeperId[]> = {
  coco: ['moustache', 'bruno', 'cocopom'],
  morning: ['pip', 'grandpere', 'plume'],
};

export interface FailInput {
  /** Failed runs so far, counting this one (1 = the first failure). */
  failedRuns: number;
  /** Failures so far where the small bell had stirred its friends, counting this one (0 when this failure is not one). */
  oneBellFails: number;
  /** Coco's small bell rang (by a domino) before the failure: the friends stirred and must fall back asleep. */
  cocoRang: boolean;
  reason: string;
  /** The domino row stopped: dominoes tipped but the chain never reached Coco's bell. */
  dominoRowStopped: boolean;
  config: L20Config;
  /** Where every tray part is right now (the ghost and Bip need it); defaults to the parts the config implies. */
  parts?: readonly PartState[];
}

/** The next part that is wrong or missing: where it should go, how it should sit, and where it is now (null = the tray). */
export interface NextNeeded {
  partId: string;
  kind: L20PartKind;
  socketId: string;
  orientation: 'down-right' | 'down-left' | 'upright';
  fromSocketId: string | null;
}

/** The engine's next-needed answer in the scene's L20 shape: the ramp's variant is its orientation, every other part sits upright. */
export function toL20(n: EngineNextNeeded | null): NextNeeded | null {
  if (!n) return null;
  return { partId: n.partId, kind: n.kind as L20PartKind, socketId: n.socketId, orientation: n.variant === 'down-right' || n.variant === 'down-left' ? n.variant : 'upright', fromSocketId: n.fromSocketId };
}

export interface FailFeedback {
  kind: 'one-bell' | 'no-bell';
  sleepersFallAsleep: SleeperId[];
  capybara: 'ring' | 'facepalm';
  /** The fail sound; none for now (the yawn was muted, the owner picks a replacement). */
  sfx: EggSfx | null;
  voice: 'vo-fr-ws-l20-one-bell' | 'vo-fr-presque' | null;
}

export interface Hint {
  lineId: string;
  /** Socket that glows (rung 3), or null. */
  glow: string | null;
}

export interface FailPlan {
  feedback: FailFeedback;
  hint: Hint | null;
  /** After 3 failed runs Bip says to breathe (once, on the 3rd). */
  breathe: boolean;
  /** The ladder step reached: the failed-run count, up to 6 (3 glow, 4 trajectory, 5 ghost, 6 Bip places one part). */
  rung: number;
  /** From the 4th failure on: the dotted trajectory of the current setup is on (it stays on with the ghost and Bip). */
  trajectory: boolean;
  /** The 4th failure speaks no new line: a beep marks the new dots (the "Regarde ici !" line is kept for the ghost, never twice in a row). */
  trajectorySfx: 'sfx-robot-beep-1' | null;
  /** Step 5: a ghost of the next needed part, pulsing in its socket until it is placed. */
  ghost: NextNeeded | null;
  /** Step 6: the ONE part Bip places itself (the next needed one). */
  bip: NextNeeded | null;
  bipSfx: 'sfx-robot-beep-1' | null;
  /** Voice lines to play in this order (one at a time; the next Play cuts them). */
  voices: string[];
}

/** The first thing missing from a solution, as a glowing socket with its hint line; null when the setup is a valid one. */
function glowTarget(config: L20Config): Hint | null {
  if (config.ramp !== 'down-right') return { lineId: 'vo-he-robot-help-2', glow: 'R1' };
  if (config.scissors !== 'A') return { lineId: WHICH_STRING_LINE, glow: 'string-A' };
  const has = (x: number): boolean => config.slots.includes(x);
  if (!has(460) && !has(500)) return { lineId: 'vo-he-ws-dominoes-gap', glow: 'slot-460' };
  if (!has(620)) return { lineId: 'vo-he-ws-dominoes-gap', glow: 'slot-620' };
  return null;
}

const WHICH_STRING_LINE = 'vo-he-ws-scissors-which';
const GOAL: Hint = { lineId: GOAL_LINE, glow: null };

function pickHint(n: number, input: FailInput): Hint | null {
  // The lever tripped but there is no goal: the cord pulled an empty hook or the wrong string -> "which string".
  const leverTripped = input.reason === 'empty-hook' || input.reason === 'wrong-string' || input.reason === 'no-goal';
  if (n >= 3) return glowTarget(input.config) ?? GOAL;
  if (n === 2) return GOAL;
  if (leverTripped) return { lineId: WHICH_STRING_LINE, glow: null };
  if (input.dominoRowStopped) return { lineId: 'vo-he-ws-dominoes-gap', glow: null };
  return null;
}

/** Everything a failed run shows and says. */
export function planFailure(input: FailInput): FailPlan {
  const feedback: FailFeedback = input.cocoRang
    ? {
        kind: 'one-bell',
        sleepersFallAsleep: [...BELL_FRIENDS.coco],
        capybara: 'ring',
        sfx: null,
        voice: input.oneBellFails % 2 === 1 ? 'vo-fr-ws-l20-one-bell' : 'vo-fr-presque',
      }
    : { kind: 'no-bell', sleepersFallAsleep: [], capybara: 'facepalm', sfx: null, voice: null };
  const hint = pickHint(input.failedRuns, input);
  const breathe = input.failedRuns === 3;
  const rung = rungFor(input.failedRuns);
  const needed = rung >= RUNG_GHOST ? toL20(engineNextNeeded(l20Def, input.parts ?? partsFromPlacement(l20Def, placementFrom(input.config)))) : null;
  const ghost = rung === RUNG_GHOST ? needed : null;
  const bip = rung >= RUNG_BIP ? needed : null;
  const trajectory = rung >= RUNG_TRAJECTORY;
  const voices: string[] = [];
  const push = (id: string | null | undefined): void => {
    if (id && !voices.includes(id)) voices.push(id);
  };
  // "Which string" starts at the fail beat (the feedback window is only 2.8 s and the next Play cuts the voice): it goes first and the
  // one-bell / presque line follows it. Every other hint keeps the failure line first.
  if (hint?.lineId === WHICH_STRING_LINE && rung < RUNG_TRAJECTORY) push(hint.lineId);
  // The 3rd failure drops the one-bell line (team-lead call): which / hint, then Bip's breathe, about 11 s in all. Presque stays.
  if (!(input.failedRuns === 3 && feedback.voice === 'vo-fr-ws-l20-one-bell')) push(feedback.voice);
  if (breathe) push('vo-he-robot-breathe');
  // The ghost and Bip speak their own line; the trajectory step only beeps; the glowing-socket line is spoken on the 3rd failure
  // only (the glow itself stays on until the part is placed).
  if (rung >= RUNG_TRAJECTORY) push(ghost ? RUNG_GHOST_LINE : bip ? RUNG_BIP_LINE : null);
  else push(hint?.lineId);
  return {
    feedback,
    hint,
    breathe,
    rung,
    trajectory,
    trajectorySfx: rung === RUNG_TRAJECTORY ? 'sfx-robot-beep-1' : null,
    ghost,
    bip,
    bipSfx: bip ? 'sfx-robot-beep-1' : null,
    voices,
  };
}

/** Step 5 (ghost): the shared Hebrew "look here" (`hint-look-he`, as in L2-L4; docs/specs/workshop-l20.md AC-26). */
export const RUNG_GHOST_LINE = 'vo-he-hint-look';
export const RUNG_BIP_LINE = 'vo-fr-robot-aide';

/** The hook module the L20 def names (`hooks.failPlan`). */
export const l20FailPlan: FailPlanHook<FailInput, FailPlan> = { planFailure };

/** The sounds of the finale and how long each file plays (ms, the Ogg duration rounded up; pinned by tests/unit/workshop-l20.finale.test.ts). */
export type FinaleSfx = 'sfx-ws-bell-morning' | 'sfx-ws-town-wake' | 'sfx-pop' | 'sfx-success';

/**
 * The L20 finale's script (`hooks.onWin`; WorkshopL20Scene.playFinale draws it; docs/specs/workshop-l20.md AC-24/AC-25). The run ends on
 * the morning-bell step, so t = 0 is the bell: the town wakes 150 ms apart (a 150 ms pop each), the town-wake sound and the confetti pop
 * start at once, the nest glows at 600 ms, the egg piece flies at 300 ms and lands 1.1 s later with `sfx-success`, the capybara cheers for
 * 1.8 s. The voice (the manifest ids of def.vo.win: the chorus, then ONE bravo) starts only once every one of those sounds has ended.
 */
export interface L20WinFinale extends WinFinaleHook {
  wakeStaggerMs: number;
  wakePopMs: number;
  glowNestAtMs: number;
  eggPieceAtMs: number;
  eggFlightMs: number;
  cheerMs: number;
  sfxMs: Record<FinaleSfx, number>;
}
export const l20WinFinale: L20WinFinale = {
  voices: ['vo-fr-ws-l20-bonjour', 'vo-fr-win-bravo'],
  voiceGapMs: 300,
  wakeStaggerMs: 150,
  wakePopMs: 150,
  glowNestAtMs: 600,
  eggPieceAtMs: 300,
  eggFlightMs: 1100,
  cheerMs: 1800,
  sfxMs: { 'sfx-ws-bell-morning': 1925, 'sfx-ws-town-wake': 2374, 'sfx-pop': 150, 'sfx-success': 1600 },
};

export interface FinaleTimeline {
  /** When each friend (SLEEPERS order) starts waking, ms after the bell. */
  wakeAtMs: readonly number[];
  /** Every friend shows awake by then (the last start + its pop). */
  awakeByMs: number;
  eggPiece: { flyAtMs: number; landAtMs: number };
  /** Every finale sound: the morning bell (rung by the world at t = 0), the town wake, the confetti pop, the success when the piece lands. */
  sfx: ReadonlyArray<{ id: FinaleSfx; atMs: number; ms: number }>;
  /** The first voice line: every sound above has ended, plus the voice gap. */
  voiceStartMs: number;
}

/** The finale's schedule (pure): t = 0 is the morning bell (the winning run ends on that step). */
export function finaleTimeline(f: L20WinFinale, sleepers = SLEEPERS.length): FinaleTimeline {
  const wakeAtMs = Array.from({ length: sleepers }, (_, i) => i * f.wakeStaggerMs);
  const landAtMs = f.eggPieceAtMs + f.eggFlightMs;
  const sfx: FinaleTimeline['sfx'] = [
    { id: 'sfx-ws-bell-morning', atMs: 0, ms: f.sfxMs['sfx-ws-bell-morning'] },
    { id: 'sfx-ws-town-wake', atMs: 0, ms: f.sfxMs['sfx-ws-town-wake'] },
    { id: 'sfx-pop', atMs: 0, ms: f.sfxMs['sfx-pop'] },
    { id: 'sfx-success', atMs: landAtMs, ms: f.sfxMs['sfx-success'] },
  ];
  return {
    wakeAtMs,
    awakeByMs: Math.max(...wakeAtMs) + f.wakePopMs,
    eggPiece: { flyAtMs: f.eggPieceAtMs, landAtMs },
    sfx,
    voiceStartMs: Math.max(...sfx.map((s) => s.atMs + s.ms)) + f.voiceGapMs,
  };
}

/** The `l20-info` read-hook adapter's fixed parts (`hooks.info`; WorkshopL20Scene.getWorkshopL20Info assembles the snapshot). */
export const l20Info = {
  scene: 'WorkshopL20Scene',
  level: 20,
  /** The `rects` key of each tray part. */
  partTargets: { ramp: 'partRamp', domino1: 'partDomino1', domino2: 'partDomino2', scissors: 'partScissors' },
} as const;
export type L20InfoHook = typeof l20Info;

// Registered on import; a second evaluation of this module (a duplicate import path) must not throw on the registry's re-register guard.
if (lookup('l20-fail-plan') === undefined) register('l20-fail-plan', l20FailPlan);
if (lookup('l20-win-finale') === undefined) register('l20-win-finale', l20WinFinale);
if (lookup('l20-info') === undefined) register('l20-info', l20Info);

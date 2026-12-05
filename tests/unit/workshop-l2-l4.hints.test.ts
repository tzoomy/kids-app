// Workshop L2-L4 pack hint ladder (docs/specs/workshop-l2-l4.md AC-08): `pack-fail-plan`. 1st failure: the level's hint line, no glow;
// 2nd and later: the solution socket glows and a ghost of the solution part (in its facing) pulses there, with « Regarde ici ! » (French since 2026-12-05); the 3rd
// adds Bip's breathe once. Never a trajectory, never a Bip placement. The Bip tap ladder (def.vo.help, then def.vo.ear) is the base scene's, checked by source.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lookup } from '../../src/games/mysteryEgg/workshop/engine/hooks/registry';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { packFailInputFor, planPackFailure, type PackFailInput } from '../../src/games/mysteryEgg/workshop/levels/pack.hooks';
import type { PartState } from '../../src/games/mysteryEgg/workshop/engine/hints';
import type { LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';

const HINT: Record<number, string> = { 2: 'vo-fr-ws-l02-hint', 3: 'vo-fr-ws-l03-hint', 4: 'vo-fr-ws-l04-hint' };
const TRAY: Record<number, PartState[]> = {
  2: [{ id: 'ramp1', kind: 'ramp', socketId: null, variant: 'down-right' }, { id: 'ramp2', kind: 'ramp', socketId: 'S1', variant: 'down-left' }],
  3: [{ id: 'ramp', kind: 'ramp', socketId: 'A', variant: 'down-left' }],
  4: [{ id: 'plank', kind: 'plank', socketId: 'P2' }, { id: 'ramp', kind: 'ramp', socketId: null, variant: 'down-left' }],
};
const GHOST: Record<number, { partId: string; socketId: string; orientation: string }> = {
  2: { partId: 'ramp1', socketId: 'S1', orientation: 'down-right' }, // the ↘ copy (L2 ramps never flip), not the ↙ one already in S1
  3: { partId: 'ramp', socketId: 'A', orientation: 'down-right' }, // the same ramp, flipped
  4: { partId: 'plank', socketId: 'P1', orientation: 'upright' },
};
const input = (level: number, failedRuns: number): PackFailInput => packFailInputFor(LEVELS[level], { failedRuns, reason: 'no-goal', parts: TRAY[level] });

describe('workshop L2-L4 pack hint ladder', () => {
  it('[AC-08] the three defs name pack-fail-plan, and it is registered', () => {
    for (const n of [2, 3, 4]) expect(LEVELS[n].hooks?.failPlan).toBe('pack-fail-plan');
    expect(lookup('pack-fail-plan')).toBeDefined();
  });

  for (const n of [2, 3, 4]) {
    it(`[AC-08] L${String(n)}: 1st failure = the hint line only (rung 1, no glow, no ghost)`, () => {
      const plan = planPackFailure(input(n, 1));
      expect(plan.rung).toBe(1);
      expect(plan.hint).toEqual({ lineId: HINT[n], glow: null });
      expect(plan.ghost).toBeNull();
      expect(plan.voices).toEqual([HINT[n]]);
    });

    it(`[AC-08] L${String(n)}: 2nd failure = glow + ghost of the solution part in its socket and facing, « Regarde ici ! » (rung 2)`, () => {
      const plan = planPackFailure(input(n, 2));
      expect(plan.rung).toBe(2);
      expect(plan.hint).toEqual({ lineId: 'vo-fr-robot-regarde', glow: GHOST[n].socketId });
      expect(plan.ghost).toEqual(GHOST[n]);
      expect(plan.voices).toEqual(['vo-fr-robot-regarde']);
    });

    it(`[AC-08] L${String(n)}: 3rd failure adds the breathe line once; the 4th and 5th keep the glow and ghost without it`, () => {
      expect(planPackFailure(input(n, 3)).voices).toEqual(['vo-fr-robot-regarde', 'vo-fr-hint-breathe']);
      for (const f of [4, 5, 9]) {
        const plan = planPackFailure(input(n, f));
        expect(plan.rung).toBe(2);
        expect(plan.ghost).toEqual(GHOST[n]);
        expect(plan.voices).toEqual(['vo-fr-robot-regarde']);
      }
    });

    it(`[AC-08] L${String(n)}: never a trajectory, never a Bip placement, no buzzer`, () => {
      for (let f = 1; f <= 8; f++) {
        const plan = planPackFailure(input(n, f));
        expect(plan.trajectory).toBe(false);
        expect(plan.trajectorySfx).toBeNull();
        expect(plan.bip).toBeNull();
        expect(plan.bipSfx).toBeNull();
        expect(plan.feedback.sfx).toBeNull();
      }
    });
  }

  it('[AC-08] once the solution part sits right, the 2nd+ failure has no ghost (only the look line and the glow)', () => {
    const plan = planPackFailure(packFailInputFor(LEVELS[2], { failedRuns: 2, reason: 'no-goal', parts: [{ id: 'ramp1', kind: 'ramp', socketId: 'S1', variant: 'down-right' }, { id: 'ramp2', kind: 'ramp', socketId: null, variant: 'down-left' }] }));
    expect(plan.ghost).toBeNull();
    expect(plan.hint).toEqual({ lineId: 'vo-fr-robot-regarde', glow: 'S1' });
  });

  it('[AC-08] a tap on Bip plays two French help lines (def.vo.help), then the Hebrew hint (def.vo.ear), through the base scene', () => {
    const HELP: Record<number, string[]> = { 2: ['l2-help', 'help-slot'], 3: ['l3-help', 'l3-help-2'], 4: ['l4-help', 'l4-help-2'] };
    for (const n of [2, 3, 4]) {
      expect(LEVELS[n].vo.ear).toBe(`l${String(n)}-hint`);
      expect(LEVELS[n].vo.help).toEqual(HELP[n]);
    }
    const PATH = 'src/games/mysteryEgg/workshop/WorkshopScene.ts';
    const source = existsSync(PATH) ? readFileSync(PATH, 'utf8') : '';
    expect(source).toMatch(/protected onRobotTap\(\): void \{[\s\S]*?this\.voice\.onEar\(helpKeyFor\(this\.def\.vo, this\.robotTaps\+\+\)\)/);
  });
});

// Tablet feedback (Maor, 2026-12-02): sfx-ws-yawn sounds like a horse neigh, so no failed run plays it (pack and L20 share the base
// scene). No substitute until the owner picks one; the sleeper's stir and fall back asleep and Bip's lines stay.
describe('workshop L2-L4 fail feedback: no yawn sound', () => {
  it('[AC-08] the pack fail plan plays no sfx, on every rung', () => {
    for (const failedRuns of [1, 2, 3]) {
      expect(planPackFailure(packFailInputFor(LEVELS[2], { failedRuns, reason: 'run:at-rest', parts: [] })).feedback.sfx).toBeNull();
    }
  });

  it('[AC-08] no fail path (base scene, generic level scene, fail hooks) names sfx-ws-yawn', () => {
    const sources = ['WorkshopScene.ts', 'WorkshopLevelScene.ts', 'levels/pack.hooks.ts', 'levels/full6.hooks.ts'];
    expect(sources).toContain('levels/full6.hooks.ts');
    for (const f of sources) expect(readFileSync(`src/games/mysteryEgg/workshop/${f}`, 'utf8'), f).not.toMatch(/sfx-ws-yawn/);
  });
});

// Engine gap "short ladder hints only the first socket" (curve.md): the glow + ghost point at the NEXT needed socket across every
// glowOrder entry, from the parts of this failure, so a two-part chain (Band 2) hints the second part once the first sits right.
describe('workshop pack hint ladder: the next needed socket (multi-part levels)', () => {
  const sock = (id: string, type: 'ramp' | 'plank', x: number) => ({ id, type, at: { x, y: 400 }, accepts: [type], snapRadius: 60 });
  const twoPart: LevelDef = {
    ...LEVELS[4],
    placement: { mode: 'sockets', sockets: [sock('R2', 'ramp', 200), sock('R1', 'ramp', 300), sock('P1', 'plank', 500)] },
    tray: [{ part: 'ramp', count: 1, variants: ['down-right', 'down-left'], flip: 'tap' }, { part: 'plank', count: 1, flip: 'none' }],
    solutions: [{ R1: { part: 'ramp', variant: 'down-right' }, P1: { part: 'plank' } }],
    // R2 is a hint socket no solution fills: glowOrder[0] without a solution no longer throws while a later entry has one.
    hints: { ladder: 'short-2', glowOrder: ['R2', 'R1', 'P1'] },
  };
  const ramp = (socketId: string | null, variant = 'down-right'): PartState => ({ id: 'ramp', kind: 'ramp', socketId, variant });
  const plank = (socketId: string | null): PartState => ({ id: 'plank', kind: 'plank', socketId });
  const plan = (parts: PartState[], failedRuns = 2) => planPackFailure(packFailInputFor(twoPart, { failedRuns, reason: 'no-goal', parts }));

  it('[AC-08] nothing placed: the first needed socket glows and ghosts its part', () => {
    const p = plan([ramp(null), plank(null)]);
    expect(p.hint).toEqual({ lineId: 'vo-fr-robot-regarde', glow: 'R1' });
    expect(p.ghost).toEqual({ partId: 'ramp', socketId: 'R1', orientation: 'down-right' });
  });

  it('[AC-08] the first part sits right: the second socket glows and ghosts the second part', () => {
    const p = plan([ramp('R1'), plank(null)]);
    expect(p.hint).toEqual({ lineId: 'vo-fr-robot-regarde', glow: 'P1' });
    expect(p.ghost).toEqual({ partId: 'plank', socketId: 'P1', orientation: 'upright' });
  });

  it('[AC-08] the target follows the current parts on every failure (a ramp turned the wrong way is hinted again)', () => {
    expect(plan([ramp('R1'), plank(null)], 3).ghost?.socketId).toBe('P1');
    expect(plan([ramp('R1', 'down-left'), plank('P1')], 4).ghost).toEqual({ partId: 'ramp', socketId: 'R1', orientation: 'down-right' });
  });

  it('[AC-08] everything right: no ghost; the glow names the first hinted socket (the scene drops a satisfied glow at once)', () => {
    const p = plan([ramp('R1'), plank('P1')]);
    expect(p.ghost).toBeNull();
    expect(p.hint?.glow).toBe('R1');
  });

  it('[AC-08] a glowOrder with no solution anywhere is an authoring error', () => {
    const bad: LevelDef = { ...twoPart, hints: { ladder: 'short-2', glowOrder: ['R2'] } };
    expect(() => packFailInputFor(bad, { failedRuns: 2, reason: 'no-goal', parts: [] })).toThrow(/no solution for any hints.glowOrder entry/);
  });
});

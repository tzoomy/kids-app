// Workshop engine P2 Task 5: the L1 hooks (fail plan, intro, win finale, info) and the L1 VO keys. Spec: docs/specs/workshop-engine.md (AC-27).
// The fail plan must reuse run.ts's ladder (recordRun / HINT_LADDER); these tests compare it row by row and never copy its numbers.
import { describe, expect, it } from 'vitest';
import { allAssetsManifest } from '../../src/games/mysteryEgg/assets';
import { lookup } from '../../src/games/mysteryEgg/workshop/engine/hooks/registry';
import { validateLevelDef } from '../../src/games/mysteryEgg/workshop/engine/loadDef';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { l1Def } from '../../src/games/mysteryEgg/workshop/levels/l1';
import { l1FailPlan, l1Info, l1Intro, l1WinFinale } from '../../src/games/mysteryEgg/workshop/levels/l1.hooks';
import { VO_REGISTRY } from '../../src/games/mysteryEgg/workshop/voice/voRegistry';
import { createRunTracker, recordRun, ROBOT_TAP_LINE_ID, type RunTrackerState } from '../../src/games/mysteryEgg/run';

const input = (failedRuns: number) => ({ failedRuns, reason: 'at-rest', parts: [] });

describe('[AC-27] L1 fail plan wraps the run.ts ladder', () => {
  it('[AC-27] failed runs 1..6 give the same hint as recordRun (line, step, pointer -> glow)', () => {
    let state: RunTrackerState = createRunTracker();
    for (let n = 1; n <= 6; n++) {
      const run = recordRun(state, 'fail');
      state = run.state;
      const plan = l1FailPlan.planFailure(input(n));
      if (run.hint === null) {
        expect(plan.hint, `run ${String(n)}`).toBeNull();
        expect(plan.feedback.sfx, `run ${String(n)}`).toBeNull();
      } else {
        expect(plan.hint?.lineId, `run ${String(n)}`).toBe(run.hint.lineId);
        expect(plan.hint?.glow, `run ${String(n)}`).toBe(run.hint.pointer ? 'ramp-slot' : null);
        expect(plan.feedback.sfx, `run ${String(n)}`).toBe('sfx-robot-beep-1');
      }
    }
  });

  it('[AC-27] the literal ladder: none, help-1, then help-2 with the slot glow from the 3rd failure', () => {
    const hints = [1, 2, 3, 4, 5, 6].map((n) => l1FailPlan.planFailure(input(n)).hint);
    expect(hints).toEqual([
      null,
      { lineId: 'vo-he-robot-help-1', glow: null },
      ...Array.from({ length: 4 }, () => ({ lineId: 'vo-he-robot-help-2', glow: 'ramp-slot' })),
    ]);
    expect(hints[1]?.lineId).toBe(ROBOT_TAP_LINE_ID);
  });

  it('[AC-27] rung counts 0/1/2 and ghost, bip, trajectory stay off; the scene plays the hint itself (voices empty)', () => {
    const plans = [1, 2, 3, 4, 5, 6].map((n) => l1FailPlan.planFailure(input(n)));
    expect(plans.map((p) => p.rung)).toEqual([0, 1, 2, 2, 2, 2]);
    for (const p of plans) {
      expect(p.ghost).toBeNull();
      expect(p.bip).toBeNull();
      expect(p.bipSfx).toBeNull();
      expect(p.trajectory).toBe(false);
      expect(p.trajectorySfx).toBeNull();
      expect(p.voices).toEqual([]);
    }
  });
});

describe('[AC-27] L1 hook modules and the def that names them', () => {
  it('[AC-27] the four hook ids resolve through lookup to the exported modules', () => {
    expect(lookup('l1-fail-plan')).toBe(l1FailPlan);
    expect(lookup('l1-intro')).toBe(l1Intro);
    expect(lookup('l1-win-finale')).toBe(l1WinFinale);
    expect(lookup('l1-info')).toBe(l1Info);
  });

  it('[AC-27] LEVELS[1].hooks names them, L20 hooks are unchanged', () => {
    expect(LEVELS[1].hooks).toEqual({ failPlan: 'l1-fail-plan', onWin: 'l1-win-finale', info: 'l1-info', intro: 'l1-intro' });
    expect(LEVELS[20].hooks).toEqual({ failPlan: 'l20-fail-plan', onWin: 'l20-win-finale', info: 'l20-info' });
  });

  it('[AC-27] an unknown intro hook id still throws at load', () => {
    const bad = structuredClone(l1Def);
    bad.hooks.intro = 'l99-nope';
    expect(() => validateLevelDef(bad)).toThrow(/l99-nope/);
  });

  it('[AC-27] intro, finale and info carry the L1 scene values', () => {
    expect(l1Intro).toEqual({ story: 'vo-fr-story', request: 'vo-fr-instruction' });
    // The bravo on the success panel is the shared Hebrew bravo (workshop-l2-l4 `win-bravo-he`; tablet feedback 2026-12-02).
    expect(l1WinFinale).toMatchObject({ cheerLine: 'vo-fr-cat-croissants', bravoLine: 'vo-he-win-bravo', panelAtMs: 2200, bellSfxMs: 600 });
    expect(l1WinFinale.voices).toEqual(['vo-fr-cat-croissants', 'vo-he-win-bravo']);
    expect(l1Info).toEqual({ scene: 'MysteryEggBuildScene', level: 1, missionId: '1.1', partTargets: { ball: 'partBall', ramp: 'partRamp', bell: 'partBell' } });
  });
});

describe('[AC-27] L1 VO keys', () => {
  it('[AC-27] the def names registered keys that map to the L1 manifest voices', () => {
    expect(l1Def.vo).toEqual({ intro: ['l1-story', 'l1-request'], ear: 'l1-goal', win: ['l1-cat', 'win-bravo-he'], failByReason: {} });
    expect(VO_REGISTRY.lines.get('win-bravo-he')?.slots.he).toEqual({ assetId: 'vo-he-win-bravo' });
    expect(l1WinFinale.voices).toEqual(l1Def.vo.win.map((k) => {
      const line = VO_REGISTRY.lines.get(k)!;
      const slot = line.slots[line.lang];
      return slot && 'assetId' in slot ? slot.assetId : null;
    }));
    const manifest = allAssetsManifest();
    const ids: Record<string, string> = { 'l1-story': 'vo-fr-story', 'l1-request': 'vo-fr-instruction', 'l1-cat': 'vo-fr-cat-croissants', 'l1-success': 'vo-fr-success' };
    for (const [key, id] of Object.entries(ids)) {
      const line = VO_REGISTRY.lines.get(key);
      expect(line, key).toBeDefined();
      expect(line?.lang).toBe('fr');
      expect(line?.slots.fr).toEqual({ assetId: id });
      expect(manifest[id].kind).toBe('vo');
    }
    expect(VO_REGISTRY.lines.get('l1-story')?.role).toBe('intro');
    expect(VO_REGISTRY.lines.get('l1-cat')?.role).toBe('win');
  });
});

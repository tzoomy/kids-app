// Workshop engine P1: LevelDef zod schema and load-time cross-checks (design §4.2). A bad def fails at load, never silently at runtime.
import { describe, expect, it } from 'vitest';
import { parseLevelDef, type LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { hookIds, lookup } from '../../src/games/mysteryEgg/workshop/engine/hooks/registry';
import { l20Def } from '../../src/games/mysteryEgg/workshop/levels/l20';
import { l20WinFinale } from '../../src/games/mysteryEgg/workshop/levels/l20.hooks';
import { VO_REGISTRY, voKeys } from '../../src/games/mysteryEgg/workshop/voice/voRegistry';
import { allAssetsManifest } from '../../src/games/mysteryEgg/assets';

const deps = {
  hooks: new Set(['l20-fail-plan', 'l20-win-finale']),
  voKeys: new Set(['l20-story', 'l20-goal', 'l20-bonjour']),
  artIds: new Set(['ws-l20-bg-dawn', 'ws-l20-fixtures']),
};

/** A minimal literal that satisfies every check; each rejection test changes exactly one thing in a deep copy of it. */
function validDef(): Record<string, unknown> {
  return {
    id: 20,
    title: { fr: 'Le matin' },
    markerBand: 'advanced',
    theme: 'dawn',
    world: { width: 1280, height: 800 },
    run: { settleSteps: 60, timeoutSteps: 960 },
    build: [
      { fixture: { kind: 'floor' } },
      { part: { kind: 'ramp', id: 'ramp', socket: 'R1' } },
    ],
    start: { part: { kind: 'ball', id: 'std' } },
    sensors: [{ id: 'morning', at: { x: 1150, y: 230 } }],
    goal: { id: 'goal:morning', when: 'bell:morning:seesaw' },
    winWhen: { all: ['bell:morning:seesaw'] },
    failReasons: [{ reason: 'no-goal' }],
    placement: {
      mode: 'sockets',
      sockets: [{ id: 'R1', type: 'ramp', at: { x: 200, y: 440 }, accepts: ['ramp'], snapRadius: 150 }],
    },
    tray: [{ part: 'ramp', count: 1 }],
    solutions: [{ R1: { part: 'ramp', variant: 'down-right' } }],
    wrongRows: [{ name: 'ramp down-left', placement: { R1: { part: 'ramp', variant: 'down-left' } } }],
    hints: { ladder: 'full-6', glowOrder: ['R1'] },
    vo: { intro: ['l20-story'], ear: 'l20-goal', win: ['l20-bonjour'], failByReason: { 'no-goal': ['l20-goal'] } },
    art: { bg: ['ws-l20-bg-dawn'], extras: ['ws-l20-fixtures'] },
    hooks: { failPlan: 'l20-fail-plan', onWin: 'l20-win-finale' },
  };
}

function mutated(change: (def: Record<string, any>) => void): unknown {
  const def = validDef();
  change(def);
  return def;
}

describe('LevelDef schema and load checks', () => {
  it('[AC-01] accepts a minimal valid def', () => {
    const def: LevelDef = parseLevelDef(validDef(), deps);
    expect(def.id).toBe(20);
    expect(def.run.restSteps).toBe(60);
    expect(def.run.restGraceSteps).toBe(60);
    expect(def.hooks.nextNeeded).toBeUndefined();
    expect(def.wrongRows).toHaveLength(1);
  });

  it('[AC-01] rejects a build entry whose socket is not declared', () => {
    const bad = mutated((d) => { d.build[1].part.socket = 'R2'; });
    expect(() => parseLevelDef(bad, deps)).toThrow(/R2/);
  });

  it('[AC-01] rejects an unknown hook id', () => {
    const bad = mutated((d) => { d.hooks.info = 'l99-nope'; });
    expect(() => parseLevelDef(bad, deps)).toThrow(/l99-nope/);
  });

  it('[AC-01] rejects an unknown VO key and an unknown art id', () => {
    const badVo = mutated((d) => { d.vo.win = ['l20-missing-vo']; });
    expect(() => parseLevelDef(badVo, deps)).toThrow(/l20-missing-vo/);
    const badFailVo = mutated((d) => { d.vo.failByReason = { 'no-goal': ['l20-missing-fail-vo'] }; });
    expect(() => parseLevelDef(badFailVo, deps)).toThrow(/l20-missing-fail-vo/);
    const badArt = mutated((d) => { d.art.extras = ['ws-missing-art']; });
    expect(() => parseLevelDef(badArt, deps)).toThrow(/ws-missing-art/);
  });

  it('[AC-01] rejects markerBand that disagrees with markers.ts', () => {
    const bad = mutated((d) => { d.markerBand = 'early'; });
    expect(() => parseLevelDef(bad, deps)).toThrow(/markerBand/);
  });

  it('[AC-01] rejects a solution that puts a part in a socket that does not accept it', () => {
    const badPart = mutated((d) => { d.solutions = [{ R1: { part: 'domino' } }]; });
    expect(() => parseLevelDef(badPart, deps)).toThrow(/domino/);
    const badSocket = mutated((d) => { d.solutions = [{ R9: { part: 'ramp' } }]; });
    expect(() => parseLevelDef(badSocket, deps)).toThrow(/R9/);
    const badWrongRow = mutated((d) => { d.wrongRows[0].placement = { R1: { part: 'scissors' } }; });
    expect(() => parseLevelDef(badWrongRow, deps)).toThrow(/scissors/);
  });
});

describe('the real L20 def', () => {
  it('passes the load-time cross-checks against the hook registry, the VO registry and the art manifest', () => {
    // levels/l20.hooks.ts (imported above) registers the three hook ids the def names; importing it twice must not throw.
    expect(lookup('l20-fail-plan')).toBeDefined();
    // The scene also draws one code-made texture (the confetti fallback square); it is not a manifest id.
    const pureCodeArt = ['egg-confetti-px'];
    const artIds = new Set([...Object.keys(allAssetsManifest()), ...pureCodeArt]);
    const def = parseLevelDef(l20Def, { hooks: hookIds(), voKeys: voKeys(VO_REGISTRY), artIds });
    expect(Object.values(def.hooks).sort()).toEqual(['l20-fail-plan', 'l20-info', 'l20-win-finale']);
    // The finale hook speaks exactly the def's win keys, resolved to their own-language manifest ids.
    const winIds = def.vo.win.map((key) => {
      const line = VO_REGISTRY.lines.get(key);
      const slot = line ? line.slots[line.lang] : undefined;
      return slot && 'assetId' in slot ? slot.assetId : `missing:${key}`;
    });
    expect([...l20WinFinale.voices]).toEqual(winIds);
  });
});

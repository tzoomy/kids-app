// Workshop engine P1: LevelDef zod schema and load-time cross-checks (design §4.2). A bad def fails at load, never silently at runtime.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { parseLevelDef, partKind, type LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { levelSceneConfig } from '../../src/games/mysteryEgg/workshop/levelScene';
import { lookup } from '../../src/games/mysteryEgg/workshop/engine/hooks/registry';
import { defaultLevelDefDeps, validateLevelDef } from '../../src/games/mysteryEgg/workshop/engine/loadDef';
import { partFactory } from '../../src/games/mysteryEgg/workshop/parts';
import { usePartFactory } from './helpers/partFactoryGuard';
import { l20Def } from './fixtures/workshop-l20/l20';
import { l20WinFinale } from './fixtures/workshop-l20/l20.hooks';
import { VO_REGISTRY } from '../../src/games/mysteryEgg/workshop/voice/voRegistry';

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

  it("[AC-18] a placement.mode 'free' def needs a 'free' socket accepting every tray part kind; 'sockets' mode is unaffected", () => {
    const freeSocket = { id: 'F1', type: 'free', at: { x: 0, y: 0 }, accepts: ['ramp'], snapRadius: 1 };
    // free mode, only a ramp-type socket: every drop would be silently rejected -> load error naming the def id and the tray part.
    const noFree = mutated((d) => { d.placement.mode = 'free'; });
    expect(() => parseLevelDef(noFree, deps)).toThrow(/LevelDef 20.*"free".*"ramp"/);
    // a free socket that accepts a different kind does not cover the tray part either
    const wrongKind = mutated((d) => { d.placement.mode = 'free'; d.placement.sockets.push({ ...freeSocket, accepts: ['ball'] }); });
    expect(() => parseLevelDef(wrongKind, deps)).toThrow(/"ramp"/);
    // a free socket accepting the tray part loads
    const ok = mutated((d) => { d.placement.mode = 'free'; d.placement.sockets.push(freeSocket); });
    expect(parseLevelDef(ok, deps).placement.mode).toBe('free');
    // sockets mode: a free-type socket (or none for a tray part) is not an error
    const sockets = mutated((d) => { d.placement.sockets.push(freeSocket); d.tray = [{ part: 'ramp', count: 1 }, { part: 'ball', count: 1 }]; });
    expect(parseLevelDef(sockets, deps).placement.mode).toBe('sockets');
  });

  it('[AC-32] placement.magnet and tray rotation.free parse in free mode (absent = today); both are rejected at load in sockets mode', () => {
    const freeSocket = { id: 'F1', type: 'free', at: { x: 0, y: 0 }, accepts: ['ramp'], snapRadius: 1 };
    const freeDef = (change: (d: Record<string, any>) => void = () => undefined): unknown =>
      mutated((d) => {
        d.placement.mode = 'free';
        d.placement.sockets.push(freeSocket);
        change(d);
      });
    // Absent: the parsed def carries no magnet field and no free flag (LEVELS objects and goldens unchanged).
    const plain = parseLevelDef(freeDef(), deps);
    expect('magnet' in plain.placement).toBe(false);
    const on = parseLevelDef(freeDef((d) => { d.placement.magnet = false; d.tray[0].rotation = { snapAngles: [0], free: true }; }), deps);
    expect(on.placement.magnet).toBe(false);
    expect(on.tray[0].rotation).toEqual({ snapAngles: [0], free: true });
    // A free flag still needs a non-empty finite list (its first entry is the arrival angle).
    expect(() => parseLevelDef(freeDef((d) => { d.tray[0].rotation = { snapAngles: [], free: true }; }), deps)).toThrow();
    expect(() => parseLevelDef(freeDef((d) => { d.tray[0].rotation = { snapAngles: [Number.NaN], free: true }; }), deps)).toThrow();
    // Sockets mode: the magnet flag and a rotation (free or not) fail at load, naming the def.
    expect(() => parseLevelDef(mutated((d) => { d.placement.magnet = false; }), deps)).toThrow(/LevelDef 20: placement\.magnet is set but placement\.mode is not "free"/);
    expect(() => parseLevelDef(mutated((d) => { d.placement.magnet = true; }), deps)).toThrow(/placement\.magnet/);
    expect(() => parseLevelDef(mutated((d) => { d.tray[0].rotation = { snapAngles: [0], free: true }; }), deps)).toThrow(/has rotation but placement\.mode is not "free"/);
  });

  it('[AC-01] markerBand is the source of truth: a band that disagrees with the L1-L12 / L13-L30 default is accepted, an unknown band is rejected', () => {
    const early = mutated((d) => { d.markerBand = 'early'; });
    expect(parseLevelDef(early, deps).markerBand).toBe('early');
    const advancedOnL1 = mutated((d) => { d.id = 1; d.markerBand = 'advanced'; });
    expect(parseLevelDef(advancedOnL1, deps).id).toBe(1);
    expect(parseLevelDef(advancedOnL1, deps).markerBand).toBe('advanced');
    const bad = mutated((d) => { d.markerBand = 'expert'; });
    expect(() => parseLevelDef(bad, deps)).toThrow(/markerBand/);
  });

  it('[AC-01] rejects an unknown sleeper.who, startArt or releaseSfx in decor.scene', () => {
    const scene = {
      sleeper: { who: 'moustache', x: 100, y: 200, scale: 1 },
      tray: [{ id: 'r1', kind: 'ramp', art: 'part-ramp', home: { x: 0, y: 0 }, trayScale: 1, minHit: 48 }],
    };
    const withScene = (change: (scene: Record<string, any>) => void): LevelDef => {
      const next = structuredClone(scene);
      change(next);
      return parseLevelDef(mutated((d) => { d.decor = { scene: next }; }), deps);
    };
    expect(() => levelSceneConfig(withScene((sc) => { sc.sleeper.who = 'capybara'; }))).toThrow(/capybara/);
    expect(() => levelSceneConfig(withScene((sc) => { sc.startArt = 'prop-egg'; }))).toThrow(/prop-egg/);
    expect(() => levelSceneConfig(withScene((sc) => { sc.releaseSfx = 'sfx-honk'; }))).toThrow(/sfx-honk/);
    const ok = levelSceneConfig(withScene(() => {}));
    expect(ok.sleeper.who).toBe('moustache');
    expect(ok.startArt).toBe('part-ball');
    expect(ok.releaseSfx).toBe('sfx-ball-roll');
  });

  it('[AC-01] the level id is 1-30', () => {
    for (const id of [1, 24, 30]) expect(parseLevelDef(mutated((d) => { d.id = id; }), deps).id).toBe(id);
    for (const id of [0, 31, 2.5]) expect(() => parseLevelDef(mutated((d) => { d.id = id; }), deps), String(id)).toThrow();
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
    // levels/l20.hooks.ts (imported above) registers the three hook ids the def names.
    expect(lookup('l20-fail-plan')).toBeDefined();
    const def = parseLevelDef(l20Def, defaultLevelDefDeps());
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

// ---- AC-12: load-time validation of every LEVELS entry (P1.1, Grok review #3) ---------------------------------------------------

describe('[AC-12] validateLevelDef: factories, params and registries at load', () => {
  it('[AC-12] the real L20 def passes validateLevelDef with the default (real) registries and keeps its identity', () => {
    expect(validateLevelDef(l20Def)).toBe(l20Def);
  });

  it('[AC-12] a part kind with no factory throws, naming the def and the part', () => {
    usePartFactory('ramp', undefined);
    expect(() => validateLevelDef(l20Def)).toThrow(/LevelDef 20: part "ramp" has kind "ramp" with no factory/);
  });

  it('[AC-12] part params failing the factory zod throw, naming the def and the part', () => {
    const bad = structuredClone(l20Def);
    const row = bad.build.find((e) => 'part' in e && e.part.kind === 'dominoRow') as { part: { id: string; params: Record<string, unknown> } };
    delete row.part.params.insertAt;
    expect(() => validateLevelDef(bad)).toThrow(new RegExp(`LevelDef 20.*"${row.part.id}".*insertAt`, 's'));
  });

  it('[AC-12] the start part is validated too', () => {
    const bad = structuredClone(l20Def);
    bad.start.part.params = { x: 'left' };
    expect(() => validateLevelDef(bad)).toThrow(new RegExp(`LevelDef 20.*"${bad.start.part.id}"`, 's'));
  });

  it('[AC-12] registry errors still throw (unknown hook, VO key, art id)', () => {
    const noHook = structuredClone(l20Def);
    noHook.hooks.failPlan = 'l99-nope';
    expect(() => validateLevelDef(noHook)).toThrow(/l99-nope/);
    const noVo = structuredClone(l20Def);
    noVo.vo.ear = 'l99-no-vo';
    expect(() => validateLevelDef(noVo)).toThrow(/l99-no-vo/);
    const noArt = structuredClone(l20Def);
    noArt.art.bg = ['ws-l99-missing'];
    expect(() => validateLevelDef(noArt)).toThrow(/ws-l99-missing/);
  });

  it('[AC-12] partKind has no domino or bell, and every partKind option has a factory', () => {
    expect(partKind.options).not.toContain('domino');
    expect(partKind.options).not.toContain('bell');
    const missing = partKind.options.filter((kind) => partFactory(kind) === undefined);
    expect(missing).toEqual([]);
  });

  it('[AC-12] importing levels/index validates every entry once', async () => {
    vi.resetModules();
    const spy = vi.fn();
    vi.doMock('../../src/games/mysteryEgg/workshop/engine/loadDef', async (importOriginal) => {
      const actual = await importOriginal<typeof import('../../src/games/mysteryEgg/workshop/engine/loadDef')>();
      spy.mockImplementation(actual.validateLevelDef);
      return { ...actual, validateLevelDef: spy };
    });
    try {
      const { LEVELS } = await import('../../src/games/mysteryEgg/workshop/levels/index');
      expect(Object.keys(LEVELS).length).toBeGreaterThan(0);
      expect(spy).toHaveBeenCalledTimes(Object.keys(LEVELS).length);
    } finally {
      vi.doUnmock('../../src/games/mysteryEgg/workshop/engine/loadDef');
      vi.resetModules();
    }
  });

  it('[AC-12] the app path goes through the validated LEVELS: the generic level scene reads LEVELS[level]', () => {
    // The level configs reach the app only through levels/index (load-time validation). A static check keeps Phaser out.
    const src = readFileSync('src/games/mysteryEgg/workshop/WorkshopLevelScene.ts', 'utf8');
    const code = src.split('\n').filter((line) => !line.trimStart().startsWith('//')).join('\n');
    expect(code).toMatch(/import \{[^}]*\bLEVELS\b[^}]*\} from '\.\/levels'/);
    expect(code).toMatch(/LEVELS\[level\]/);
  });
});

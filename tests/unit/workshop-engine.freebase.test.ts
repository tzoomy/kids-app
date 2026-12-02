// Workshop engine P2 fix wave (Grok review of PR #130, should-fix 1; docs/specs/workshop-engine.md AC-29): in `placement.mode: 'free'`
// the BASE scene hands the dropped pose to the world. `placedPartsOf` (engine/placement/sockets.ts) is the pure seam `WorkshopScene.syncPlacement`
// calls: it writes `at` (and `angle`, from the `placedAngle` hook) per placed part in free mode and nothing extra in sockets mode (L20 byte-identical).
// `socketMarkerKind` decides which socket types draw a marker: a `free` socket draws none (no strip dot).
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { parseLevelDef, type LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { configFromPlacements, placedPartsOf, socketMarkerKind } from '../../src/games/mysteryEgg/workshop/engine/placement/sockets';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { readFileSync } from 'node:fs';

const Matter = MatterModule as unknown as WorkshopMatter;
const deps = { hooks: new Set<string>(), voKeys: new Set(['t-goal']), artIds: new Set<string>() };

function rampDef(mode: 'free' | 'sockets'): LevelDef {
  const socket =
    mode === 'free'
      ? { id: 'f1', type: 'free', at: { x: 0, y: 0 }, accepts: ['ramp'], snapRadius: 1 }
      : { id: 'f1', type: 'ramp', at: { x: 440, y: 430 }, accepts: ['ramp'], snapRadius: 150 };
  return parseLevelDef(
    {
      id: 20,
      title: { fr: 'Test' },
      markerBand: 'advanced',
      theme: 'dawn',
      world: { width: 1280, height: 800 },
      run: { settleSteps: 60, timeoutSteps: 960 },
      build: [{ fixture: { kind: 'floor' } }, { part: { kind: 'ramp', id: 'ramp', socket: 'f1', params: { x: 100, y: 100 } } }, { fixture: { kind: 'chute', x: 640 } }],
      start: { part: { kind: 'ball', id: 'std', params: { x: 640, y: 115 } } },
      sensors: [{ id: 'bell', at: { x: 640, y: 600 } }],
      goal: { id: 'goal:bell', when: 'bell:bell:std' },
      winWhen: { all: ['bell:bell:std'] },
      failReasons: [{ reason: 'no-goal' }],
      placement: { mode, sockets: [socket] },
      tray: [{ part: 'ramp', count: 1, variants: ['down-right', 'down-left'] }],
      solutions: [{ f1: { part: 'ramp', variant: 'down-right' } }],
      hints: { ladder: 'short-2', glowOrder: ['f1'] },
      vo: { ear: 't-goal' },
      art: {},
    },
    deps,
  );
}

const rampPos = (def: LevelDef, placement: ReturnType<typeof configFromPlacements>) => {
  const world = new WorkshopWorld(Matter, def, placement, { jitter: 0 });
  const body = Object.values(world.handle('ramp').bodies)[0];
  const out = { x: body.position.x, y: body.position.y };
  world.destroy();
  return out;
};

describe('[AC-29] free mode: the base scene hands the dropped pose to the world', () => {
  it('[AC-29] a free-mode def: the landing in freeAt becomes the Placement entry `at`, and the world ramp is built there (not at the socket fallback)', () => {
    const def = rampDef('free');
    const placement = configFromPlacements(placedPartsOf(def, [{ kind: 'ramp', socketId: 'f1', flipped: false }], new Map([['f1', { x: 700, y: 300 }]])));
    expect(placement).toEqual({ f1: { part: 'ramp', variant: 'down-right', at: { x: 700, y: 300 } } });
    const at = rampPos(def, placement);
    const fallback = rampPos(def, { f1: { part: 'ramp', variant: 'down-right' } });
    expect(Math.abs(at.x - fallback.x)).toBeGreaterThan(300); // the pose moved the body
    // Same body offset as the legacy fallback: shifting `at` by (dx, dy) shifts the body by exactly that.
    const other = rampPos(def, configFromPlacements(placedPartsOf(def, [{ kind: 'ramp', socketId: 'f1', flipped: false }], new Map([['f1', { x: 710, y: 320 }]]))));
    expect(other.x - at.x).toBeCloseTo(10, 9);
    expect(other.y - at.y).toBeCloseTo(20, 9);
  });

  it('[AC-29] the angle comes from the `placedAngle` hook when a subclass supplies one; the base default writes `at` only', () => {
    const def = rampDef('free');
    const parts = [{ kind: 'ramp', socketId: 'f1', flipped: true }];
    const freeAt = new Map([['f1', { x: 700, y: 300 }]]);
    expect(placedPartsOf(def, parts, freeAt)).toEqual([{ part: 'ramp', socketId: 'f1', variant: 'down-left', at: { x: 700, y: 300 } }]);
    expect(placedPartsOf(def, parts, freeAt, () => undefined)[0]).not.toHaveProperty('angle');
    expect(placedPartsOf(def, parts, freeAt, () => 30)[0]).toMatchObject({ at: { x: 700, y: 300 }, angle: 30 });
    expect(configFromPlacements(placedPartsOf(def, parts, freeAt, () => 30))).toEqual({ f1: { part: 'ramp', variant: 'down-left', at: { x: 700, y: 300 }, angle: 30 } });
  });

  it('[AC-29] a free socket with no landing recorded writes no pose; sockets mode never writes `at` or `angle` (L20 Placement unchanged)', () => {
    const free = rampDef('free');
    expect(placedPartsOf(free, [{ kind: 'ramp', socketId: 'f1', flipped: false }], new Map())[0]).not.toHaveProperty('at');
    const sockets = rampDef('sockets');
    const out = placedPartsOf(sockets, [{ kind: 'ramp', socketId: 'f1', flipped: false }], new Map([['f1', { x: 700, y: 300 }]]), () => 30);
    expect(out).toEqual([{ part: 'ramp', socketId: 'f1', variant: 'down-right' }]);
    expect(configFromPlacements(out)).toEqual({ f1: { part: 'ramp', variant: 'down-right' } });
    // The socket-mode world is the socket pose.
    expect(rampPos(sockets, configFromPlacements(out))).toEqual(rampPos(sockets, { f1: { part: 'ramp', variant: 'down-right' } }));
  });

  it('[AC-29] a free socket draws no marker; ramp and string keep theirs; every other type is the strip dot', () => {
    expect(socketMarkerKind('free')).toBe('none');
    expect(socketMarkerKind('ramp')).toBe('ramp');
    expect(socketMarkerKind('string')).toBe('string');
    expect(socketMarkerKind('strip')).toBe('strip');
    const scene = readFileSync('src/games/mysteryEgg/workshop/WorkshopScene.ts', 'utf8');
    expect(scene).toMatch(/socketMarkerKind\(socket\.type\)/);
    expect(scene).toMatch(/placedPartsOf\(this\.def,/);
  });
});

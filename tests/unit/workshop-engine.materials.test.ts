// Workshop engine material table (design §6.2): every number is the lib4.cjs / core.cjs / levels.cjs value, copied literally.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import {
  BALL_KINDS,
  BALLOON_DEFAULTS,
  BELL,
  MATERIALS,
  PEG_FILTER,
  ROPE_STIFFNESS,
  SPRING,
  TRAY_FILTER,
  densityForMass,
  type MaterialId,
} from '../../src/games/mysteryEgg/workshop/engine/materials';
import { materialId } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { ROPE_STIFFNESS as L20_ROPE_STIFFNESS, BELL_RADIUS, DOMINO, SANDBAG, LANTERN, SEESAW } from '../../src/games/mysteryEgg/workshop/levels/l20.constants';
import { LEVER } from '../../src/games/mysteryEgg/workshop/lever';

// Only the Matter calls this test needs.
const Matter = MatterModule as unknown as {
  Bodies: {
    circle(x: number, y: number, r: number, o: object): { mass: number; friction: number; frictionStatic: number; frictionAir: number; restitution: number; density: number };
    rectangle(x: number, y: number, w: number, h: number, o: object): { mass: number; friction: number; frictionStatic: number; frictionAir: number; restitution: number; density: number };
  };
};

describe('workshop engine material table', () => {
  it('[AC-02] material table equals lib4/core values', () => {
    expect(MATERIALS.staticWood).toEqual({ isStatic: true, friction: 0.05, restitution: 0 });
    expect(MATERIALS.ball).toEqual({ friction: 0.02, frictionStatic: 0.05, frictionAir: 0.002, restitution: 0.1, density: 0.002 });
    expect(MATERIALS.hanging).toEqual({ friction: 0.02, frictionStatic: 0.05, frictionAir: 0.002, restitution: 0.1 }); // density = mass / (pi r^2) per instance
    expect(MATERIALS.domino).toEqual({ friction: 0.3, frictionStatic: 0.5, restitution: 0.05, density: 0.002 });
    expect(MATERIALS.book).toEqual({ friction: 0.3, frictionStatic: 0.8, restitution: 0, density: 0.004 });
    expect(MATERIALS.balloon).toEqual({ friction: 0.01, frictionAir: 0.05, restitution: 0.2, density: 0.0005 });
    expect(MATERIALS.seesaw).toEqual({ friction: 0.4, restitution: 0, density: 0.001 });
    expect(MATERIALS.lever).toEqual({ friction: 0.4, restitution: 0, density: 0.001 });
    expect(MATERIALS.tray).toEqual({ friction: 0.3, density: 0.01, collisionFilter: { category: 0x0008, mask: 0xffff } });

    expect(BALL_KINDS).toEqual({ std: { r: 34, density: 0.002 }, light: { r: 22, density: 0.002 }, heavy: { r: 40, density: 0.001815 } });
    expect(BALLOON_DEFAULTS).toEqual({ r: 30, density: 0.0005, frictionAir: 0.05, friction: 0.01, restitution: 0.2, lift: 0.9 });
    expect(SPRING).toEqual({ e: 0.95, halfWidth: 34, cooldown: 8, base: { w: 60, h: 40 } });
    expect(ROPE_STIFFNESS).toBe(0.9);
    expect(BELL).toEqual({ r: 44, minSpeed: 0.2, minAngular: 0.01 });
  });

  it('[AC-02] the tray and peg collision filters are the only non-default filters (design §6.3)', () => {
    expect(TRAY_FILTER).toEqual({ category: 0x0008, mask: 0xffff });
    expect(PEG_FILTER).toEqual({ category: 0x0004, mask: 0x0008 });
    expect(MATERIALS.tray.collisionFilter).toEqual(TRAY_FILTER);
    for (const id of Object.keys(MATERIALS) as MaterialId[]) {
      if (id !== 'tray') expect(MATERIALS[id].collisionFilter, id).toBeUndefined();
    }
  });

  it('[AC-02] MaterialId matches the levelDef materialId enum and the table has no other keys', () => {
    expect(Object.keys(MATERIALS).sort()).toEqual([...materialId.options].sort());
  });

  it('[AC-02] the table, its nested objects and the constants are frozen', () => {
    const frozen: object[] = [MATERIALS, MATERIALS.tray, MATERIALS.tray.collisionFilter!, BALL_KINDS, BALL_KINDS.std, BALLOON_DEFAULTS, SPRING, SPRING.base, BELL, TRAY_FILTER, PEG_FILTER];
    for (const id of Object.keys(MATERIALS) as MaterialId[]) frozen.push(MATERIALS[id]);
    for (const k of Object.keys(BALL_KINDS) as (keyof typeof BALL_KINDS)[]) frozen.push(BALL_KINDS[k]);
    for (const o of frozen) expect(Object.isFrozen(o)).toBe(true);
  });

  it('[AC-02] densities, not computed masses: bodies built from the table give the lib4 comment masses', () => {
    const mass = (kind: keyof typeof BALL_KINDS): number => {
      const { r, density } = BALL_KINDS[kind];
      return Matter.Bodies.circle(0, 0, r, { ...MATERIALS.ball, density }).mass;
    };
    // Matter builds circles as polygons, so the mass is a hair under density * pi r^2 (7.19 vs 7.26 for std); the lib4 comments give the rounded intent.
    for (const [kind, intent] of [['std', 7.3], ['light', 3.0], ['heavy', 9.1]] as const) {
      const { r, density } = BALL_KINDS[kind];
      expect(mass(kind), kind).toBeLessThan(density * Math.PI * r * r);
      expect(Math.abs(mass(kind) - intent), kind).toBeLessThan(0.15); // "mass 7.3", "1 dot = 3.0", "3 dots = 9.1"
    }
    // hanging: density = mass / (pi r^2); Matter's polygon circle comes out a hair under the nominal mass
    const sandbag = Matter.Bodies.circle(0, 0, SANDBAG.radius, { ...MATERIALS.hanging, density: densityForMass(SANDBAG.mass, SANDBAG.radius) });
    expect(sandbag.mass).toBeGreaterThan(23.5);
    expect(sandbag.mass).toBeLessThanOrEqual(24);
    expect(densityForMass(3, 24)).toBe(3 / (Math.PI * 24 * 24));
  });

  it('[AC-02] the table equals the options the live L20 world uses (l20World.ts / lever.ts / l20Level.ts)', () => {
    const domino = Matter.Bodies.rectangle(0, 0, DOMINO.w, DOMINO.h, { friction: 0.3, frictionStatic: 0.5, restitution: 0.05, density: 0.002 }); // formerly l20World.ts @ fc03542
    const fromTable = Matter.Bodies.rectangle(0, 0, DOMINO.w, DOMINO.h, MATERIALS.domino);
    for (const k of ['friction', 'frictionStatic', 'restitution', 'density', 'mass'] as const) expect(fromTable[k], `domino.${k}`).toBe(domino[k]);

    const liveBall = Matter.Bodies.circle(0, 0, 34, { restitution: 0.1, friction: 0.02, frictionStatic: 0.05, frictionAir: 0.002, density: 0.002 }); // formerly l20World.ts @ fc03542
    const tableBall = Matter.Bodies.circle(0, 0, BALL_KINDS.std.r, { ...MATERIALS.ball, density: BALL_KINDS.std.density });
    for (const k of ['friction', 'frictionStatic', 'frictionAir', 'restitution', 'density', 'mass'] as const) expect(tableBall[k], `ball.${k}`).toBe(liveBall[k]);

    // hanging: same options as the L20 `heavy()` helper, density from mass / (pi r^2)
    for (const h of [SANDBAG, LANTERN]) {
      const live = Matter.Bodies.circle(0, 0, h.radius, { restitution: 0.1, friction: 0.02, frictionStatic: 0.05, frictionAir: 0.002, density: h.mass / (Math.PI * h.radius * h.radius) });
      const t = Matter.Bodies.circle(0, 0, h.radius, { ...MATERIALS.hanging, density: densityForMass(h.mass, h.radius) });
      for (const k of ['friction', 'frictionStatic', 'frictionAir', 'restitution', 'density', 'mass'] as const) expect(t[k], `hanging.${k}`).toBe(live[k]);
    }

    expect(MATERIALS.seesaw.density).toBe(SEESAW.density);
    expect(MATERIALS.seesaw.friction).toBe(0.4); // formerly l20World.ts @ fc03542
    expect(MATERIALS.lever.density).toBe(LEVER.density);
    expect(MATERIALS.lever.friction).toBe(LEVER.friction);
    expect(MATERIALS.staticWood.friction).toBe(0.05); // formerly l20World.ts @ fc03542 STATIC / lever.ts STATIC
    expect(ROPE_STIFFNESS).toBe(L20_ROPE_STIFFNESS);
    expect(BELL.r).toBe(BELL_RADIUS);
  });
});

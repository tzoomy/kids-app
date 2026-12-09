import { describe, it, expect, vi } from 'vitest';
import {
  COUNTER_SRC_HEIGHT,
  MAX_ICON_SIZE,
  PLATE_ASPECT,
  PLATE_HIT_OVERHANG,
  PLATE_SURFACE_ROW,
  computeRestaurantLayout,
  foodOffsets,
  iconSizeFor,
  plateWidthFor,
  rectsIntersect,
} from '../../src/games/restaurant/restaurantLayout';
import { buildPlate } from '../../src/games/restaurant/restaurantArt';
import { registerArtManifest } from '../../src/anim/artRegistry';
import { ART_MANIFEST } from '../../src/assets/art/manifest';
import { loadAnimalRestaurant } from '../../src/content/loadContent';
import type { ChoiceOption } from '../../src/games/templates/choiceServe';

// buildPlate only needs the hit-area shape from Phaser at runtime; the scene is faked below.
vi.mock('phaser', () => ({ default: { Geom: { Rectangle: class { static Contains() {} } } } }));
vi.mock('../../src/assets/vectorArt', () => ({ drawFoodIcon: vi.fn(), paintRestaurantKitchen: vi.fn() }));

const SIZES: [number, number][] = [
  [1280, 800],
  [800, 1280],
];
/** Plate counts used by the adaptive levels (2 and 3 early, 4 at the top level). */
const COUNTS = [2, 3, 4];

describe('restaurant layout', () => {
  for (const [w, h] of SIZES) {
    for (const n of COUNTS) {
      describe(`${n} plates in ${w}x${h}`, () => {
        const l = computeRestaurantLayout(w, h, n);

        it('keeps plates and the animal on screen and in order', () => {
          expect(l.landscape).toBe(w >= h);
          expect(l.plates.xs).toHaveLength(n);
          const widest = plateWidthFor(l.plates.spacing);
          expect(widest).toBeLessThanOrEqual(l.plates.spacing);
          for (const x of l.plates.xs) {
            expect(x - widest / 2).toBeGreaterThanOrEqual(0);
            expect(x + widest / 2).toBeLessThanOrEqual(w);
          }
          expect(l.animal.feetY).toBeGreaterThan(l.counter.top);
          expect(l.animal.feetY).toBeLessThan(l.counter.top + l.counter.height);
          expect(l.animal.hitTop).toBeGreaterThan(h * 0.12);
          expect(l.animal.enterFromX + l.animal.displayHeight * 0.5).toBeLessThan(0);
          expect(l.animal.exitToX - l.animal.displayHeight * 0.5).toBeGreaterThan(w);
        });

        it('fills the counter from its top to the bottom of the screen', () => {
          expect(l.counter.top + l.counter.height).toBeCloseTo(h);
          expect(l.counter.left).toBe(0);
          expect(l.counter.width).toBe(w);
        });

        it('puts the plate centre line on the cream countertop surface', () => {
          // Surface rows are 6..84 of counter.svg; the front lip runs to row 100. A plate may rest
          // on the lip edge but must not hang over the wooden front below it.
          const lipBottom = l.counter.top + 100 * l.counter.scaleY;
          expect(l.plates.y).toBeCloseTo(l.counter.top + PLATE_SURFACE_ROW * l.counter.scaleY);
          // Its back rim may rise a little above the counter edge, but stays inside the plate's tap area.
          const plateH = plateWidthFor(l.plates.spacing) * PLATE_ASPECT;
          expect(l.plates.y - plateH / 2).toBeGreaterThanOrEqual(l.counter.top - PLATE_HIT_OVERHANG);
          expect(l.plates.y + plateH / 2).toBeLessThanOrEqual(lipBottom);
        });

        it('never lets a plate hit area overlap the animal tap zone or another plate', () => {
          for (const hit of l.plates.hits) {
            expect(rectsIntersect(hit, l.animal.hit)).toBe(false);
            expect(hit.top).toBeGreaterThanOrEqual(l.counter.top - PLATE_HIT_OVERHANG);
            expect(hit.left).toBeGreaterThanOrEqual(0);
            expect(hit.right).toBeLessThanOrEqual(w);
          }
          l.plates.hits.forEach((a, i) => l.plates.hits.forEach((b, j) => i < j && expect(rectsIntersect(a, b)).toBe(false)));
          expect(l.animal.hit.top).toBeGreaterThan(h * 0.12);
          expect(l.animal.hit.bottom).toBeGreaterThan(l.animal.hit.top);
        });

        it('covers each plate centre with its own hit area', () => {
          l.plates.xs.forEach((x, i) => {
            const hit = l.plates.hits[i];
            expect(x).toBeGreaterThan(hit.left);
            expect(x).toBeLessThan(hit.right);
            expect(l.plates.y).toBeGreaterThan(hit.top);
            expect(l.plates.y).toBeLessThan(hit.bottom);
          });
        });
      });
    }
  }

  it('lines three plates up with the three counter panels and spreads two plates wide', () => {
    const l3 = computeRestaurantLayout(1280, 800, 3);
    expect(l3.plates.xs.map(Math.round)).toEqual([224, 640, 1056]);
    const l2 = computeRestaurantLayout(1280, 800, 2);
    expect(l2.plates.xs[1] - l2.plates.xs[0]).toBeGreaterThanOrEqual(400);
  });

  it('spreads four plates evenly in both orientations with room for a three-piece plate', () => {
    for (const [w, h] of SIZES) {
      const l = computeRestaurantLayout(w, h, 4);
      const gaps = l.plates.xs.slice(1).map((x, i) => x - l.plates.xs[i]);
      gaps.forEach((g) => expect(g).toBeCloseTo(gaps[0]));
      expect(l.plates.xs[0] + l.plates.xs[3]).toBeCloseTo(w); // symmetric around the centre
      expect(plateWidthFor(l.plates.spacing)).toBeLessThanOrEqual(l.plates.spacing);
      expect(iconSizeFor(l.plates.spacing, 1)).toBeGreaterThanOrEqual(40);
    }
  });

  it('keeps the animal geometry independent of the plate count', () => {
    for (const [w, h] of SIZES) {
      expect(computeRestaurantLayout(w, h, 4).animal).toEqual(computeRestaurantLayout(w, h, 2).animal);
      expect(computeRestaurantLayout(w, h, 4).counter).toEqual(computeRestaurantLayout(w, h, 3).counter);
    }
  });

  it('gives a toddler big single foods', () => {
    const l = computeRestaurantLayout(1280, 800, 2);
    expect(iconSizeFor(l.plates.spacing, 1)).toBe(MAX_ICON_SIZE);
    expect(MAX_ICON_SIZE).toBeGreaterThanOrEqual(128);
  });

  it('keeps three-piece plates readable in portrait', () => {
    const l = computeRestaurantLayout(800, 1280, 3);
    expect(iconSizeFor(l.plates.spacing, 3)).toBeGreaterThanOrEqual(76);
  });

  it('shrinks food icons to fit more pieces on a plate', () => {
    expect(iconSizeFor(260, 1)).toBe(MAX_ICON_SIZE);
    expect(iconSizeFor(260, 2)).toBeLessThan(iconSizeFor(260, 1));
    expect(iconSizeFor(260, 3)).toBeLessThanOrEqual(iconSizeFor(260, 2));
    expect(iconSizeFor(100, 3)).toBeGreaterThanOrEqual(40);
  });

  it('arranges three foods as two in back and one in front', () => {
    const [a, b, c] = foodOffsets(80, 3);
    expect(a.y).toBe(b.y);
    expect(c.y).toBeGreaterThan(a.y);
    expect(c.x).toBe(0);
    expect(foodOffsets(80, 2).map((o) => o.y)).toEqual([foodOffsets(80, 2)[0].y, foodOffsets(80, 2)[0].y]);
    expect(COUNTER_SRC_HEIGHT).toBe(260);
  });
});

interface Drawn {
  key?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  list: Drawn[];
}

/** Just enough of a Phaser scene to record the size and place of everything buildPlate draws. */
function recordingScene(): Parameters<typeof buildPlate>[0] {
  const node = (init: Partial<Drawn> = {}) => ({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    list: [] as Drawn[],
    ...init,
    add(child: Drawn) {
      this.list.push(child);
      return this;
    },
    setDisplaySize(width: number, height: number) {
      Object.assign(this, { width, height });
      return this;
    },
    setPosition(x: number, y: number) {
      Object.assign(this, { x, y });
      return this;
    },
    setDepth() {
      return this;
    },
    setInteractive() {
      return this;
    },
  });
  return {
    textures: { exists: () => true },
    make: { image: (cfg: { key: string; x: number; y: number }) => node({ key: cfg.key, x: cfg.x, y: cfg.y }) },
    add: { container: (x: number, y: number, children: Drawn[] = []) => node({ x, y, list: [...children] }) },
  } as unknown as Parameters<typeof buildPlate>[0];
}

describe('restaurant plates never hint at the answer', () => {
  registerArtManifest(ART_MANIFEST);
  const apple = loadAnimalRestaurant().items.find((i) => i.id === 'apple')!;
  const choices: ChoiceOption[] = [
    { item: apple, count: 1 },
    { item: apple, count: 2 },
    { item: apple, count: 3 },
    { item: apple, count: 3, color: 'green' },
  ];

  for (const [w, h] of SIZES) {
    for (const n of COUNTS) {
      it(`draws one plate and shadow for every count and colour (${n} plates in ${w}x${h})`, () => {
        const { xs, y, spacing, hits } = computeRestaurantLayout(w, h, n).plates;
        const views = choices.map((choice) => buildPlate(recordingScene(), choice, spacing, hits[0], xs[0], y));
        const tables = views.map((view) =>
          (view.body as unknown as Drawn).list.slice(0, 2).map(({ key, x, y, width, height }) => ({ key, x, y, width, height })),
        );
        expect(tables[0].map((d) => d.key)).toEqual(['prop-plate-shadow', 'prop-plate']);
        tables.forEach((table) => expect(table).toEqual(tables[0]));

        // The food is the content: all pieces are there and they stay on the one plate size.
        const plateWidth = tables[0][1].width;
        expect(plateWidth).toBeLessThanOrEqual(spacing);
        views.forEach((view, i) => {
          const foods = view.foods as unknown as Drawn[];
          expect(foods).toHaveLength(choices[i].count);
          for (const food of foods) {
            const iconSize = food.list[0].width / 1.05;
            expect(Math.abs(food.x) + iconSize / 2).toBeLessThanOrEqual(plateWidth / 2);
          }
        });
      });
    }
  }
});

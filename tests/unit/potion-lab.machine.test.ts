import { describe, expect, it } from 'vitest';
import {
  ALL_POTION_COLORS,
  EXTRA_COLORS,
  POTION_COLORS,
  POTION_PHASES,
  POT_COLORS,
  PRIMARY_COLORS,
  REQUEST_COLORS,
  SECONDARY_COLORS,
  TONE_POTS,
  createPotion,
  mixAll,
  mixColors,
  potsFor,
  recipeFor,
  resetBowl,
  tapPot,
  type PotColor,
  type PotionColor,
  type PotionState,
  type PrimaryColor,
  type RequestColor,
  type SecondaryColor,
} from '@/games/potionLab/potionMachine';

/** Deterministic seeded LCG (no Math.random). */
function createLcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function stateKey(state: PotionState): string {
  return `${state.phase}|${state.poured.join(',')}|${state.bowlColor ?? 'none'}|${state.request ?? 'free'}|${state.ingredients}`;
}

function canReachMatched(start: PotionState, target: RequestColor): boolean {
  const visited = new Set<string>([stateKey(start)]);
  const queue: PotionState[] = [start];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const color of POT_COLORS) {
      const { state: next, event } = tapPot(current, color);
      if (event.kind === 'matched' && event.result === target) {
        return true;
      }
      const key = stateKey(next);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push(next);
      }
    }

    const emptied = resetBowl(current);
    const emptiedKey = stateKey(emptied);
    if (!visited.has(emptiedKey)) {
      visited.add(emptiedKey);
      queue.push(emptied);
    }
  }

  return false;
}

describe('potionMachine', () => {
  it('[AC-02] mixColors is symmetric and complete for all primary pairs; same pot twice keeps its color', () => {
    expect(PRIMARY_COLORS).toEqual(['red', 'yellow', 'blue']);
    expect(SECONDARY_COLORS).toEqual(['orange', 'green', 'purple']);
    expect(POTION_COLORS).toEqual(['red', 'yellow', 'blue', 'orange', 'green', 'purple']);
    expect(TONE_POTS).toEqual(['white', 'black']);
    expect(POT_COLORS).toEqual(['red', 'yellow', 'blue', 'white', 'black']);
    expect(ALL_POTION_COLORS).toHaveLength(21);
    expect(EXTRA_COLORS).toHaveLength(15);

    expect(mixColors('red', 'yellow')).toBe('orange');
    expect(mixColors('red', 'blue')).toBe('purple');
    expect(mixColors('yellow', 'blue')).toBe('green');

    for (const a of PRIMARY_COLORS) {
      expect(mixColors(a, a)).toBe(a);
      for (const b of PRIMARY_COLORS) {
        expect(mixColors(a, b)).toBe(mixColors(b, a));
        expect(POTION_COLORS).toContain(mixColors(a, b));
      }
    }

    for (const target of SECONDARY_COLORS) {
      const [p1, p2] = potsFor(target);
      expect(p1).not.toBe(p2);
      expect(mixColors(p1, p2)).toBe(target);
      expect(mixColors(p2, p1)).toBe(target);
    }
  });

  it('[AC-02] mixAll covers all 21 colours, tone rules, tints, shades, and brown', () => {
    // 0 hues
    expect(mixAll(['white'])).toBe('white');
    expect(mixAll(['white', 'white'])).toBe('white');
    expect(mixAll(['black'])).toBe('black');
    expect(mixAll(['black', 'black'])).toBe('black');
    expect(mixAll(['white', 'black'])).toBe('grey');

    // Hue + white + black -> grey
    expect(mixAll(['red', 'white', 'black'])).toBe('grey');
    expect(mixAll(['yellow', 'blue', 'white', 'black'])).toBe('grey');

    // 1, 2, 3 hues without white/black
    expect(mixAll(['red'])).toBe('red');
    expect(mixAll(['yellow', 'yellow', 'yellow'])).toBe('yellow');
    expect(mixAll(['red', 'red', 'yellow'])).toBe('orange');
    expect(mixAll(['red', 'yellow', 'blue'])).toBe('brown');

    // Tints (hue + white)
    expect(mixAll(['red', 'white'])).toBe('pink');
    expect(mixAll(['yellow', 'white'])).toBe('lightyellow');
    expect(mixAll(['blue', 'white'])).toBe('lightblue');
    expect(mixAll(['red', 'yellow', 'white'])).toBe('peach');
    expect(mixAll(['yellow', 'blue', 'white'])).toBe('lightgreen');
    expect(mixAll(['red', 'blue', 'white'])).toBe('lilac');
    expect(mixAll(['red', 'yellow', 'blue', 'white'])).toBe('brown');

    // Shades (hue + black)
    expect(mixAll(['red', 'black'])).toBe('darkred');
    expect(mixAll(['yellow', 'black'])).toBe('olive');
    expect(mixAll(['blue', 'black'])).toBe('darkblue');
    expect(mixAll(['red', 'yellow', 'black'])).toBe('brown');
    expect(mixAll(['yellow', 'blue', 'black'])).toBe('darkgreen');
    expect(mixAll(['red', 'blue', 'black'])).toBe('darkpurple');
    expect(mixAll(['red', 'yellow', 'blue', 'black'])).toBe('brown');
  });

  it('[AC-02] mixAll is order-independent for all multisets of size 2 and 3 over POT_COLORS and returns a valid PotionColor', () => {
    const produced = new Set<PotionColor>();

    for (const a of POT_COLORS) {
      for (const b of POT_COLORS) {
        const res = mixAll([a, b]);
        expect(ALL_POTION_COLORS).toContain(res);
        expect(mixAll([b, a])).toBe(res);
        produced.add(res);
      }
    }

    for (const a of POT_COLORS) {
      for (const b of POT_COLORS) {
        for (const c of POT_COLORS) {
          const res = mixAll([a, b, c]);
          expect(ALL_POTION_COLORS).toContain(res);
          for (const perm of [
            [a, c, b],
            [b, a, c],
            [b, c, a],
            [c, a, b],
            [c, b, a],
          ] as const) {
            expect(mixAll(perm)).toBe(res);
          }
          produced.add(res);
        }
      }
    }

    expect(produced.size).toBe(ALL_POTION_COLORS.length);
  });

  it('[AC-02] recipeFor prefers multisets with the most distinct pots and returns null when unreachable', () => {
    expect(recipeFor('orange', ['red', 'yellow', 'blue'], 2)).toEqual(['red', 'yellow']);
    expect(recipeFor('brown', POT_COLORS, 3)).toEqual(['red', 'yellow', 'blue']);
    // 3 distinct pots ['red', 'white', 'black'] beats ['white', 'white', 'black'] (2 distinct pots)
    expect(recipeFor('grey', POT_COLORS, 3)).toEqual(['red', 'white', 'black']);
    expect(recipeFor('darkgreen', POT_COLORS, 3)).toEqual(['yellow', 'blue', 'black']);
    expect(recipeFor('darkgreen', POT_COLORS, 2)).toBeNull();
    expect(recipeFor('pink', ['red', 'yellow', 'blue'], 2)).toBeNull();
  });

  it('[AC-03] has no failure phase: POTION_PHASES is exactly pouring and mixed', () => {
    expect(POTION_PHASES).toEqual(['pouring', 'mixed']);
    expect(POTION_PHASES).toHaveLength(2);
  });

  it('[AC-03] exhaustive BFS across all reachable states keeps every reachable request reachable for 2 and 3 ingredients', () => {
    for (const ingredients of [2, 3] as const) {
      for (const target of REQUEST_COLORS) {
        if (recipeFor(target, POT_COLORS, ingredients) === null) continue;

        const initial = createPotion({ request: target, ingredients });
        const reachable = new Map<string, PotionState>([[stateKey(initial), initial]]);
        const queue: PotionState[] = [initial];

        while (queue.length > 0) {
          const current = queue.shift()!;
          expect(POTION_PHASES).toContain(current.phase);
          expect(current.request).toBe(target);
          expect(canReachMatched(current, target)).toBe(true);

          for (const color of POT_COLORS) {
            const { state: next } = tapPot(current, color);
            expect(POTION_PHASES).toContain(next.phase);
            const key = stateKey(next);
            if (!reachable.has(key)) {
              reachable.set(key, next);
              queue.push(next);
            }
          }

          const emptied = resetBowl(current);
          const emptiedKey = stateKey(emptied);
          if (!reachable.has(emptiedKey)) {
            reachable.set(emptiedKey, emptied);
            queue.push(emptied);
          }
        }

        expect(reachable.size).toBeGreaterThan(1);
      }
    }
  });

  it('[AC-03] random tap and reset sequences never throw and never leave pouring or mixed', () => {
    const requests: readonly (RequestColor | null)[] = [null, ...REQUEST_COLORS];
    for (const ingredients of [2, 3] as const) {
      for (const request of requests) {
        for (let seed = 1; seed <= 5; seed++) {
          const rand = createLcg(seed * 31 + ingredients);
          let state = createPotion({ request, ingredients });

          for (let step = 0; step < 120; step++) {
            const color = POT_COLORS[Math.floor(rand() * POT_COLORS.length)];
            const { state: next, event } = tapPot(state, color);
            state = next;
            expect(POTION_PHASES).toContain(state.phase);

            if (event.kind === 'matched' && request !== null) {
              state = resetBowl(state, REQUEST_COLORS[Math.floor(rand() * REQUEST_COLORS.length)], ingredients);
            } else if (state.phase === 'mixed' && rand() < 0.7) {
              state = resetBowl(state);
            }
          }
        }
      }
    }
  });

  it('[AC-04] free mode: pouring two pots mixes into mixed, ignores taps while mixed, and resetBowl empties the bowl', () => {
    const s0 = createPotion();
    expect(s0).toEqual({
      phase: 'pouring',
      poured: [],
      bowlColor: null,
      request: null,
      tries: 0,
      ingredients: 2,
    });

    const r1 = tapPot(s0, 'red');
    expect(r1.event).toEqual({ kind: 'poured', color: 'red', bowlColor: 'red' });
    expect(r1.state).toEqual({
      phase: 'pouring',
      poured: ['red'],
      bowlColor: 'red',
      request: null,
      tries: 0,
      ingredients: 2,
    });

    const r2 = tapPot(r1.state, 'yellow');
    expect(r2.event).toEqual({ kind: 'mixed', result: 'orange', pots: ['red', 'yellow'] });
    expect(r2.state).toEqual({
      phase: 'mixed',
      poured: ['red', 'yellow'],
      bowlColor: 'orange',
      request: null,
      tries: 0,
      ingredients: 2,
    });

    const busy = tapPot(r2.state, 'blue');
    expect(busy.event).toEqual({ kind: 'busy' });
    expect(busy.state).toEqual(r2.state);

    const s3 = resetBowl(r2.state);
    expect(s3).toEqual({
      phase: 'pouring',
      poured: [],
      bowlColor: null,
      request: null,
      tries: 0,
      ingredients: 2,
    });
  });

  it('[AC-05] request mode: mixed-other preserves the request and counts tries; matched succeeds; resetBowl can keep or replace request', () => {
    const s0 = createPotion({ request: 'green' });

    const p1 = tapPot(s0, 'red');
    expect(p1.event).toEqual({ kind: 'poured', color: 'red', bowlColor: 'red' });

    const wrong = tapPot(p1.state, 'yellow');
    expect(wrong.event).toEqual({
      kind: 'mixed-other',
      result: 'orange',
      pots: ['red', 'yellow'],
      target: 'green',
      tries: 1,
    });
    expect(wrong.state.request).toBe('green');
    expect(wrong.state.tries).toBe(1);

    const retry = resetBowl(wrong.state);
    expect(retry).toEqual({
      phase: 'pouring',
      poured: [],
      bowlColor: null,
      request: 'green',
      tries: 1,
      ingredients: 2,
    });

    const p2 = tapPot(retry, 'blue');
    const right = tapPot(p2.state, 'yellow');
    expect(right.event).toEqual({
      kind: 'matched',
      result: 'green',
      pots: ['blue', 'yellow'],
      tries: 2,
    });
    expect(right.state.tries).toBe(2);

    const nextRound = resetBowl(right.state, 'purple');
    expect(nextRound).toEqual({
      phase: 'pouring',
      poured: [],
      bowlColor: null,
      request: 'purple',
      tries: 0,
      ingredients: 2,
    });

    const firstTry = tapPot(tapPot(nextRound, 'red').state, 'blue');
    expect(firstTry.event).toEqual({
      kind: 'matched',
      result: 'purple',
      pots: ['red', 'blue'],
      tries: 1,
    });
  });

  it('[AC-04][AC-05] 3-ingredient brew: two pours emit poured with running bowlColor, third emits mixed/matched', () => {
    const free3 = createPotion({ ingredients: 3 });
    const f1 = tapPot(free3, 'red');
    expect(f1.event).toEqual({ kind: 'poured', color: 'red', bowlColor: 'red' });
    expect(f1.state.bowlColor).toBe('red');
    expect(f1.state.phase).toBe('pouring');

    const f2 = tapPot(f1.state, 'yellow');
    expect(f2.event).toEqual({ kind: 'poured', color: 'yellow', bowlColor: 'orange' });
    expect(f2.state.bowlColor).toBe('orange');
    expect(f2.state.phase).toBe('pouring');

    const f3 = tapPot(f2.state, 'white');
    expect(f3.event).toEqual({ kind: 'mixed', result: 'peach', pots: ['red', 'yellow', 'white'] });
    expect(f3.state.bowlColor).toBe('peach');
    expect(f3.state.phase).toBe('mixed');

    const req3 = resetBowl(f3.state, 'lilac', 3);
    expect(req3.ingredients).toBe(3);
    const r1 = tapPot(req3, 'red');
    expect(r1.event).toEqual({ kind: 'poured', color: 'red', bowlColor: 'red' });
    const r2 = tapPot(r1.state, 'blue');
    expect(r2.event).toEqual({ kind: 'poured', color: 'blue', bowlColor: 'purple' });
    const r3 = tapPot(r2.state, 'white');
    expect(r3.event).toEqual({
      kind: 'matched',
      result: 'lilac',
      pots: ['red', 'blue', 'white'],
      tries: 1,
    });
  });

  it('[AC-02] tapPot and resetBowl are immutable and helpers validate color and ingredient inputs', () => {
    const initial = createPotion({ request: 'orange' });
    const initialSnap = structuredClone(initial);

    const r1 = tapPot(initial, 'red');
    expect(initial).toEqual(initialSnap);

    const r1Snap = structuredClone(r1.state);
    const r2 = tapPot(r1.state, 'yellow');
    expect(r1.state).toEqual(r1Snap);

    const r2Snap = structuredClone(r2.state);
    resetBowl(r2.state, 'green');
    expect(r2.state).toEqual(r2Snap);

    expect(() => mixColors('green' as PrimaryColor, 'red')).toThrow();
    expect(() => mixColors('red', 'pink' as PrimaryColor)).toThrow();
    expect(() => mixColors('white' as PrimaryColor, 'red')).toThrow();
    expect(() => mixAll([])).toThrow();
    expect(() => mixAll(['orange' as PotColor])).toThrow();
    expect(() => potsFor('red' as SecondaryColor)).toThrow();
    expect(() => createPotion({ request: 'blue' as RequestColor })).toThrow();
    expect(() => createPotion({ request: 'peach' as RequestColor })).toThrow();
    expect(() => createPotion({ ingredients: 4 })).toThrow();
    expect(() => tapPot(initial, 'orange' as PotColor)).toThrow();
    expect(() => resetBowl(r2.state, 'yellow' as RequestColor)).toThrow();
    expect(() => resetBowl(r2.state, 'green', 1)).toThrow();
  });
});

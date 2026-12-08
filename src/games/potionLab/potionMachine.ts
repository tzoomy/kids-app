export const PRIMARY_COLORS = ['red', 'yellow', 'blue'] as const;
export type PrimaryColor = (typeof PRIMARY_COLORS)[number];

export const SECONDARY_COLORS = ['orange', 'green', 'purple'] as const;
export type SecondaryColor = (typeof SECONDARY_COLORS)[number];

// Base colours listed in game-lines.json; EXTRA_COLORS lines are pending lane J.
export const POTION_COLORS = ['red', 'yellow', 'blue', 'orange', 'green', 'purple'] as const;
export type BasePotionColor = (typeof POTION_COLORS)[number];

export const TONE_POTS = ['white', 'black'] as const;
export const POT_COLORS = [...PRIMARY_COLORS, ...TONE_POTS] as const;
export type PotColor = (typeof POT_COLORS)[number];

export const EXTRA_COLORS = [
  'white',
  'black',
  'grey',
  'brown',
  'pink',
  'peach',
  'lightyellow',
  'lightblue',
  'lightgreen',
  'lilac',
  'darkred',
  'olive',
  'darkblue',
  'darkgreen',
  'darkpurple',
] as const;

export const ALL_POTION_COLORS = [...POTION_COLORS, ...EXTRA_COLORS] as const;
export type PotionColor = (typeof ALL_POTION_COLORS)[number];

export const REQUEST_COLORS = [
  'orange',
  'green',
  'purple',
  'pink',
  'lightblue',
  'lightgreen',
  'lilac',
  'grey',
  'brown',
  'darkblue',
  'darkgreen',
] as const;
export type RequestColor = (typeof REQUEST_COLORS)[number];

export type PotionPhase = 'pouring' | 'mixed';
export const POTION_PHASES: readonly PotionPhase[] = ['pouring', 'mixed'];

export interface PotionState {
  readonly phase: PotionPhase;
  readonly poured: readonly PotColor[];
  readonly bowlColor: PotionColor | null;
  readonly request: RequestColor | null;
  readonly tries: number;
  readonly ingredients: number;
}

export interface CreatePotionOptions {
  request?: RequestColor | null;
  ingredients?: number;
}

export type PotionEvent =
  | { kind: 'poured'; color: PotColor; bowlColor: PotionColor }
  | { kind: 'mixed'; result: PotionColor; pots: readonly PotColor[] }
  | { kind: 'matched'; result: RequestColor; pots: readonly PotColor[]; tries: number }
  | { kind: 'mixed-other'; result: PotionColor; pots: readonly PotColor[]; target: RequestColor; tries: number }
  | { kind: 'busy' };

const MIX_PAIRS: Record<PrimaryColor, Record<PrimaryColor, BasePotionColor>> = {
  red: { red: 'red', yellow: 'orange', blue: 'purple' },
  yellow: { red: 'orange', yellow: 'yellow', blue: 'green' },
  blue: { red: 'purple', yellow: 'green', blue: 'blue' },
};

const TARGET_POTS: Record<SecondaryColor, readonly [PrimaryColor, PrimaryColor]> = {
  orange: ['red', 'yellow'],
  purple: ['red', 'blue'],
  green: ['yellow', 'blue'],
};

const TINT_MAP: Record<BasePotionColor | 'brown', PotionColor> = {
  red: 'pink',
  yellow: 'lightyellow',
  blue: 'lightblue',
  orange: 'peach',
  green: 'lightgreen',
  purple: 'lilac',
  brown: 'brown',
};

const SHADE_MAP: Record<BasePotionColor | 'brown', PotionColor> = {
  red: 'darkred',
  yellow: 'olive',
  blue: 'darkblue',
  orange: 'brown',
  green: 'darkgreen',
  purple: 'darkpurple',
  brown: 'brown',
};

function assertPrimary(color: PrimaryColor): void {
  if (!(PRIMARY_COLORS as readonly string[]).includes(color)) {
    throw new Error(`Unknown primary color: ${String(color)}`);
  }
}

function assertSecondary(color: SecondaryColor): void {
  if (!(SECONDARY_COLORS as readonly string[]).includes(color)) {
    throw new Error(`Unknown secondary color: ${String(color)}`);
  }
}

function assertPot(color: PotColor): void {
  if (!(POT_COLORS as readonly string[]).includes(color)) {
    throw new Error(`Unknown pot color: ${String(color)}`);
  }
}

function assertRequestColor(color: RequestColor): void {
  if (!(REQUEST_COLORS as readonly string[]).includes(color)) {
    throw new Error(`Unknown request color: ${String(color)}`);
  }
}

function assertPotionColor(color: PotionColor): void {
  if (!(ALL_POTION_COLORS as readonly string[]).includes(color)) {
    throw new Error(`Unknown potion color: ${String(color)}`);
  }
}

function assertIngredients(ingredients: number): void {
  if (ingredients !== 2 && ingredients !== 3) {
    throw new Error(`Invalid ingredients count: ${String(ingredients)} (expected 2 or 3)`);
  }
}

/** Order-independent, total, pure mixing rule for any non-empty list of pot colors. */
export function mixAll(pots: readonly PotColor[]): PotionColor {
  if (pots.length === 0) {
    throw new Error('Cannot mix zero pots');
  }
  for (const pot of pots) {
    assertPot(pot);
  }

  const hues = PRIMARY_COLORS.filter((hue) => pots.includes(hue));
  const hasW = pots.includes('white');
  const hasK = pots.includes('black');

  if (hues.length === 0) {
    if (hasW && hasK) return 'grey';
    return hasW ? 'white' : 'black';
  }

  let base: BasePotionColor | 'brown';
  if (hues.length === 1) {
    base = hues[0];
  } else if (hues.length === 2) {
    base = MIX_PAIRS[hues[0]][hues[1]];
  } else {
    base = 'brown';
  }

  if (hasW && hasK) return 'grey';
  if (hasW) return TINT_MAP[base];
  if (hasK) return SHADE_MAP[base];
  return base;
}

/** Symmetric color mix table for the three primaries; same + same keeps its color. */
export function mixColors(a: PrimaryColor, b: PrimaryColor): PotionColor {
  assertPrimary(a);
  assertPrimary(b);
  return mixAll([a, b]);
}

/** Returns the two primary colors that mix into the given secondary target color. */
export function potsFor(target: SecondaryColor): readonly [PrimaryColor, PrimaryColor] {
  assertSecondary(target);
  return TARGET_POTS[target];
}

/**
 * Returns the first multiset of size `ingredients` over `pots` (in `pots` order) whose `mixAll`
 * equals `target`, preferring multisets with the most distinct pot colors first, or `null` if unreachable.
 */
export function recipeFor(target: PotionColor, pots: readonly PotColor[], ingredients: number): PotColor[] | null {
  assertPotionColor(target);
  for (const pot of pots) {
    assertPot(pot);
  }
  if (!Number.isInteger(ingredients) || ingredients < 1 || pots.length === 0) {
    return null;
  }

  let best: PotColor[] | null = null;
  let bestDistinct = -1;
  const current: PotColor[] = [];

  function search(startIdx: number): void {
    if (current.length === ingredients) {
      if (mixAll(current) === target) {
        const distinct = new Set(current).size;
        if (distinct > bestDistinct) {
          best = [...current];
          bestDistinct = distinct;
        }
      }
      return;
    }

    for (let i = startIdx; i < pots.length; i++) {
      current.push(pots[i]);
      search(i);
      current.pop();
    }
  }

  search(0);
  return best;
}

/** Creates an initial pouring state, optionally targeting a request color and ingredient count (2 or 3). */
export function createPotion(opts?: CreatePotionOptions): PotionState {
  const request = opts?.request ?? null;
  if (request !== null) {
    assertRequestColor(request);
  }
  const ingredients = opts?.ingredients ?? 2;
  assertIngredients(ingredients);
  return {
    phase: 'pouring',
    poured: [],
    bowlColor: null,
    request,
    tries: 0,
    ingredients,
  };
}

/** Applies a pot tap without mutating the input state. Never enters a failure phase. */
export function tapPot(state: PotionState, color: PotColor): { state: PotionState; event: PotionEvent } {
  assertPot(color);

  if (state.phase === 'mixed') {
    return { state, event: { kind: 'busy' } };
  }

  const poured = [...state.poured, color];
  const result = mixAll(poured);

  if (poured.length < state.ingredients) {
    return {
      state: { ...state, phase: 'pouring', poured, bowlColor: result },
      event: { kind: 'poured', color, bowlColor: result },
    };
  }

  if (state.request === null) {
    return {
      state: { ...state, phase: 'mixed', poured, bowlColor: result },
      event: { kind: 'mixed', result, pots: poured },
    };
  }

  const tries = state.tries + 1;
  const nextState: PotionState = { ...state, phase: 'mixed', poured, bowlColor: result, tries };
  if (result === state.request) {
    return {
      state: nextState,
      event: { kind: 'matched', result: state.request, pots: poured, tries },
    };
  }

  return {
    state: nextState,
    event: { kind: 'mixed-other', result, pots: poured, target: state.request, tries },
  };
}

/**
 * Empties the bowl for the next mix.
 * Passing `nextRequest` sets a new request (or `null` for free mode) and resets `tries` to 0;
 * omitting it preserves the active request and try count for another attempt.
 * Passing `nextIngredients` replaces `ingredients` (validated as 2 or 3); omitting it preserves `state.ingredients`.
 */
export function resetBowl(
  state: PotionState,
  nextRequest?: RequestColor | null,
  nextIngredients?: number,
): PotionState {
  if (nextIngredients !== undefined) {
    assertIngredients(nextIngredients);
  }
  const ingredients = nextIngredients ?? state.ingredients;

  if (nextRequest !== undefined) {
    if (nextRequest !== null) {
      assertRequestColor(nextRequest);
    }
    return {
      phase: 'pouring',
      poured: [],
      bowlColor: null,
      request: nextRequest,
      tries: 0,
      ingredients,
    };
  }

  return {
    ...state,
    phase: 'pouring',
    poured: [],
    bowlColor: null,
    ingredients,
  };
}

import { describe, expect, it } from 'vitest';
import { SkillSession, buildMeta } from '@/core/adaptive';
import { AdaptiveStore } from '@/core/storage/adaptiveStore';
import type { StorageDriver } from '@/core/storage/store';
import { loadLeisureColouring, loadPotionLab, loadWorlds } from '@/content/loadContent';
import { PotionLabContentSchema } from '@/content/schema';
import potionJson from '@/content/games/potion-lab.json';
import {
  ALL_POTION_COLORS,
  POTION_COLORS,
  POT_COLORS,
  REQUEST_COLORS,
  SECONDARY_COLORS,
  createPotion,
  recipeFor,
  resetBowl,
  tapPot,
  type PotColor,
  type RequestColor,
} from '@/games/potionLab/potionMachine';
import {
  colorLine,
  ingredientsFor,
  introLine,
  namingLine,
  nextRequest,
  planForLevel,
  requestLine,
  trialForMix,
  trialForRequest,
  tryAgainLine,
  visitStartLines,
} from '@/games/potionLab/potionRound';
import { nextRoundLanguage } from '@/games/restaurant/trialTracker';

function memoryDriver(): StorageDriver {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

const content = loadPotionLab();
const meta = buildMeta({
  levelCount: content.adaptive.levels.length,
  tracks: content.adaptive.tracks,
  rules: content.adaptive.rules,
});

function makeSession(track: 'age2' | 'age5'): SkillSession {
  return new SkillSession({
    store: new AdaptiveStore(memoryDriver()),
    profileId: 'p',
    track,
    world: content.world,
    gameId: content.id,
    meta,
    today: () => '2026-11-13',
    random: () => 0.3,
  });
}

function playFreeMix(session: SkillSession, lang: 'en' | 'fr'): void {
  let state = createPotion();
  state = tapPot(state, 'red').state;
  const { event } = tapPot(state, 'yellow');
  if (event.kind !== 'mixed') throw new Error('Expected mixed event in free mode');
  session.record(lang, trialForMix(event));
}

function playRequest(
  session: SkillSession,
  lang: 'en' | 'fr',
  target: RequestColor,
  missFirst: boolean,
  hinted = false,
  pots: readonly PotColor[] = POT_COLORS,
  ingredients: 2 | 3 = 2,
): void {
  let state = createPotion({ request: target, ingredients });
  if (missFirst) {
    // Mixing same pot repeatedly never hits a RequestColor target.
    const wrongPot = pots[0];
    let cur = state;
    let lastEvent = tapPot(cur, wrongPot).event;
    cur = tapPot(cur, wrongPot).state;
    for (let i = 1; i < ingredients; i++) {
      const res = tapPot(cur, wrongPot);
      cur = res.state;
      lastEvent = res.event;
    }
    expect(lastEvent.kind).toBe('mixed-other');
    state = resetBowl(cur);
  }
  const recipe = recipeFor(target, pots, ingredients);
  if (!recipe) throw new Error(`No recipe for ${target}`);
  let cur = state;
  let lastEvent: ReturnType<typeof tapPot>['event'] | null = null;
  for (const pot of recipe) {
    const res = tapPot(cur, pot);
    cur = res.state;
    lastEvent = res.event;
  }
  if (lastEvent?.kind !== 'matched') throw new Error('Expected matched event');
  session.record(lang, trialForRequest(lastEvent, hinted));
}

describe('Potion Lab: levels, adaptive trials, voice lines and content', () => {
  it('[AC-04] free mode naming produces the French color name for every color; guidance is French', () => {
    expect(introLine(content, 'free')).toMatchObject({ lineId: 'potion.intro.free.fr', lang: 'fr' });

    for (const color of ALL_POTION_COLORS) {
      for (const lang of ['en', 'fr'] as const) {
        expect(colorLine(content, color, lang)).toEqual({
          lineId: `potion.color.${color}.${lang}`,
          lang,
          text: content.colors[color][lang],
        });
      }
      expect(namingLine(content, color)).toEqual({
        lineId: `potion.color.${color}.fr`,
        lang: 'fr',
        text: content.colors[color].fr,
      });
    }

    expect(nextRoundLanguage(null, true, 'fr')).toBe('fr');
    expect(nextRoundLanguage(null, true, 'en')).toBe('en');
    expect(['en', 'fr']).toContain(nextRoundLanguage(null, true, 'both', () => 0.8));

    expect(visitStartLines(content, { includeIntro: true, mode: 'free', request: null, learningLang: 'fr' })).toEqual([
      introLine(content, 'free'),
    ]);
    expect(visitStartLines(content, { includeIntro: false, mode: 'free', request: null, learningLang: 'fr' })).toEqual(
      [],
    );
  });

  it('[AC-05] request mode helpers: nextRequest never repeats the previous color; requestLine and tryAgainLine cover all REQUEST_COLORS in en and fr', () => {
    for (const prev of [null, ...SECONDARY_COLORS] as const) {
      for (const r of [0, 0.25, 0.5, 0.75, 0.99]) {
        const picked = nextRequest(prev, () => r);
        expect(SECONDARY_COLORS).toContain(picked);
        if (prev !== null) expect(picked).not.toBe(prev);
      }
    }

    const customTargets: readonly RequestColor[] = ['pink', 'lightblue', 'grey', 'darkblue'];
    for (const prev of [null, ...customTargets] as const) {
      for (const r of [0, 0.3, 0.7, 0.99]) {
        const picked = nextRequest(prev, () => r, customTargets);
        expect(customTargets).toContain(picked);
        if (prev !== null) expect(picked).not.toBe(prev);
      }
    }
    expect(nextRequest('orange', () => 0, ['orange'])).toBe('orange');

    expect(introLine(content, 'request')).toMatchObject({ lineId: 'potion.intro.request.fr', lang: 'fr' });
    expect(
      visitStartLines(content, { includeIntro: true, mode: 'request', request: 'green', learningLang: 'fr' }),
    ).toEqual([introLine(content, 'request'), requestLine(content, 'green')]);
    expect(
      visitStartLines(content, { includeIntro: false, mode: 'request', request: 'orange', learningLang: 'fr' }),
    ).toEqual([requestLine(content, 'orange')]);

    for (const target of REQUEST_COLORS) {
      for (const lang of ['en', 'fr'] as const) {
        const req = requestLine(content, target, lang);
        expect(req.lineId).toBe(`potion.request.${target}.${lang}`);
        expect(req.lang).toBe(lang);
        expect(req.text.trim().length).toBeGreaterThan(0);

        const retry = tryAgainLine(content, target, lang);
        expect(retry.lineId).toBe(`potion.tryAgain.${target}.${lang}`);
        expect(retry.lang).toBe(lang);
        expect(retry.text.trim().length).toBeGreaterThan(0);
      }

      expect(tryAgainLine(content, target, 'fr').text).toMatch(/^Bravo ! Maintenant, essayons de faire (du|de l')/);
      expect(requestLine(content, target, 'fr').text).toMatch(/^Peux-tu faire (du|de l').+\?$/);
      expect(requestLine(content, target, 'en').text).toMatch(/^Can you make .+\?$/);
      expect(tryAgainLine(content, target, 'en').text).toMatch(/^Lovely! Now let's try to make .+\.$/);
    }

    expect(planForLevel(undefined)).toEqual({
      mode: 'free',
      mixesPerStar: 3,
      audioOnly: false,
      hintPulse: true,
      pots: ['red', 'yellow', 'blue'],
      ingredients: 2,
      targets: ['orange', 'green', 'purple'],
    });

    expect(planForLevel(content.adaptive.levels[0])).toEqual({
      mode: 'free',
      mixesPerStar: 3,
      audioOnly: false,
      hintPulse: true,
      pots: ['red', 'yellow', 'blue'],
      ingredients: 2,
      targets: ['orange', 'green', 'purple'],
    });
    expect(planForLevel(content.adaptive.levels[1])).toEqual({
      mode: 'free',
      mixesPerStar: 3,
      audioOnly: false,
      hintPulse: true,
      pots: ['red', 'yellow', 'blue', 'white'],
      ingredients: 2,
      targets: ['orange', 'green', 'purple'],
    });
    expect(planForLevel(content.adaptive.levels[2])).toEqual({
      mode: 'request',
      mixesPerStar: 3,
      audioOnly: false,
      hintPulse: true,
      pots: ['red', 'yellow', 'blue'],
      ingredients: 2,
      targets: ['orange', 'green', 'purple'],
    });
    expect(planForLevel(content.adaptive.levels[3])).toEqual({
      mode: 'request',
      mixesPerStar: 3,
      audioOnly: false,
      hintPulse: true,
      pots: ['red', 'yellow', 'blue', 'white'],
      ingredients: 2,
      targets: ['orange', 'green', 'purple', 'pink', 'lightblue'],
    });
    expect(planForLevel(content.adaptive.levels[4])).toEqual({
      mode: 'request',
      mixesPerStar: 3,
      audioOnly: false,
      hintPulse: false,
      pots: ['red', 'yellow', 'blue', 'white', 'black'],
      ingredients: 2,
      targets: ['pink', 'lightblue', 'grey', 'darkblue', 'purple'],
    });
    expect(planForLevel(content.adaptive.levels[5])).toEqual({
      mode: 'request',
      mixesPerStar: 3,
      audioOnly: false,
      hintPulse: true,
      pots: ['red', 'yellow', 'blue', 'white'],
      ingredients: 3,
      targets: ['brown', 'lightgreen', 'lilac', 'orange'],
    });
    expect(planForLevel(content.adaptive.levels[6])).toEqual({
      mode: 'request',
      mixesPerStar: 3,
      audioOnly: false,
      hintPulse: false,
      pots: ['red', 'yellow', 'blue', 'white', 'black'],
      ingredients: 3,
      targets: ['brown', 'lightgreen', 'lilac', 'darkgreen', 'grey', 'darkblue'],
    });
    expect(planForLevel(content.adaptive.levels[7])).toEqual({
      mode: 'request',
      mixesPerStar: 3,
      audioOnly: true,
      hintPulse: false,
      pots: ['red', 'yellow', 'blue', 'white', 'black'],
      ingredients: 3,
      targets: ['brown', 'lightgreen', 'lilac', 'pink', 'lightblue', 'grey', 'darkblue', 'darkgreen'],
    });
  });

  it('[AC-06] trialForMix is always clean; trialForRequest is clean only on a first-try unhinted match', () => {
    expect(trialForMix({ kind: 'mixed', result: 'orange', pots: ['red', 'yellow'] })).toEqual({
      itemId: 'orange',
      firstTryCorrect: true,
      hinted: false,
    });

    expect(
      trialForRequest({ kind: 'matched', result: 'green', pots: ['yellow', 'blue'], tries: 1 }, false),
    ).toEqual({
      itemId: 'green',
      firstTryCorrect: true,
      hinted: false,
    });

    expect(
      trialForRequest({ kind: 'matched', result: 'green', pots: ['yellow', 'blue'], tries: 1 }, true),
    ).toEqual({
      itemId: 'green',
      firstTryCorrect: true,
      hinted: true,
    });

    expect(
      trialForRequest({ kind: 'matched', result: 'purple', pots: ['red', 'blue'], tries: 2 }, false),
    ).toEqual({
      itemId: 'purple',
      firstTryCorrect: false,
      hinted: false,
    });
  });

  it('[AC-06] adaptive steps: age 2 stays in free L1-L2; age 5 starts at L3, rises every 2 clean trials, and drops after misses', () => {
    const age2 = makeSession('age2');
    expect(age2.level('fr')).toBe(1);
    for (let i = 0; i < 3; i++) playFreeMix(age2, 'fr');
    expect(age2.level('fr')).toBe(2);
    for (let i = 0; i < 3; i++) playFreeMix(age2, 'fr');
    expect(age2.level('fr')).toBe(2);
    expect(planForLevel(content.adaptive.levels[age2.level('fr') - 1]).mode).toBe('free');

    const age5 = makeSession('age5');
    expect(age5.level('en')).toBe(3);

    // Round 1 (trialsPerRound=3, maxChangesPerRound=1, upCleanStreak=2): L3 -> L4 on trial 2
    playRequest(age5, 'en', 'orange', false);
    playRequest(age5, 'en', 'green', false);
    expect(age5.level('en')).toBe(4);
    playRequest(age5, 'en', 'pink', false);

    // Round 2: L4 -> L5 on trial 4; trial 6 hits streak=2 at round cap, re-fires on trial 7 -> L6
    playRequest(age5, 'en', 'lightblue', false);
    expect(age5.level('en')).toBe(5);
    playRequest(age5, 'en', 'grey', false);
    playRequest(age5, 'en', 'darkblue', false);
    expect(age5.level('en')).toBe(5);

    playRequest(age5, 'en', 'brown', false, false, POT_COLORS, 3);
    expect(age5.level('en')).toBe(6);

    // Round 3 continues (trials 8-9), then trial 10 raises L6 -> L7
    playRequest(age5, 'en', 'lightgreen', false, false, POT_COLORS, 3);
    playRequest(age5, 'en', 'lilac', false, false, POT_COLORS, 3);
    playRequest(age5, 'en', 'darkgreen', false, false, POT_COLORS, 3);
    expect(age5.level('en')).toBe(7);

    // Round 4 continues (trials 11-12), then trial 13 raises L7 -> L8 (audio-only)
    playRequest(age5, 'en', 'brown', false, false, POT_COLORS, 3);
    playRequest(age5, 'en', 'lightgreen', false, false, POT_COLORS, 3);
    playRequest(age5, 'en', 'darkgreen', false, false, POT_COLORS, 3);
    expect(age5.level('en')).toBe(8);
    expect(planForLevel(content.adaptive.levels[age5.level('en') - 1]).audioOnly).toBe(true);

    // 2 missed requests drop L8 -> L7 (applied at round boundary since L7 -> L8 used Round 5's change)
    playRequest(age5, 'en', 'brown', true, false, POT_COLORS, 3);
    playRequest(age5, 'en', 'darkgreen', true, false, POT_COLORS, 3);
    expect(age5.level('en')).toBe(7);
  });

  it('[AC-07] content validates; all 21 colors have non-empty he, en, fr names; tracks, reachability and monotonic ladder hold; rejects invalid content', () => {
    expect(() => PotionLabContentSchema.parse(potionJson)).not.toThrow();
    expect(content.id).toBe('potion-lab');
    expect(content.world).toBe('science-world');
    expect(content.earnsLeisure).toBe(true);
    expect(content.languages).toEqual(['en', 'fr']);
    expect(loadWorlds().worlds.find((w) => w.id === 'science-world')?.status).toBe('open');

    const paletteById = new Map(loadLeisureColouring().palette.map((c) => [c.id, c.hex]));
    for (const color of ALL_POTION_COLORS) {
      const entry = content.colors[color];
      expect(entry.he.trim().length, color).toBeGreaterThan(0);
      expect(entry.en.trim().length, color).toBeGreaterThan(0);
      expect(entry.fr.trim().length, color).toBeGreaterThan(0);
      expect(entry.hex, color).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
    for (const color of POTION_COLORS) {
      expect(content.colors[color].hex).toBe(paletteById.get(color));
    }

    // Track bounds and age2/age5 invariants
    expect(content.adaptive.tracks.age2).toEqual({ start: 1, min: 1, max: 2 });
    expect(content.adaptive.tracks.age5).toEqual({ start: 3, min: 1, max: 8 });
    for (const idx of [0, 1]) {
      const plan = planForLevel(content.adaptive.levels[idx]);
      expect(plan.mode).toBe('free');
      expect(plan.pots.length).toBeLessThanOrEqual(4);
    }

    // Every request level's targets are reachable with its pots and ingredients
    for (const level of content.adaptive.levels) {
      const plan = planForLevel(level);
      if (plan.mode === 'request') {
        for (const target of plan.targets) {
          expect(recipeFor(target, plan.pots, plan.ingredients), `${target} at ${plan.pots.join(',')}/${plan.ingredients}`).not.toBeNull();
        }
      }
    }

    // Ladder L3..L8 is monotonic in difficulty (ingredients & audioOnly never decrease; each step raises difficulty)
    const requestPlans = content.adaptive.levels.slice(2).map(planForLevel);
    for (let i = 1; i < requestPlans.length; i++) {
      const prev = requestPlans[i - 1];
      const curr = requestPlans[i];
      expect(curr.ingredients).toBeGreaterThanOrEqual(prev.ingredients);
      expect(Number(curr.audioOnly)).toBeGreaterThanOrEqual(Number(prev.audioOnly));
      const harder =
        curr.ingredients > prev.ingredients ||
        (curr.audioOnly && !prev.audioOnly) ||
        curr.pots.length > prev.pots.length ||
        (!curr.hintPulse && prev.hintPulse);
      expect(harder).toBe(true);
    }

    // Device bug 2026-12-09: a 2-colour target (orange on L6) showed 3 bowl pips, so the child had to pick one colour
    // twice. A request needs one pick per distinct colour of its recipe.
    const expected: Record<string, string[]> = {
      L6: ['orange'],
      L7: ['grey', 'darkblue'],
      L8: ['pink', 'lightblue', 'grey', 'darkblue'],
    };
    content.adaptive.levels.forEach((level, idx) => {
      const plan = planForLevel(level);
      if (plan.mode !== 'request') return;
      const twoColour = expected[`L${idx + 1}`] ?? [];
      for (const target of plan.targets) {
        const picks = ingredientsFor(plan, target);
        expect(picks, `L${idx + 1} ${target}`).toBe(twoColour.includes(target) ? 2 : plan.ingredients);
        // The request stays reachable with exactly `picks` pours, using distinct pots.
        const recipe = recipeFor(target, plan.pots, picks);
        expect(recipe, `L${idx + 1} ${target} recipe`).not.toBeNull();
        expect(new Set(recipe).size).toBe(picks);
      }
      expect(ingredientsFor(plan, null)).toBe(plan.ingredients);
    });

    const withEmptyName = structuredClone(potionJson);
    withEmptyName.colors.green.fr = '';
    expect(() => PotionLabContentSchema.parse(withEmptyName)).toThrow();

    const withBlankName = structuredClone(potionJson);
    withBlankName.colors.red.he = '   ';
    expect(() => PotionLabContentSchema.parse(withBlankName)).toThrow();

    const withBadEnName = structuredClone(potionJson);
    withBadEnName.colors.blue.en = '';
    expect(() => PotionLabContentSchema.parse(withBadEnName)).toThrow();

    const withBadAudioOnly = {
      ...potionJson,
      adaptive: {
        tracks: { age2: { start: 1, min: 1, max: 1 }, age5: { start: 1, min: 1, max: 1 } },
        levels: [{ support: 'audio-only', extra: { mode: 'free', mixesPerStar: 3 } }],
      },
    };
    expect(() => PotionLabContentSchema.parse(withBadAudioOnly)).toThrow();

    const withBadPots = structuredClone(potionJson);
    withBadPots.adaptive.levels[0].extra.pots = 'red,red';
    expect(() => PotionLabContentSchema.parse(withBadPots)).toThrow();

    const withBadIngredients = structuredClone(potionJson);
    withBadIngredients.adaptive.levels[0].extra.ingredients = 4;
    expect(() => PotionLabContentSchema.parse(withBadIngredients)).toThrow();

    const withBadTargets = structuredClone(potionJson);
    withBadTargets.adaptive.levels[2].extra.targets = 'orange,red';
    expect(() => PotionLabContentSchema.parse(withBadTargets)).toThrow();
  });
});

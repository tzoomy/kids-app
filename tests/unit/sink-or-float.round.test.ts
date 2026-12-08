import { describe, expect, it } from 'vitest';
import { SkillSession, buildMeta } from '@/core/adaptive';
import { AdaptiveStore } from '@/core/storage/adaptiveStore';
import type { StorageDriver } from '@/core/storage/store';
import { loadSinkOrFloat, loadWorlds } from '@/content/loadContent';
import { SinkOrFloatContentSchema } from '@/content/schema';
import sinkFloatJson from '@/content/games/sink-or-float.json';
import {
  FLOAT_OBJECT_IDS,
  FLOAT_OBJECTS,
  OBJECT_FLOATS,
  createSinkFloat,
  offerFor,
  outcomeFor,
  tapObject,
  tapPrediction,
  type FloatObjectId,
} from '@/games/sinkFloat/sinkFloatMachine';
import {
  askLine,
  introLine,
  letsSeeLine,
  namingLine,
  planForLevel,
  questionLine,
  resultLearningLine,
  trialForDrop,
  trialForPrediction,
  visitStartLines,
} from '@/games/sinkFloat/sinkFloatRound';
import { nextRoundLanguage } from '@/games/restaurant/trialTracker';

function memoryDriver(): StorageDriver {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

const content = loadSinkOrFloat();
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
    today: () => '2026-11-14',
    random: () => 0.3,
  });
}

function playFreeDrop(session: SkillSession, lang: 'en' | 'fr', objectId: FloatObjectId = 'ball'): void {
  const state = createSinkFloat({ mode: 'free', offered: ['ball', 'stone', 'leaf'] });
  const { event } = tapObject(state, objectId);
  if (event.kind !== 'dropped') throw new Error('Expected dropped event');
  session.record(lang, trialForDrop(event));
}

function playPrediction(
  session: SkillSession,
  lang: 'en' | 'fr',
  objectId: FloatObjectId,
  correct: boolean,
  hinted = false,
): void {
  const state = createSinkFloat({ mode: 'predict', offered: [objectId, objectId === 'stone' ? 'ball' : 'stone', 'key'] as [FloatObjectId, FloatObjectId, FloatObjectId] });
  const asked = tapObject(state, objectId).state;
  const realOutcome = OBJECT_FLOATS[objectId] ? 'floats' : 'sinks';
  const guess = correct ? realOutcome : realOutcome === 'floats' ? 'sinks' : 'floats';
  const { event } = tapPrediction(asked, guess);
  if (event.kind !== 'revealed') throw new Error('Expected revealed event');
  session.record(lang, trialForPrediction(event, hinted));
}

function playPick(session: SkillSession, lang: 'en' | 'fr', rng: () => number = () => 0.3): void {
  const offered = offerFor(FLOAT_OBJECTS, null, rng);
  const state = createSinkFloat({ mode: 'odd', offered });
  const qualifying = offered.find((id) => outcomeFor(id) === state.target)!;
  const { event } = tapObject(state, qualifying);
  if (event.kind !== 'revealed') throw new Error('Expected revealed event');
  session.record(lang, trialForPrediction(event, false));
}

describe('Sink or Float: levels, adaptive trials, voice lines and content', () => {
  it('[AC-04] free mode naming produces the French result phrase for every object; guidance is French', () => {
    expect(introLine(content, 'free')).toMatchObject({ lineId: 'sinkFloat.intro.free.fr', lang: 'fr' });
    expect(visitStartLines(content, { includeIntro: true, mode: 'free' })).toEqual([introLine(content, 'free')]);
    expect(visitStartLines(content, { includeIntro: false, mode: 'free' })).toEqual([]);

    for (const id of FLOAT_OBJECT_IDS) {
      const outcome = OBJECT_FLOATS[id] ? 'floats' : 'sinks';
      for (const lang of ['en', 'fr'] as const) {
        const learnReq = resultLearningLine(content, outcome, lang);
        expect(learnReq).toEqual({
          lineId: `sinkFloat.result.${outcome}.${lang}`,
          lang,
          text: content.outcomes[outcome][lang],
        });
      }
      expect(namingLine(content, id)).toEqual(resultLearningLine(content, outcome, 'fr'));
    }

    expect(nextRoundLanguage(null, true, 'fr')).toBe('fr');
    expect(nextRoundLanguage(null, true, 'en')).toBe('en');
    expect(['en', 'fr']).toContain(nextRoundLanguage(null, true, 'both', () => 0.8));
  });

  it('[AC-05] predict mode helpers: intro, ask, letsSee lines and the 6 level plans match the spec', () => {
    expect(introLine(content, 'predict')).toMatchObject({ lineId: 'sinkFloat.intro.predict.fr', lang: 'fr' });
    expect(visitStartLines(content, { includeIntro: true, mode: 'predict' })).toEqual([introLine(content, 'predict')]);
    expect(visitStartLines(content, { includeIntro: false, mode: 'predict' })).toEqual([]);
    expect(askLine(content)).toMatchObject({ lineId: 'sinkFloat.ask.fr', lang: 'fr' });
    expect(letsSeeLine(content)).toEqual({
      lineId: 'sinkFloat.letsSee.fr',
      lang: 'fr',
      text: content.linesFr.letsSee,
    });

    const expectedPlans = [
      { mode: 'free', dropsPerStar: 3, audioOnly: false, hintPulse: true },
      { mode: 'odd', dropsPerStar: 3, audioOnly: false, hintPulse: true },
      { mode: 'predict', dropsPerStar: 3, audioOnly: false, hintPulse: true },
      { mode: 'find', dropsPerStar: 3, audioOnly: false, hintPulse: false },
      { mode: 'predict', dropsPerStar: 3, audioOnly: true, hintPulse: false },
      { mode: 'odd', dropsPerStar: 3, audioOnly: true, hintPulse: false },
    ];
    expect(content.adaptive.levels).toHaveLength(6);
    expect(content.adaptive.levels.map((level) => planForLevel(level))).toEqual(expectedPlans);
  });

  it('[AC-10] [AC-11] pick mode lines: intro and question ids and texts, en present, visit start lines', () => {
    expect(introLine(content, 'odd')).toMatchObject({
      lineId: 'sinkFloat.intro.odd.fr',
      lang: 'fr',
      text: "Un seul objet n'est pas comme les autres. Trouve-le !",
    });
    expect(introLine(content, 'find')).toMatchObject({
      lineId: 'sinkFloat.intro.find.fr',
      lang: 'fr',
      text: 'Écoute bien, et trouve le bon objet !',
    });

    expect(questionLine('odd', 'floats')).toEqual({
      lineId: 'sinkFloat.odd.floats.fr',
      lang: 'fr',
      text: 'Un seul objet va flotter. Lequel ?',
    });
    expect(questionLine('odd', 'sinks')).toEqual({
      lineId: 'sinkFloat.odd.sinks.fr',
      lang: 'fr',
      text: 'Un seul objet va couler. Lequel ?',
    });
    expect(questionLine('find', 'floats')).toEqual({
      lineId: 'sinkFloat.find.floats.fr',
      lang: 'fr',
      text: 'Trouve un objet qui flotte !',
    });
    expect(questionLine('find', 'sinks')).toEqual({
      lineId: 'sinkFloat.find.sinks.fr',
      lang: 'fr',
      text: 'Trouve un objet qui coule !',
    });

    expect(introLine(content, 'odd', 'en').text.length).toBeGreaterThan(0);
    expect(introLine(content, 'find', 'en').text.length).toBeGreaterThan(0);
    for (const mode of ['odd', 'find'] as const) {
      for (const target of ['floats', 'sinks'] as const) {
        expect(questionLine(mode, target, 'en').text.length).toBeGreaterThan(0);
      }
    }

    expect(visitStartLines(content, { includeIntro: true, mode: 'odd', target: 'floats' })).toEqual([
      introLine(content, 'odd'),
      questionLine('odd', 'floats'),
    ]);
    expect(visitStartLines(content, { includeIntro: false, mode: 'odd', target: 'floats' })).toEqual([
      questionLine('odd', 'floats'),
    ]);
  });

  it('[AC-06] trialForDrop is always clean; trialForPrediction is clean only on a right unhinted prediction', () => {
    expect(trialForDrop({ kind: 'dropped', objectId: 'apple', outcome: 'floats' })).toEqual({
      itemId: 'apple',
      firstTryCorrect: true,
      hinted: false,
    });

    expect(
      trialForPrediction(
        { kind: 'revealed', objectId: 'stone', guess: 'sinks', outcome: 'sinks', correct: true },
        false,
      ),
    ).toEqual({
      itemId: 'stone',
      firstTryCorrect: true,
      hinted: false,
    });

    expect(
      trialForPrediction(
        { kind: 'revealed', objectId: 'stone', guess: 'sinks', outcome: 'sinks', correct: true },
        true,
      ),
    ).toEqual({
      itemId: 'stone',
      firstTryCorrect: true,
      hinted: true,
    });

    expect(
      trialForPrediction(
        { kind: 'revealed', objectId: 'apple', guess: 'sinks', outcome: 'floats', correct: false },
        false,
      ),
    ).toEqual({
      itemId: 'apple',
      firstTryCorrect: false,
      hinted: false,
    });
  });

  it('[AC-06] adaptive steps: age 2 stays at L1; age 5 starts at L2, rises after clean predictions, and drops after wrong ones', () => {
    const age2 = makeSession('age2');
    expect(age2.level('fr')).toBe(1);
    for (let i = 0; i < 6; i++) playFreeDrop(age2, 'fr');
    expect(age2.level('fr')).toBe(1);
    expect(planForLevel(content.adaptive.levels[age2.level('fr') - 1]).mode).toBe('free');

    const age5 = makeSession('age5');
    expect(age5.level('en')).toBe(2);

    // 2 clean right predictions raise L2 -> L3 (predict)
    playPrediction(age5, 'en', 'ball', true);
    playPrediction(age5, 'en', 'leaf', true);
    expect(age5.level('en')).toBe(3);
    expect(planForLevel(content.adaptive.levels[age5.level('en') - 1]).mode).toBe('predict');

    // 2 wrong predictions drop L3 -> L2 (odd)
    playPrediction(age5, 'en', 'ball', false);
    playPrediction(age5, 'en', 'leaf', false);
    expect(age5.level('en')).toBe(2);
    expect(planForLevel(content.adaptive.levels[age5.level('en') - 1]).mode).toBe('odd');

    // 2 more wrong predictions drop L2 -> L1 (free)
    playPrediction(age5, 'en', 'apple', false);
    playPrediction(age5, 'en', 'stone', false);
    expect(age5.level('en')).toBe(1);
    expect(planForLevel(content.adaptive.levels[age5.level('en') - 1]).mode).toBe('free');
  });

  it('[AC-12] ladder: 6 levels, age 2 stays at L1, age 5 starts at L2 (odd) and climbs to L6 without exceeding it', () => {
    expect(content.adaptive.levels).toHaveLength(6);
    expect(meta.rules.upCleanStreak).toBe(2);
    expect(content.adaptive.tracks.age2).toEqual({ start: 1, min: 1, max: 1 });
    expect(content.adaptive.tracks.age5).toEqual({ start: 2, min: 1, max: 6 });

    const age2 = makeSession('age2');
    for (let i = 0; i < 12; i++) playFreeDrop(age2, 'fr');
    expect(age2.level('fr')).toBe(1);

    const age5 = makeSession('age5');
    expect(age5.level('fr')).toBe(2);
    expect(planForLevel(content.adaptive.levels[1]).mode).toBe('odd');
    playPick(age5, 'fr');
    playPick(age5, 'fr');
    expect(age5.level('fr')).toBe(3);

    let max = age5.level('fr');
    for (let i = 0; i < 20; i++) {
      playPick(age5, 'fr');
      max = Math.max(max, age5.level('fr'));
    }
    expect(max).toBe(6);
    expect(age5.level('fr')).toBeLessThanOrEqual(6);
  });

  it('[AC-07] content validates; every object has non-empty he, en, fr names and expected floats flag; rejects invalid content', () => {
    expect(() => SinkOrFloatContentSchema.parse(sinkFloatJson)).not.toThrow();
    expect(content.id).toBe('sink-or-float');
    expect(content.world).toBe('science-world');
    expect(content.earnsLeisure).toBe(true);
    expect(content.languages).toEqual(['en', 'fr']);
    expect(loadWorlds().worlds.find((w) => w.id === 'science-world')?.status).toBe('open');

    for (const id of FLOAT_OBJECT_IDS) {
      const obj = content.objects.find((o) => o.id === id);
      expect(obj).toBeDefined();
      expect(obj!.floats).toBe(OBJECT_FLOATS[id]);
      expect(obj!.he.trim().length).toBeGreaterThan(0);
      expect(obj!.en.trim().length).toBeGreaterThan(0);
      expect(obj!.fr.trim().length).toBeGreaterThan(0);
    }

    const withEmptyFr = structuredClone(sinkFloatJson);
    withEmptyFr.objects[0].fr = '';
    expect(() => SinkOrFloatContentSchema.parse(withEmptyFr)).toThrow();

    const withBlankHe = structuredClone(sinkFloatJson);
    withBlankHe.objects[1].he = '   ';
    expect(() => SinkOrFloatContentSchema.parse(withBlankHe)).toThrow();

    const withEmptyEn = structuredClone(sinkFloatJson);
    withEmptyEn.objects[2].en = '';
    expect(() => SinkOrFloatContentSchema.parse(withEmptyEn)).toThrow();

    const withBadAudioOnly = {
      ...sinkFloatJson,
      adaptive: {
        tracks: { age2: { start: 1, min: 1, max: 1 }, age5: { start: 1, min: 1, max: 1 } },
        levels: [{ support: 'audio-only', extra: { mode: 'free', dropsPerStar: 3 } }],
      },
    };
    expect(() => SinkOrFloatContentSchema.parse(withBadAudioOnly)).toThrow();
  });
});

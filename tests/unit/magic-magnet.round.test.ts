import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SkillSession, buildMeta } from '@/core/adaptive';
import { AdaptiveStore } from '@/core/storage/adaptiveStore';
import type { StorageDriver } from '@/core/storage/store';
import { loadMagicMagnet, loadWorlds } from '@/content/loadContent';
import { MagicMagnetContentSchema } from '@/content/schema';
import magnetJson from '@/content/games/magic-magnet.json';
import { ART_MANIFEST } from '@/assets/art/manifest';
import {
  createMagnetRound,
  predict,
  touch,
} from '@/games/magicMagnet/magnetMachine';
import {
  askLines,
  introLine,
  oddIntroLine,
  pickCollectRoundObjects,
  pickOddRoundObjects,
  pickRoundObjects,
  planForLevel,
  questionLines,
  reactionLines,
  rightLine,
  roundStartLines,
  surpriseLine,
  testLine,
  trialForCollect,
  trialForOdd,
  trialForReveal,
  trialForTouch,
  wordLine,
} from '@/games/magicMagnet/magnetRound';
import { nextRoundLanguage } from '@/games/restaurant/trialTracker';

function memoryDriver(): StorageDriver {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

function createLcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const content = loadMagicMagnet();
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

function playFreeTouch(session: SkillSession, lang: 'en' | 'fr', id: string): void {
  session.record(lang, trialForTouch(id));
}

function playPredictTrial(
  session: SkillSession,
  lang: 'en' | 'fr',
  obj: { id: string; metal: boolean },
  correct: boolean,
  hinted = false,
): void {
  const other = content.objects.find((o) => o.id !== obj.id && o.metal !== obj.metal)!;
  let state = createMagnetRound({ mode: 'predict', objects: [obj, other] });
  state = predict(state, correct ? obj.metal : !obj.metal).state;
  const { event } = touch(state, obj.id);
  if (event.kind !== 'revealed') throw new Error('Expected revealed event');
  session.record(lang, trialForReveal(event, hinted));
}

describe('Magic Magnet: levels, adaptive trials, voice lines and content', () => {
  it('[AC-04] every object produces a learning-language word and sticks/notSticks lines; guidance is French', () => {
    expect(introLine(content, 'free')).toMatchObject({ lineId: 'magnet.intro.free.fr', lang: 'fr' });
    expect(introLine(content, 'predict')).toMatchObject({ lineId: 'magnet.intro.predict.fr', lang: 'fr' });
    expect(testLine(content)).toMatchObject({ lineId: 'magnet.test.fr', lang: 'fr' });
    expect(rightLine(content)).toEqual({
      lineId: 'magnet.right.fr',
      lang: 'fr',
      text: content.linesFr.right,
    });
    expect(surpriseLine(content)).toEqual({
      lineId: 'magnet.surprise.fr',
      lang: 'fr',
      text: content.linesFr.surprise,
    });

    for (const obj of content.objects) {
      for (const lang of ['en', 'fr'] as const) {
        const expectedResult = obj.metal
          ? { lineId: `magnet.sticks.${lang}`, lang, text: content.resultWords.sticks[lang] }
          : { lineId: `magnet.notSticks.${lang}`, lang, text: content.resultWords.notSticks[lang] };

        expect(reactionLines(content, obj.id, lang)).toEqual([
          { lineId: `magnet.word.${obj.id}.${lang}`, lang, text: obj[lang] },
          expectedResult,
        ]);
        expect(askLines(content, obj.id, lang)).toHaveLength(1);
        expect(askLines(content, obj.id, lang)[0].lineId).toBe(`magnet.ask.${obj.id}.${lang}`);
        expect(wordLine(content, obj.id, lang)).toEqual({
          lineId: `magnet.word.${obj.id}.${lang}`,
          lang,
          text: obj[lang],
        });
      }
    }

    expect(() => reactionLines(content, 'unknown', 'en')).toThrow();
    expect(() => askLines(content, 'unknown', 'fr')).toThrow();
    expect(nextRoundLanguage(null, true, 'fr')).toBe('fr');
    expect(nextRoundLanguage(null, true, 'en')).toBe('en');
  });

  it('[AC-04] roundStartLines plays intro on first round of a visit (plus target ask in predict mode) and omits intro on later rounds', () => {
    expect(
      roundStartLines(content, {
        includeIntro: true,
        mode: 'free',
        targetId: null,
        lang: 'fr',
        audioOnly: false,
      }),
    ).toEqual([introLine(content, 'free')]);

    expect(
      roundStartLines(content, {
        includeIntro: false,
        mode: 'free',
        targetId: null,
        lang: 'fr',
        audioOnly: false,
      }),
    ).toEqual([]);

    expect(
      roundStartLines(content, {
        includeIntro: true,
        mode: 'predict',
        targetId: 'nail',
        lang: 'fr',
        audioOnly: false,
      }),
    ).toEqual([introLine(content, 'predict'), ...askLines(content, 'nail', 'fr')]);

    expect(
      roundStartLines(content, {
        includeIntro: false,
        mode: 'predict',
        targetId: 'nail',
        lang: 'fr',
        audioOnly: false,
      }),
    ).toEqual(askLines(content, 'nail', 'fr'));

    expect(
      roundStartLines(content, {
        includeIntro: true,
        mode: 'predict',
        targetId: 'nail',
        lang: 'fr',
        audioOnly: true,
      }),
    ).toEqual([introLine(content, 'predict'), wordLine(content, 'nail', 'fr')]);

    expect(questionLines(content, 'ball', 'en', false)).toEqual(askLines(content, 'ball', 'en'));
    expect(questionLines(content, 'ball', 'fr', true)).toEqual([wordLine(content, 'ball', 'fr')]);
  });

  it('[AC-06] planForLevel matches L1..L6 difficulty curve', () => {
    expect(content.adaptive.levels).toHaveLength(6);
    expect(planForLevel(content.adaptive.levels[0])).toEqual({
      mode: 'free',
      objectCount: 4,
      audioOnly: false,
      hintPulse: true,
    });
    expect(planForLevel(content.adaptive.levels[1])).toEqual({
      mode: 'predict',
      objectCount: 4,
      audioOnly: false,
      hintPulse: true,
    });
    expect(planForLevel(content.adaptive.levels[2])).toEqual({
      mode: 'odd',
      objectCount: 4,
      audioOnly: false,
      hintPulse: true,
    });
    expect(planForLevel(content.adaptive.levels[3])).toEqual({
      mode: 'predict',
      objectCount: 5,
      audioOnly: false,
      hintPulse: false,
    });
    expect(planForLevel(content.adaptive.levels[4])).toEqual({
      mode: 'collect',
      objectCount: 6,
      audioOnly: false,
      hintPulse: true,
    });
    expect(planForLevel(content.adaptive.levels[5])).toEqual({
      mode: 'predict',
      objectCount: 5,
      audioOnly: true,
      hintPulse: false,
    });
  });

  it('[AC-06] trialForTouch is always clean; trialForReveal is clean only when correct and unhinted', () => {
    expect(trialForTouch('nail')).toEqual({
      itemId: 'nail',
      firstTryCorrect: true,
      hinted: false,
    });

    expect(
      trialForReveal({ kind: 'revealed', id: 'nail', sticks: true, correct: true, roundComplete: false }, false),
    ).toEqual({
      itemId: 'nail',
      firstTryCorrect: true,
      hinted: false,
    });

    expect(
      trialForReveal({ kind: 'revealed', id: 'nail', sticks: true, correct: true, roundComplete: false }, true),
    ).toEqual({
      itemId: 'nail',
      firstTryCorrect: true,
      hinted: true,
    });

    expect(
      trialForReveal({ kind: 'revealed', id: 'ball', sticks: false, correct: false, roundComplete: false }, false),
    ).toEqual({
      itemId: 'ball',
      firstTryCorrect: false,
      hinted: false,
    });
  });

  it('[AC-06] adaptive steps: age 2 stays at L1; age 5 starts at L2, rises after upCleanStreak=2 trials up to L6, and drops after misses', () => {
    const age2 = makeSession('age2');
    expect(age2.level('fr')).toBe(1);
    for (const obj of content.objects.slice(0, 6)) {
      playFreeTouch(age2, 'fr', obj.id);
    }
    expect(age2.level('fr')).toBe(1);
    expect(planForLevel(content.adaptive.levels[age2.level('fr') - 1]).mode).toBe('free');

    const age5 = makeSession('age5');
    expect(age5.level('en')).toBe(2);

    // upCleanStreak: 2 clean unhinted predictions raise L2 -> L3 (odd) -> L4 (predict 5) -> L5 (collect 6) -> L6 (audioOnly)
    // Note: default maxChangesPerRound=1 with trialsPerRound=3, so each round boundary resets changesInRound.
    playPredictTrial(age5, 'en', content.objects[0], true, false);
    playPredictTrial(age5, 'en', content.objects[1], true, false);
    expect(age5.level('en')).toBe(3);
    expect(planForLevel(content.adaptive.levels[age5.level('en') - 1]).mode).toBe('odd');

    // Finish round (trial 3) with a hinted trial (no change), then 2 clean odd trials raise L3 -> L4.
    age5.record('en', trialForOdd('ball', true, true));
    age5.record('en', trialForOdd('paperclip', true, false));
    age5.record('en', trialForOdd('leaf', true, false));
    expect(age5.level('en')).toBe(4);
    expect(planForLevel(content.adaptive.levels[age5.level('en') - 1]).mode).toBe('predict');

    // Finish round (1 trial), then 2 clean trials raise L4 -> L5 (collect)
    playPredictTrial(age5, 'en', content.objects[2], true, true);
    age5.record('en', trialForCollect('paperclip', true, false));
    age5.record('en', trialForCollect('nail', true, false));
    expect(age5.level('en')).toBe(5);
    expect(planForLevel(content.adaptive.levels[age5.level('en') - 1]).mode).toBe('collect');

    // Finish round (1 trial), then 2 clean trials raise L5 -> L6 (audio-only)
    age5.record('en', trialForCollect('ball', false, false));
    playPredictTrial(age5, 'en', content.objects[3], true, false);
    playPredictTrial(age5, 'en', content.objects[4], true, false);
    expect(age5.level('en')).toBe(6);
    expect(planForLevel(content.adaptive.levels[age5.level('en') - 1]).audioOnly).toBe(true);

    // 2 wrong predictions drop L6 -> L5 (finish round first)
    playPredictTrial(age5, 'en', content.objects[0], true, true);
    playPredictTrial(age5, 'en', content.objects[0], false, false);
    playPredictTrial(age5, 'en', content.objects[4], false, false);
    expect(age5.level('en')).toBe(5);

    // Drop back down through L4 -> L3 -> L2 -> L1 (free)
    for (const expectedLevel of [4, 3, 2, 1]) {
      playPredictTrial(age5, 'en', content.objects[1], true, true);
      playPredictTrial(age5, 'en', content.objects[2], false, false);
      playPredictTrial(age5, 'en', content.objects[5], false, false);
      expect(age5.level('en')).toBe(expectedLevel);
    }
    expect(planForLevel(content.adaptive.levels[age5.level('en') - 1]).mode).toBe('free');
  });

  it('[AC-07] content validates; every object has non-empty he/en/fr/reactHe/askHe and valid art in ART_MANIFEST; rounds have metal + non-metal and never repeat the same set', () => {
    expect(() => MagicMagnetContentSchema.parse(magnetJson)).not.toThrow();
    expect(content.id).toBe('magic-magnet');
    expect(content.world).toBe('science-world');
    expect(content.earnsLeisure).toBe(true);
    expect(content.languages).toEqual(['en', 'fr']);
    expect(loadWorlds().worlds.find((w) => w.id === 'science-world')?.status).toBe('open');

    const manifestByKey = new Map(ART_MANIFEST.map((e) => [e.key, e]));
    expect(manifestByKey.has('magnet-magnet')).toBe(true);
    const magnetEntry = manifestByKey.get('magnet-magnet')!;
    expect(fs.existsSync(path.join('public', magnetEntry.url))).toBe(true);

    for (const obj of content.objects) {
      expect(obj.he.trim().length).toBeGreaterThan(0);
      expect(obj.en.trim().length).toBeGreaterThan(0);
      expect(obj.fr.trim().length).toBeGreaterThan(0);
      const entry = manifestByKey.get(obj.art);
      expect(entry, `art manifest entry for ${obj.art}`).toBeDefined();
      expect(fs.existsSync(path.join('public', entry!.url)), `SVG file for ${obj.art}`).toBe(true);
    }

    // pickRoundObjects: always at least 1 metal & 1 non-metal, deterministic, never same id set twice in a row.
    for (const count of [4, 5]) {
      let prev: string[] | null = null;
      const rngA = createLcg(42);
      const rngB = createLcg(42);
      for (let round = 0; round < 10; round++) {
        const pickedA = pickRoundObjects(content.objects, count, prev, rngA);
        const pickedB = pickRoundObjects(content.objects, count, prev, rngB);
        expect(pickedA.map((o) => o.id)).toEqual(pickedB.map((o) => o.id));
        expect(pickedA).toHaveLength(count);
        expect(pickedA.some((o) => o.metal)).toBe(true);
        expect(pickedA.some((o) => !o.metal)).toBe(true);
        if (prev !== null) {
          const prevSorted = [...prev].sort();
          const curSorted = pickedA.map((o) => o.id).sort();
          expect(curSorted).not.toEqual(prevSorted);
        }
        prev = pickedA.map((o) => o.id);
      }
    }

    // Reject invalid content.
    const withBlankName = structuredClone(magnetJson);
    withBlankName.objects[0].fr = '   ';
    expect(() => MagicMagnetContentSchema.parse(withBlankName)).toThrow();

    const withBlankButton = structuredClone(magnetJson);
    withBlankButton.linesFr.buttonSticks = '';
    expect(() => MagicMagnetContentSchema.parse(withBlankButton)).toThrow();

    const withDupId = structuredClone(magnetJson);
    withDupId.objects[1].id = withDupId.objects[0].id;
    expect(() => MagicMagnetContentSchema.parse(withDupId)).toThrow();

    const withTooFewMetal = structuredClone(magnetJson);
    withTooFewMetal.objects[1].metal = false;
    withTooFewMetal.objects[2].metal = false;
    withTooFewMetal.objects[3].metal = false;
    expect(() => MagicMagnetContentSchema.parse(withTooFewMetal)).toThrow();

    const withBadAudioOnly = {
      ...magnetJson,
      adaptive: {
        tracks: { age2: { start: 1, min: 1, max: 1 }, age5: { start: 1, min: 1, max: 1 } },
        levels: [{ support: 'audio-only', extra: { mode: 'free', objectCount: 4 } }],
      },
    };
    expect(() => MagicMagnetContentSchema.parse(withBadAudioOnly)).toThrow();
  });

  it('[AC-11] odd mode: picks 1-metal or 1-non-metal subsets deterministically without repeating, builds sticks/notSticks intro lines, and grades first-touch trials', () => {
    let sawOneMetal = false;
    let sawOneNonMetal = false;
    let prev: string[] | null = null;
    const rngA = createLcg(123);
    const rngB = createLcg(123);
    for (let round = 0; round < 16; round++) {
      const a = pickOddRoundObjects(content.objects, 4, prev, rngA);
      const b = pickRoundObjects(content.objects, 4, prev, rngB, 'odd');
      expect(a.map((o) => o.id)).toEqual(b.map((o) => o.id));
      expect(a).toHaveLength(4);
      const metals = a.filter((o) => o.metal).length;
      const nonMetals = a.filter((o) => !o.metal).length;
      expect(metals === 1 || nonMetals === 1).toBe(true);
      if (metals === 1) sawOneMetal = true;
      if (nonMetals === 1) sawOneNonMetal = true;
      if (prev !== null) {
        expect(a.map((o) => o.id).sort()).not.toEqual([...prev].sort());
      }
      prev = a.map((o) => o.id);
    }
    expect(sawOneMetal).toBe(true);
    expect(sawOneNonMetal).toBe(true);

    expect(oddIntroLine(content, true, 'fr')).toEqual({
      lineId: 'magnet.intro.odd.sticks.fr',
      lang: 'fr',
      text: "Trouve le seul objet qui colle à l'aimant !",
    });
    expect(oddIntroLine(content, false, 'fr')).toEqual({
      lineId: 'magnet.intro.odd.notSticks.fr',
      lang: 'fr',
      text: "Trouve le seul objet qui ne colle pas à l'aimant !",
    });
    expect(oddIntroLine(content, true, 'en').lineId).toBe('magnet.intro.odd.sticks.en');
    expect(oddIntroLine(content, false, 'en').lineId).toBe('magnet.intro.odd.notSticks.en');
    expect(roundStartLines(content, { includeIntro: false, mode: 'odd', oddMetal: false, lang: 'fr', audioOnly: false })).toEqual([
      oddIntroLine(content, false, 'fr'),
    ]);

    expect(trialForOdd('paperclip', true, false)).toEqual({ itemId: 'paperclip', firstTryCorrect: true, hinted: false });
    expect(trialForOdd('paperclip', false, false)).toEqual({ itemId: 'paperclip', firstTryCorrect: false, hinted: false });
    expect(trialForOdd('paperclip', true, true)).toEqual({ itemId: 'paperclip', firstTryCorrect: true, hinted: true });
  });

  it('[AC-12] collect mode: picks >=3 metal and >=1 non-metal subsets deterministically without repeating, builds collect goal line, and grades per-touch trials', () => {
    let prev: string[] | null = null;
    const rngA = createLcg(999);
    const rngB = createLcg(999);
    for (let round = 0; round < 12; round++) {
      const a = pickCollectRoundObjects(content.objects, 6, prev, rngA);
      const b = pickRoundObjects(content.objects, 6, prev, rngB, 'collect');
      expect(a.map((o) => o.id)).toEqual(b.map((o) => o.id));
      expect(a).toHaveLength(6);
      expect(a.filter((o) => o.metal).length).toBeGreaterThanOrEqual(3);
      expect(a.filter((o) => !o.metal).length).toBeGreaterThanOrEqual(1);
      if (prev !== null) {
        expect(a.map((o) => o.id).sort()).not.toEqual([...prev].sort());
      }
      prev = a.map((o) => o.id);
    }

    expect(introLine(content, 'collect', 'fr')).toEqual({
      lineId: 'magnet.intro.collect.fr',
      lang: 'fr',
      text: "Ramasse tous les objets qui collent à l'aimant !",
    });
    expect(introLine(content, 'collect', 'en')).toEqual({
      lineId: 'magnet.intro.collect.en',
      lang: 'en',
      text: 'Collect all the objects that stick to the magnet!',
    });
    expect(roundStartLines(content, { includeIntro: false, mode: 'collect', lang: 'fr', audioOnly: false })).toEqual([
      introLine(content, 'collect', 'fr'),
    ]);

    expect(trialForCollect('nail', true, false)).toEqual({ itemId: 'nail', firstTryCorrect: true, hinted: false });
    expect(trialForCollect('book', false, false)).toEqual({ itemId: 'book', firstTryCorrect: false, hinted: false });
  });

  it('[AC-13] 10 objects include book & teddy, tracks and upCleanStreak=2 match spec, and schema rejects invalid odd/collect levels', () => {
    expect(content.objects).toHaveLength(10);
    expect(content.objects.find((o) => o.id === 'book')).toMatchObject({ metal: false, art: 'item-book', fr: 'livre' });
    expect(content.objects.find((o) => o.id === 'teddy')).toMatchObject({ metal: false, art: 'item-teddy', fr: 'nounours' });
    expect(content.adaptive.tracks.age2).toEqual({ start: 1, min: 1, max: 1 });
    expect(content.adaptive.tracks.age5).toEqual({ start: 2, min: 1, max: 6 });
    expect(content.adaptive.rules?.upCleanStreak).toBe(2);

    const badOddCount = {
      ...magnetJson,
      adaptive: {
        tracks: { age2: { start: 1, min: 1, max: 1 }, age5: { start: 1, min: 1, max: 1 } },
        levels: [{ support: 'picture-audio', extra: { mode: 'odd', objectCount: 2 } }],
      },
    };
    expect(() => MagicMagnetContentSchema.parse(badOddCount)).toThrow();

    const badOddTooBig = {
      ...magnetJson,
      adaptive: {
        tracks: { age2: { start: 1, min: 1, max: 1 }, age5: { start: 1, min: 1, max: 1 } },
        levels: [{ support: 'picture-audio', extra: { mode: 'odd', objectCount: 8 } }],
      },
    };
    expect(() => MagicMagnetContentSchema.parse(badOddTooBig)).toThrow();

    const badCollectCount = {
      ...magnetJson,
      adaptive: {
        tracks: { age2: { start: 1, min: 1, max: 1 }, age5: { start: 1, min: 1, max: 1 } },
        levels: [{ support: 'picture-audio', extra: { mode: 'collect', objectCount: 3 } }],
      },
    };
    expect(() => MagicMagnetContentSchema.parse(badCollectCount)).toThrow();

    const badCollectMetal = structuredClone(magnetJson);
    badCollectMetal.objects[1].metal = false;
    badCollectMetal.objects[2].metal = false;
    expect(() => MagicMagnetContentSchema.parse(badCollectMetal)).toThrow();

    const badOddAudioOnly = {
      ...magnetJson,
      adaptive: {
        tracks: { age2: { start: 1, min: 1, max: 1 }, age5: { start: 1, min: 1, max: 1 } },
        levels: [{ support: 'audio-only', extra: { mode: 'odd', objectCount: 4 } }],
      },
    };
    expect(() => MagicMagnetContentSchema.parse(badOddAudioOnly)).toThrow();
  });
});

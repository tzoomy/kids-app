// Pure helpers for Magic Magnet (docs/specs/magic-magnet.md): level plan, round selection, adaptive trials, and voice lines.
// No Phaser, no DOM, so unit tests import this module directly.
import type { LevelDescriptor, MagicMagnetContent, MagnetObject } from '../../content/schema';
import type { TrialResult } from '../../core/adaptive';
import type { SpeechRequest } from '../../core/audio/types';
import type { Lang } from '../templates/choiceServe';
import type { MagnetEvent, MagnetMode } from './magnetMachine';

export interface MagnetPlan {
  mode: MagnetMode;
  objectCount: number;
  /** L4: the target is only named in the learning language, with no glow ring. */
  audioOnly: boolean;
  /** L2: idle hint pulses both prediction buttons; L3+: no button pulse. */
  hintPulse: boolean;
}

const DEFAULT_OBJECT_COUNT = 4;

/** Reads the game-specific levers of one level (`extra.mode`, `extra.objectCount`, `extra.hintPulse`, `support`). */
export function planForLevel(level: LevelDescriptor | undefined): MagnetPlan {
  const rawMode = level?.extra?.mode;
  const mode: MagnetMode =
    rawMode === 'predict' || rawMode === 'odd' || rawMode === 'collect' ? rawMode : 'free';
  const rawCount = level?.extra?.objectCount;
  const objectCount =
    typeof rawCount === 'number' && Number.isInteger(rawCount) && rawCount >= 2 ? rawCount : DEFAULT_OBJECT_COUNT;
  const audioOnly = level?.support === 'audio-only';
  const hintPulse = !audioOnly && level?.extra?.hintPulse !== false;
  return { mode, objectCount, audioOnly, hintPulse };
}

function sameIdSet(subset: readonly MagnetObject[], previousIds: readonly string[]): boolean {
  if (subset.length !== previousIds.length) return false;
  const prev = new Set(previousIds);
  if (prev.size !== subset.length) return false;
  return subset.every((o) => prev.has(o.id));
}

function subsetsByPredicate(
  objects: readonly MagnetObject[],
  count: number,
  accept: (metalCount: number, nonMetalCount: number) => boolean,
): MagnetObject[][] {
  const out: MagnetObject[][] = [];
  const current: MagnetObject[] = [];
  const walk = (start: number, metalCount: number, nonMetalCount: number) => {
    if (current.length === count) {
      if (accept(metalCount, nonMetalCount)) out.push([...current]);
      return;
    }
    const needed = count - current.length;
    for (let i = start; i <= objects.length - needed; i++) {
      const obj = objects[i];
      current.push(obj);
      walk(i + 1, metalCount + (obj.metal ? 1 : 0), nonMetalCount + (obj.metal ? 0 : 1));
      current.pop();
    }
  };
  walk(0, 0, 0);
  return out;
}

function randIndex(length: number, rng: () => number): number {
  const raw = Math.floor(Math.max(0, Math.min(0.999999999999, rng())) * length);
  return Math.min(length - 1, raw);
}

function excludePrevious(
  subsets: readonly MagnetObject[][],
  count: number,
  previousIds?: readonly string[] | null,
): MagnetObject[][] {
  const prev = previousIds ?? [];
  if (prev.length !== count) return [...subsets];
  const filtered = subsets.filter((s) => !sameIdSet(s, prev));
  return filtered.length > 0 ? filtered : [...subsets];
}

function shuffleChosen(chosen: MagnetObject[], rng: () => number): MagnetObject[] {
  // Deterministic Fisher-Yates shuffle so table positions and predict order vary.
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = randIndex(i + 1, rng);
    const tmp = chosen[i];
    chosen[i] = chosen[j];
    chosen[j] = tmp;
  }
  return chosen;
}

/**
 * Picks `count` objects for an odd-one-out round: either 1 metal + (count - 1) non-metals
 * or 1 non-metal + (count - 1) metals. Balances polarities when both are available, never
 * repeats `previousIds` when another valid set exists, and is deterministic with `rng`.
 */
export function pickOddRoundObjects(
  objects: readonly MagnetObject[],
  count: number,
  previousIds?: readonly string[] | null,
  rng: () => number = Math.random,
): MagnetObject[] {
  if (count < 3 || count > objects.length) {
    throw new Error(`Invalid odd round object count ${count} for ${objects.length} objects`);
  }
  const oneMetal = subsetsByPredicate(objects, count, (m, nm) => m === 1 && nm === count - 1);
  const oneNonMetal = subsetsByPredicate(objects, count, (m, nm) => nm === 1 && m === count - 1);
  if (oneMetal.length === 0 && oneNonMetal.length === 0) {
    throw new Error(`No valid odd-one-out subset of ${count} objects`);
  }
  const prev = previousIds ?? [];
  const filterPrev = (list: MagnetObject[][]) =>
    prev.length === count ? list.filter((s) => !sameIdSet(s, prev)) : list;
  let metalPool = filterPrev(oneMetal);
  let nonMetalPool = filterPrev(oneNonMetal);
  if (metalPool.length === 0 && nonMetalPool.length === 0) {
    metalPool = oneMetal;
    nonMetalPool = oneNonMetal;
  }
  const pool =
    metalPool.length > 0 && nonMetalPool.length > 0
      ? rng() < 0.5
        ? metalPool
        : nonMetalPool
      : metalPool.length > 0
        ? metalPool
        : nonMetalPool;
  return shuffleChosen([...pool[randIndex(pool.length, rng)]], rng);
}

/**
 * Picks `count` objects for a collect round: at least 3 metal and at least 1 non-metal object.
 * Never repeats `previousIds` when another valid set exists; deterministic with `rng`.
 */
export function pickCollectRoundObjects(
  objects: readonly MagnetObject[],
  count: number,
  previousIds?: readonly string[] | null,
  rng: () => number = Math.random,
): MagnetObject[] {
  if (count < 4 || count > objects.length) {
    throw new Error(`Invalid collect round object count ${count} for ${objects.length} objects`);
  }
  const allValid = subsetsByPredicate(objects, count, (m, nm) => m >= 3 && nm >= 1);
  if (allValid.length === 0) {
    throw new Error(`No valid collect subset of ${count} objects contains at least 3 metal and 1 non-metal items`);
  }
  const pool = excludePrevious(allValid, count, previousIds);
  return shuffleChosen([...pool[randIndex(pool.length, rng)]], rng);
}

/**
 * Picks `count` objects for `mode` (default `'free'`).
 * Never repeats the exact id set of `previousIds` when another valid set exists; deterministic with `rng`.
 */
export function pickRoundObjects(
  objects: readonly MagnetObject[],
  count: number,
  previousIds?: readonly string[] | null,
  rng: () => number = Math.random,
  mode: MagnetMode = 'free',
): MagnetObject[] {
  if (mode === 'odd') return pickOddRoundObjects(objects, count, previousIds, rng);
  if (mode === 'collect') return pickCollectRoundObjects(objects, count, previousIds, rng);
  if (count < 2 || count > objects.length) {
    throw new Error(`Invalid round object count ${count} for ${objects.length} objects`);
  }
  const allValid = subsetsByPredicate(objects, count, (m, nm) => m >= 1 && nm >= 1);
  if (allValid.length === 0) {
    throw new Error(`No valid subset of ${count} objects contains both metal and non-metal items`);
  }
  const pool = excludePrevious(allValid, count, previousIds);
  return shuffleChosen([...pool[randIndex(pool.length, rng)]], rng);
}

/** Free-mode adaptive trial: every touched object is one clean exposure trial. */
export function trialForTouch(id: string): TrialResult {
  return { itemId: id, firstTryCorrect: true, hinted: false };
}

/** Odd-mode adaptive trial: one trial per round, clean only if the first touched object was the odd one and no hint fired. */
export function trialForOdd(id: string, firstTouchWasOdd: boolean, hinted: boolean): TrialResult {
  return { itemId: id, firstTryCorrect: firstTouchWasOdd, hinted };
}

/** Collect-mode adaptive trial: per touch, clean only for metal touches (non-metal is not-clean, still no penalty). */
export function trialForCollect(id: string, metal: boolean, hinted = false): TrialResult {
  return { itemId: id, firstTryCorrect: metal, hinted };
}

/** Predict-mode adaptive trial: clean only when the prediction matched the truth and the idle hint did not fire. */
export function trialForReveal(
  event: Extract<MagnetEvent, { kind: 'revealed' }>,
  hinted: boolean,
): TrialResult {
  return {
    itemId: event.id,
    firstTryCorrect: event.correct,
    hinted,
  };
}

function findContentObject(content: MagicMagnetContent, id: string): MagnetObject {
  const obj = content.objects.find((o) => o.id === id);
  if (!obj) {
    throw new Error(`Unknown magic-magnet object id: ${String(id)}`);
  }
  return obj;
}

/** Object word in the active learning language (`en` or `fr`). */
export function wordLine(content: MagicMagnetContent, id: string, lang: Lang): SpeechRequest {
  const obj = findContentObject(content, id);
  return {
    lineId: `magnet.word.${obj.id}.${lang}`,
    lang,
    text: obj[lang],
  };
}

/** Reaction sequence after touching an object: the object word, then "sticks / doesn't stick" (French). */
export function reactionLines(
  content: MagicMagnetContent,
  id: string,
  lang: Lang = 'fr',
): [SpeechRequest, SpeechRequest] {
  const obj = findContentObject(content, id);
  const resultWord = obj.metal
    ? { lineId: `magnet.sticks.${lang}`, lang, text: content.resultWords.sticks[lang] }
    : { lineId: `magnet.notSticks.${lang}`, lang, text: content.resultWords.notSticks[lang] };
  return [wordLine(content, obj.id, lang), resultWord];
}

/** French definite article of each object (agreement for « Est-ce que le trombone … » / « la vis … »). */
const FR_ARTICLE: Record<string, 'le' | 'la'> = {
  paperclip: 'le',
  nail: 'le',
  screw: 'la',
  'bottle-cap': 'la',
  ball: 'la',
  leaf: 'la',
  feather: 'la',
  apple: 'la',
  book: 'le',
  teddy: 'le',
};

/** Predict question: ONE French sentence that already names the object (no word line). */
export function askTaskLine(content: MagicMagnetContent, id: string, lang: Lang = 'fr'): SpeechRequest {
  const obj = findContentObject(content, id);
  if (lang === 'en') {
    return { lineId: `magnet.ask.${obj.id}.en`, lang, text: `Will the ${obj.en} stick to the magnet?` };
  }
  const article = FR_ARTICLE[obj.id];
  if (!article) throw new Error(`No French article for magic-magnet object: ${obj.id}`);
  return { lineId: `magnet.ask.${obj.id}.fr`, lang, text: `Est-ce que ${article} ${obj.fr} va coller à l'aimant ?` };
}

/** Predict question lines: one French sentence (both age tracks). */
export function askLines(content: MagicMagnetContent, id: string, lang: Lang = 'fr'): SpeechRequest[] {
  return [askTaskLine(content, id, lang)];
}

/** Predict-mode question lines for `id`: word-only on L4 (`audioOnly`), otherwise the French ask. */
export function questionLines(content: MagicMagnetContent, id: string, lang: Lang, audioOnly: boolean): SpeechRequest[] {
  return audioOnly ? [wordLine(content, id, lang)] : askLines(content, id, lang);
}

export interface RoundStartLineOptions {
  includeIntro: boolean;
  mode: MagnetMode;
  targetId?: string | null;
  oddMetal?: boolean | null;
  lang: Lang | null;
  audioOnly: boolean;
}

/** Voice lines spoken at the start of a round: intro/goal line and first predict question when applicable. */
export function roundStartLines(
  content: MagicMagnetContent,
  opts: RoundStartLineOptions,
): SpeechRequest[] {
  const lines: SpeechRequest[] = [];
  const lang = opts.lang ?? 'fr';
  if (opts.mode === 'odd') {
    lines.push(oddIntroLine(content, opts.oddMetal === true, lang));
  } else if (opts.mode === 'collect') {
    lines.push(introLine(content, 'collect', lang));
  } else if (opts.includeIntro) {
    lines.push(introLine(content, opts.mode, lang));
  }
  if (opts.mode === 'predict' && opts.lang && opts.targetId) {
    lines.push(...questionLines(content, opts.targetId, opts.lang, opts.audioOnly));
  }
  return lines;
}

const INTRO_TEXT: Record<Lang, Record<'free' | 'predict' | 'collect', string>> = {
  en: {
    free: "Let's find out what sticks to the magnet! Drag the magnet.",
    predict: "Let's guess what will stick to the magnet, then we'll check!",
    collect: 'Collect all the objects that stick to the magnet!',
  },
  fr: {
    free: "Découvrons ce qui colle à l'aimant ! Fais glisser l'aimant.",
    predict: "Devinons ce qui va coller à l'aimant, puis nous vérifierons !",
    collect: "Ramasse tous les objets qui collent à l'aimant !",
  },
};
const ODD_INTRO_TEXT: Record<Lang, Record<'sticks' | 'notSticks', string>> = {
  en: {
    sticks: 'Find the only object that sticks to the magnet!',
    notSticks: "Find the only object that doesn't stick to the magnet!",
  },
  fr: {
    sticks: "Trouve le seul objet qui colle à l'aimant !",
    notSticks: "Trouve le seul objet qui ne colle pas à l'aimant !",
  },
};
const TEST_TEXT: Record<Lang, string> = {
  en: "Let's check! Bring the magnet close.",
  fr: "Vérifions ! Approche l'aimant.",
};

/** Goal line for an odd-one-out round (asks for the one metal or the one non-metal object). */
export function oddIntroLine(
  _content: MagicMagnetContent,
  oddMetal: boolean,
  lang: Lang = 'fr',
): SpeechRequest {
  const variant = oddMetal ? 'sticks' : 'notSticks';
  return { lineId: `magnet.intro.odd.${variant}.${lang}`, lang, text: ODD_INTRO_TEXT[lang][variant] };
}

/** Intro line for free, predict, collect, or odd mode (French on both age tracks). */
export function introLine(
  content: MagicMagnetContent,
  mode: MagnetMode,
  lang: Lang = 'fr',
  oddMetal = true,
): SpeechRequest {
  if (mode === 'odd') return oddIntroLine(content, oddMetal, lang);
  return { lineId: `magnet.intro.${mode}.${lang}`, lang, text: INTRO_TEXT[lang][mode] };
}

/** Prompt after a prediction is chosen ("Vérifions ! Approche l'aimant."). */
export function testLine(_content: MagicMagnetContent, lang: Lang = 'fr'): SpeechRequest {
  return { lineId: `magnet.test.${lang}`, lang, text: TEST_TEXT[lang] };
}

/** French feedback line for a matching prediction. */
export function rightLine(content: MagicMagnetContent): SpeechRequest {
  return { lineId: 'magnet.right.fr', lang: 'fr', text: content.linesFr.right };
}

/** French feedback line for a non-matching prediction ("Oh, quelle surprise !"). */
export function surpriseLine(content: MagicMagnetContent): SpeechRequest {
  return { lineId: 'magnet.surprise.fr', lang: 'fr', text: content.linesFr.surprise };
}

/** French hud-help text, spoken and shown on the help card (device fr-FR TTS until a clip is recorded). */
export const MAGNET_HELP_FR = {
  lineId: 'magnet.help.fr',
  text: "Fais glisser l'aimant vers les objets sur la table pour découvrir ce qui colle. Dans le jardin des grands, on devine d'abord, puis on vérifie.",
} as const;

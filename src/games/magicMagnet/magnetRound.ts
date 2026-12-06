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
  const mode: MagnetMode = level?.extra?.mode === 'predict' ? 'predict' : 'free';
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

function validSubsets(objects: readonly MagnetObject[], count: number): MagnetObject[][] {
  const out: MagnetObject[][] = [];
  const current: MagnetObject[] = [];
  const walk = (start: number, hasMetal: boolean, hasNonMetal: boolean) => {
    if (current.length === count) {
      if (hasMetal && hasNonMetal) out.push([...current]);
      return;
    }
    const needed = count - current.length;
    for (let i = start; i <= objects.length - needed; i++) {
      const obj = objects[i];
      current.push(obj);
      walk(i + 1, hasMetal || obj.metal, hasNonMetal || !obj.metal);
      current.pop();
    }
  };
  walk(0, false, false);
  return out;
}

function randIndex(length: number, rng: () => number): number {
  const raw = Math.floor(Math.max(0, Math.min(0.999999999999, rng())) * length);
  return Math.min(length - 1, raw);
}

/**
 * Picks `count` objects with at least one metal and one non-metal object.
 * Never repeats the exact id set of `previousIds` when another valid set exists; deterministic with `rng`.
 */
export function pickRoundObjects(
  objects: readonly MagnetObject[],
  count: number,
  previousIds?: readonly string[] | null,
  rng: () => number = Math.random,
): MagnetObject[] {
  if (count < 2 || count > objects.length) {
    throw new Error(`Invalid round object count ${count} for ${objects.length} objects`);
  }
  const allValid = validSubsets(objects, count);
  if (allValid.length === 0) {
    throw new Error(`No valid subset of ${count} objects contains both metal and non-metal items`);
  }
  const prev = previousIds ?? [];
  const withoutPrev = prev.length === count ? allValid.filter((s) => !sameIdSet(s, prev)) : allValid;
  const pool = withoutPrev.length > 0 ? withoutPrev : allValid;
  const chosen = [...pool[randIndex(pool.length, rng)]];

  // Deterministic Fisher-Yates shuffle so table positions and predict order vary.
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = randIndex(i + 1, rng);
    const tmp = chosen[i];
    chosen[i] = chosen[j];
    chosen[j] = tmp;
  }
  return chosen;
}

/** Free-mode adaptive trial: every touched object is one clean exposure trial. */
export function trialForTouch(id: string): TrialResult {
  return { itemId: id, firstTryCorrect: true, hinted: false };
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
  lang: Lang | null;
  audioOnly: boolean;
}

/** Voice lines spoken at the start of a round: optional visit intro, plus the first predict question in predict mode. */
export function roundStartLines(
  content: MagicMagnetContent,
  opts: RoundStartLineOptions,
): SpeechRequest[] {
  const lines: SpeechRequest[] = [];
  if (opts.includeIntro) lines.push(introLine(content, opts.mode, opts.lang ?? 'fr'));
  if (opts.mode === 'predict' && opts.lang && opts.targetId) {
    lines.push(...questionLines(content, opts.targetId, opts.lang, opts.audioOnly));
  }
  return lines;
}

const INTRO_TEXT: Record<Lang, Record<MagnetMode, string>> = {
  en: {
    free: "Let's find out what sticks to the magnet! Drag the magnet.",
    predict: "Let's guess what will stick to the magnet, then we'll check!",
  },
  fr: {
    free: "Découvrons ce qui colle à l'aimant ! Fais glisser l'aimant.",
    predict: "Devinons ce qui va coller à l'aimant, puis nous vérifierons !",
  },
};
const TEST_TEXT: Record<Lang, string> = {
  en: "Let's check! Bring the magnet close.",
  fr: "Vérifions ! Approche l'aimant.",
};

/** Intro line for the start of a visit in free or predict mode (French on both age tracks). */
export function introLine(_content: MagicMagnetContent, mode: MagnetMode, lang: Lang = 'fr'): SpeechRequest {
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

// Pure helpers for Potion Lab (docs/specs/potion-lab.md): level plan, adaptive trials, requests and voice lines.
// No Phaser, no DOM, so unit tests import this module directly.
import type { LevelDescriptor, PotionLabContent } from '../../content/schema';
import type { TrialResult } from '../../core/adaptive';
import type { SpeechLang, SpeechRequest } from '../../core/audio/types';
import type { Lang } from '../templates/choiceServe';
import {
  POT_COLORS,
  PRIMARY_COLORS,
  REQUEST_COLORS,
  SECONDARY_COLORS,
  recipeFor,
  type PotColor,
  type PotionColor,
  type PotionEvent,
  type RequestColor,
} from './potionMachine';

export type PotionMode = 'free' | 'request';

export interface PotionPlan {
  mode: PotionMode;
  mixesPerStar: number;
  /** Audio-only: the request is spoken only, with no target color swatch. */
  audioOnly: boolean;
  /** Idle hint pulses matching pots when true. */
  hintPulse: boolean;
  pots: PotColor[];
  ingredients: 2 | 3;
  targets: RequestColor[];
}

const DEFAULT_MIXES_PER_STAR = 3;

function parseList<T extends string>(raw: unknown, allowed: readonly T[], fallback: readonly T[]): T[] {
  if (typeof raw !== 'string') return [...fallback];
  const parsed = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is T => (allowed as readonly string[]).includes(s));
  return parsed.length > 0 ? parsed : [...fallback];
}

/**
 * Reads the game-specific levers of one level
 * (`extra.mode`, `extra.mixesPerStar`, `extra.hintPulse`, `extra.pots`, `extra.ingredients`, `extra.targets`, `support`).
 */
export function planForLevel(level: LevelDescriptor | undefined): PotionPlan {
  const mode: PotionMode = level?.extra?.mode === 'request' ? 'request' : 'free';
  const rawMixes = level?.extra?.mixesPerStar;
  const mixesPerStar =
    typeof rawMixes === 'number' && Number.isInteger(rawMixes) && rawMixes >= 1 ? rawMixes : DEFAULT_MIXES_PER_STAR;
  const audioOnly = level?.support === 'audio-only';
  const hintPulse = !audioOnly && level?.extra?.hintPulse !== false;
  const pots = parseList(level?.extra?.pots, POT_COLORS, PRIMARY_COLORS);
  const ingredients: 2 | 3 = level?.extra?.ingredients === 3 ? 3 : 2;
  const targets = parseList(level?.extra?.targets, REQUEST_COLORS, SECONDARY_COLORS);
  return { mode, mixesPerStar, audioOnly, hintPulse, pots, ingredients, targets };
}

/**
 * Picks (and bowl pips) for one round. `mixAll` depends only on which colours are poured, so a request needs only as
 * many picks as its shortest recipe has distinct colours: a 2-colour target (orange on L6, grey or darkblue on L7/L8)
 * is 2 picks even on a 3-ingredient level, never one colour twice. Free mode keeps the level's count.
 */
export function ingredientsFor(plan: Pick<PotionPlan, 'pots' | 'ingredients'>, request: RequestColor | null): 2 | 3 {
  if (request === null || plan.ingredients === 2) return plan.ingredients;
  const two = recipeFor(request, plan.pots, 2);
  return two !== null && new Set(two).size === 2 ? 2 : 3;
}

/** Free-mode adaptive trial: every completed mix is one clean exposure trial for the result color. */
export function trialForMix(event: Extract<PotionEvent, { kind: 'mixed' }>): TrialResult {
  return { itemId: event.result, firstTryCorrect: true, hinted: false };
}

/** Request-mode adaptive trial: one trial per matched request, clean only on a first-try unhinted match. */
export function trialForRequest(
  event: Extract<PotionEvent, { kind: 'matched' }>,
  hinted: boolean,
): TrialResult {
  return {
    itemId: event.result,
    firstTryCorrect: event.tries === 1,
    hinted,
  };
}

/** Picks the next target color request from `targets`, never repeating `previous` when `targets.length > 1`. */
export function nextRequest(
  previous: RequestColor | null,
  rng: () => number = Math.random,
  targets: readonly RequestColor[] = SECONDARY_COLORS,
): RequestColor {
  const pool = targets.length > 0 ? targets : SECONDARY_COLORS;
  const candidates = previous !== null && pool.length > 1 ? pool.filter((c) => c !== previous) : [...pool];
  const raw = Math.floor(Math.max(0, rng()) * candidates.length);
  const index = Math.min(candidates.length - 1, raw);
  return candidates[index];
}

/** Color name in the given language, device TTS in Pass 1. */
export function colorLine(content: PotionLabContent, color: PotionColor, lang: SpeechLang): SpeechRequest {
  return {
    lineId: `potion.color.${color}.${lang}`,
    lang,
    text: content.colors[color][lang],
  };
}

/** Naming line for a mix result: the color name in French (English is dropped; the `en` names stay in the content). */
export function namingLine(content: PotionLabContent, color: PotionColor, lang: Lang = 'fr'): SpeechRequest {
  return colorLine(content, color, lang);
}

/**
 * French task asks, the same on both age tracks. The request is one idiomatic sentence that already contains the
 * color, so there is no separate color word. French takes the partitive with elision: `du vert`, `du violet`,
 * `de l'orange`. The `en` texts stay with the recorded English assets.
 */
const REQUEST_TEXT: Record<'en' | 'fr', Record<RequestColor, string>> = {
  en: {
    green: 'Can you make green?',
    orange: 'Can you make orange?',
    purple: 'Can you make purple?',
    pink: 'Can you make pink?',
    lightblue: 'Can you make light blue?',
    lightgreen: 'Can you make light green?',
    lilac: 'Can you make lilac?',
    grey: 'Can you make grey?',
    brown: 'Can you make brown?',
    darkblue: 'Can you make dark blue?',
    darkgreen: 'Can you make dark green?',
  },
  fr: {
    green: 'Peux-tu faire du vert ?',
    orange: "Peux-tu faire de l'orange ?",
    purple: 'Peux-tu faire du violet ?',
    pink: 'Peux-tu faire du rose ?',
    lightblue: 'Peux-tu faire du bleu clair ?',
    lightgreen: 'Peux-tu faire du vert clair ?',
    lilac: 'Peux-tu faire du mauve ?',
    grey: 'Peux-tu faire du gris ?',
    brown: 'Peux-tu faire du marron ?',
    darkblue: 'Peux-tu faire du bleu foncé ?',
    darkgreen: 'Peux-tu faire du vert foncé ?',
  },
};
const TRY_AGAIN_TEXT: Record<'en' | 'fr', Record<RequestColor, string>> = {
  en: {
    green: "Lovely! Now let's try to make green.",
    orange: "Lovely! Now let's try to make orange.",
    purple: "Lovely! Now let's try to make purple.",
    pink: "Lovely! Now let's try to make pink.",
    lightblue: "Lovely! Now let's try to make light blue.",
    lightgreen: "Lovely! Now let's try to make light green.",
    lilac: "Lovely! Now let's try to make lilac.",
    grey: "Lovely! Now let's try to make grey.",
    brown: "Lovely! Now let's try to make brown.",
    darkblue: "Lovely! Now let's try to make dark blue.",
    darkgreen: "Lovely! Now let's try to make dark green.",
  },
  fr: {
    green: 'Bravo ! Maintenant, essayons de faire du vert.',
    orange: "Bravo ! Maintenant, essayons de faire de l'orange.",
    purple: 'Bravo ! Maintenant, essayons de faire du violet.',
    pink: 'Bravo ! Maintenant, essayons de faire du rose.',
    lightblue: 'Bravo ! Maintenant, essayons de faire du bleu clair.',
    lightgreen: 'Bravo ! Maintenant, essayons de faire du vert clair.',
    lilac: 'Bravo ! Maintenant, essayons de faire du mauve.',
    grey: 'Bravo ! Maintenant, essayons de faire du gris.',
    brown: 'Bravo ! Maintenant, essayons de faire du marron.',
    darkblue: 'Bravo ! Maintenant, essayons de faire du bleu foncé.',
    darkgreen: 'Bravo ! Maintenant, essayons de faire du vert foncé.',
  },
};
const INTRO_TEXT: Record<'en' | 'fr', Record<PotionMode, string>> = {
  en: { free: "Let's mix colors! Tap two pots.", request: "Let's make a new color!" },
  fr: { free: 'Mélangeons des couleurs ! Appuie sur deux pots.', request: 'Faisons une nouvelle couleur !' },
};

/** Request line for a target color: one French sentence. */
export function requestLine(_content: PotionLabContent, color: RequestColor, lang: Lang = 'fr'): SpeechRequest {
  return { lineId: `potion.request.${color}.${lang}`, lang, text: REQUEST_TEXT[lang][color] };
}

/** Next-step task ask when a request-mode mix produced another color: `potion.tryAgain.<color>.<lang>`. */
export function tryAgainLine(_content: PotionLabContent, target: RequestColor, lang: Lang = 'fr'): SpeechRequest {
  return { lineId: `potion.tryAgain.${target}.${lang}`, lang, text: TRY_AGAIN_TEXT[lang][target] };
}

/** Intro line for the start of a visit in free or request mode. */
export function introLine(_content: PotionLabContent, mode: PotionMode, lang: Lang = 'fr'): SpeechRequest {
  return { lineId: `potion.intro.${mode}.${lang}`, lang, text: INTRO_TEXT[lang][mode] };
}

/** French hud-help text, spoken and shown on the help card (device fr-FR TTS until a clip is recorded). */
export const POTION_HELP_FR = {
  lineId: 'potion.help.fr',
  text: 'Choisis deux couleurs pour les mélanger dans le bol et découvrir une nouvelle couleur. Dans le jardin des grands, on fabrique la couleur demandée.',
} as const;

export interface VisitStartLinesInput {
  includeIntro: boolean;
  mode: PotionMode;
  request: RequestColor | null;
  learningLang: Lang | null;
}

/** The request lines of one request: one French sentence that names the color. */
export function requestLines(content: PotionLabContent, color: RequestColor, lang: Lang = 'fr'): SpeechRequest[] {
  return [requestLine(content, color, lang)];
}

/** Voice lines spoken when a visit/round begins: optional intro, then the request (see `requestLines`). */
export function visitStartLines(
  content: PotionLabContent,
  { includeIntro, mode, request, learningLang }: VisitStartLinesInput,
): SpeechRequest[] {
  const lines: SpeechRequest[] = [];
  const lang = learningLang ?? 'fr';
  if (includeIntro) lines.push(introLine(content, mode, lang));
  if (request !== null && learningLang) lines.push(...requestLines(content, request, lang));
  return lines;
}

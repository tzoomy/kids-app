// Pure helpers for Potion Lab (docs/specs/potion-lab.md): level plan, adaptive trials, requests and voice lines.
// No Phaser, no DOM, so unit tests import this module directly.
import type { LevelDescriptor, PotionLabContent } from '../../content/schema';
import type { TrialResult } from '../../core/adaptive';
import type { SpeechLang, SpeechRequest } from '../../core/audio/types';
import type { Lang } from '../templates/choiceServe';
import {
  SECONDARY_COLORS,
  type PotionColor,
  type PotionEvent,
  type SecondaryColor,
} from './potionMachine';

export type PotionMode = 'free' | 'request';

export interface PotionPlan {
  mode: PotionMode;
  mixesPerStar: number;
  /** L4: the request is spoken only, with no target color swatch. */
  audioOnly: boolean;
  /** L2: idle hint pulses both matching pots; L3+: no pot pulse. */
  hintPulse: boolean;
}

const DEFAULT_MIXES_PER_STAR = 3;

/** Reads the game-specific levers of one level (`extra.mode`, `extra.mixesPerStar`, `extra.hintPulse`, `support`). */
export function planForLevel(level: LevelDescriptor | undefined): PotionPlan {
  const mode: PotionMode = level?.extra?.mode === 'request' ? 'request' : 'free';
  const rawMixes = level?.extra?.mixesPerStar;
  const mixesPerStar =
    typeof rawMixes === 'number' && Number.isInteger(rawMixes) && rawMixes >= 1 ? rawMixes : DEFAULT_MIXES_PER_STAR;
  const audioOnly = level?.support === 'audio-only';
  const hintPulse = !audioOnly && level?.extra?.hintPulse !== false;
  return { mode, mixesPerStar, audioOnly, hintPulse };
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

/** Picks the next secondary color request, never repeating `previous`. */
export function nextRequest(
  previous: SecondaryColor | null,
  rng: () => number = Math.random,
): SecondaryColor {
  const candidates = previous ? SECONDARY_COLORS.filter((c) => c !== previous) : [...SECONDARY_COLORS];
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
const REQUEST_TEXT: Record<'en' | 'fr', Record<SecondaryColor, string>> = {
  en: { green: 'Can you make green?', orange: 'Can you make orange?', purple: 'Can you make purple?' },
  fr: { green: 'Peux-tu faire du vert ?', orange: "Peux-tu faire de l'orange ?", purple: 'Peux-tu faire du violet ?' },
};
const TRY_AGAIN_TEXT: Record<'en' | 'fr', Record<SecondaryColor, string>> = {
  en: {
    green: "Lovely! Now let's try to make green.",
    orange: "Lovely! Now let's try to make orange.",
    purple: "Lovely! Now let's try to make purple.",
  },
  fr: {
    green: 'Bravo ! Maintenant, essayons de faire du vert.',
    orange: "Bravo ! Maintenant, essayons de faire de l'orange.",
    purple: 'Bravo ! Maintenant, essayons de faire du violet.',
  },
};
const INTRO_TEXT: Record<'en' | 'fr', Record<PotionMode, string>> = {
  en: { free: "Let's mix colors! Tap two pots.", request: "Let's make a new color!" },
  fr: { free: 'Mélangeons des couleurs ! Appuie sur deux pots.', request: 'Faisons une nouvelle couleur !' },
};

/** Request line for a secondary color: one French sentence. */
export function requestLine(_content: PotionLabContent, color: SecondaryColor, lang: Lang = 'fr'): SpeechRequest {
  return { lineId: `potion.request.${color}.${lang}`, lang, text: REQUEST_TEXT[lang][color] };
}

/** Next-step task ask when a request-mode mix produced another color: `potion.tryAgain.<orange|green|purple>.<lang>`. */
export function tryAgainLine(_content: PotionLabContent, target: SecondaryColor, lang: Lang = 'fr'): SpeechRequest {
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
  request: SecondaryColor | null;
  learningLang: Lang | null;
}

/** The request lines of one request: one French sentence that names the color. */
export function requestLines(content: PotionLabContent, color: SecondaryColor, lang: Lang = 'fr'): SpeechRequest[] {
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

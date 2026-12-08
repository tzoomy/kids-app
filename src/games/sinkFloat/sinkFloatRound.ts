// Pure helpers for Sink or Float (docs/specs/sink-or-float.md): level plan, adaptive trials and voice lines.
// No Phaser, no DOM, so unit tests import this module directly.
import type { LevelDescriptor, SinkOrFloatContent } from '../../content/schema';
import type { TrialResult } from '../../core/adaptive';
import type { SpeechRequest } from '../../core/audio/types';
import type { Lang } from '../templates/choiceServe';
import {
  isPickMode,
  SINK_FLOAT_MODES,
  type FloatObjectId,
  type FloatOutcome,
  type SinkFloatEvent,
  type SinkFloatMode,
  type SinkFloatPickMode,
} from './sinkFloatMachine';

export interface SinkFloatPlan {
  mode: SinkFloatMode;
  dropsPerStar: number;
  /** L3: the question is only spoken; prediction buttons stay visible but do not pulse on idle hint. */
  audioOnly: boolean;
  /** Idle hint: pulses both prediction buttons in predict mode and the matching object in pick modes; off at L3 (audio-only). */
  hintPulse: boolean;
}

const DEFAULT_DROPS_PER_STAR = 3;

/** Reads the game-specific levers of one level (`extra.mode`, `extra.dropsPerStar`, `extra.hintPulse`, `support`). */
export function planForLevel(level: LevelDescriptor | undefined): SinkFloatPlan {
  const raw = level?.extra?.mode;
  const mode: SinkFloatMode =
    typeof raw === 'string' && (SINK_FLOAT_MODES as readonly string[]).includes(raw) ? (raw as SinkFloatMode) : 'free';
  const rawDrops = level?.extra?.dropsPerStar;
  const dropsPerStar =
    typeof rawDrops === 'number' && Number.isInteger(rawDrops) && rawDrops >= 1 ? rawDrops : DEFAULT_DROPS_PER_STAR;
  const audioOnly = level?.support === 'audio-only';
  const hintPulse = !audioOnly && level?.extra?.hintPulse !== false;
  return { mode, dropsPerStar, audioOnly, hintPulse };
}

/** Free-mode adaptive trial: every drop is one clean exposure trial for the object. */
export function trialForDrop(event: Extract<SinkFloatEvent, { kind: 'dropped' }>): TrialResult {
  return { itemId: event.objectId, firstTryCorrect: true, hinted: false };
}

/** Predict or pick adaptive trial: clean only when the answer was right and unhinted. */
export function trialForPrediction(
  event: Extract<SinkFloatEvent, { kind: 'revealed' }>,
  hinted: boolean,
): TrialResult {
  return {
    itemId: event.objectId,
    firstTryCorrect: event.correct,
    hinted,
  };
}

function findObject(content: SinkOrFloatContent, objectId: FloatObjectId) {
  const entry = content.objects.find((o) => o.id === objectId);
  if (!entry) throw new Error(`Unknown sink-or-float object in content: ${objectId}`);
  return entry;
}

const INTRO_TEXT: Record<Lang, Record<SinkFloatMode, string>> = {
  en: {
    free: "Let's see what floats and what sinks! Tap an object.",
    predict: "Let's guess: will it float or sink?",
    odd: 'Only one is not like the others. Find it!',
    find: 'Listen carefully and find the right object!',
  },
  fr: {
    free: 'Voyons ce qui flotte et ce qui coule ! Appuie sur un objet.',
    predict: 'Devinons : est-ce que ça va flotter ou couler ?',
    odd: "Un seul objet n'est pas comme les autres. Trouve-le !",
    find: 'Écoute bien, et trouve le bon objet !',
  },
};
const QUESTION_TEXT: Record<Lang, Record<SinkFloatPickMode, Record<FloatOutcome, string>>> = {
  fr: {
    odd: { floats: 'Un seul objet va flotter. Lequel ?', sinks: 'Un seul objet va couler. Lequel ?' },
    find: { floats: 'Trouve un objet qui flotte !', sinks: 'Trouve un objet qui coule !' },
  },
  en: {
    odd: { floats: 'Only one will float. Which one?', sinks: 'Only one will sink. Which one?' },
    find: { floats: 'Find something that floats!', sinks: 'Find something that sinks!' },
  },
};
const ASK_TEXT: Record<Lang, string> = {
  en: 'What do you think? Will it float or sink?',
  fr: 'À ton avis, ça va flotter ou couler ?',
};

/** Intro line for the start of a visit in any mode (French on both age tracks). */
export function introLine(_content: SinkOrFloatContent, mode: SinkFloatMode, lang: Lang = 'fr'): SpeechRequest {
  return { lineId: `sinkFloat.intro.${mode}.${lang}`, lang, text: INTRO_TEXT[lang][mode] };
}

/** Spoken question for a pick mode (odd/find) naming the target outcome. */
export function questionLine(mode: SinkFloatPickMode, target: FloatOutcome, lang: Lang = 'fr'): SpeechRequest {
  return { lineId: `sinkFloat.${mode}.${target}.${lang}`, lang, text: QUESTION_TEXT[lang][mode][target] };
}

/** Lines spoken when starting a visit: the intro when pending, then the pick-mode question. */
export function visitStartLines(
  content: SinkOrFloatContent,
  opts: { includeIntro: boolean; mode: SinkFloatMode; learningLang?: Lang | null; target?: FloatOutcome | null },
): SpeechRequest[] {
  const lang = opts.learningLang ?? 'fr';
  const lines: SpeechRequest[] = opts.includeIntro ? [introLine(content, opts.mode, lang)] : [];
  if (isPickMode(opts.mode) && opts.target) lines.push(questionLine(opts.mode, opts.target, lang));
  return lines;
}

/** Question spoken after selecting an object in predict mode. */
export function askLine(_content: SinkOrFloatContent, lang: Lang = 'fr'): SpeechRequest {
  return { lineId: `sinkFloat.ask.${lang}`, lang, text: ASK_TEXT[lang] };
}

/** Gentle French line spoken before revealing the outcome after a wrong prediction. */
export function letsSeeLine(content: SinkOrFloatContent): SpeechRequest {
  return {
    lineId: 'sinkFloat.letsSee.fr',
    lang: 'fr',
    text: content.linesFr.letsSee,
  };
}

/** French hud-help text, spoken and shown on the help card (device fr-FR TTS until a clip is recorded). */
export const SINK_FLOAT_HELP_FR = {
  lineId: 'sinkFloat.help.fr',
  text: "Touche un objet. Devine s'il flotte ou s'il coule, puis regarde-le tomber dans l'eau.",
} as const;

/** Result phrase in French ("Ça flotte !" / "Ça coule !"). */
export function resultLearningLine(
  content: SinkOrFloatContent,
  outcome: FloatOutcome,
  lang: Lang = 'fr',
): SpeechRequest {
  return {
    lineId: `sinkFloat.result.${outcome}.${lang}`,
    lang,
    text: content.outcomes[outcome][lang],
  };
}

/** Naming line for an object's outcome: the French result phrase. */
export function namingLine(content: SinkOrFloatContent, objectId: FloatObjectId, lang: Lang = 'fr'): SpeechRequest {
  const entry = findObject(content, objectId);
  const outcome: FloatOutcome = entry.floats ? 'floats' : 'sinks';
  return resultLearningLine(content, outcome, lang);
}

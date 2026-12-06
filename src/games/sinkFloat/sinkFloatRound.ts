// Pure helpers for Sink or Float (docs/specs/sink-or-float.md): level plan, adaptive trials and voice lines.
// No Phaser, no DOM, so unit tests import this module directly.
import type { LevelDescriptor, SinkOrFloatContent } from '../../content/schema';
import type { TrialResult } from '../../core/adaptive';
import type { SpeechRequest } from '../../core/audio/types';
import type { Lang } from '../templates/choiceServe';
import type { FloatObjectId, FloatOutcome, SinkFloatEvent, SinkFloatMode } from './sinkFloatMachine';

export interface SinkFloatPlan {
  mode: SinkFloatMode;
  dropsPerStar: number;
  /** L3: the question is only spoken; prediction buttons stay visible but do not pulse on idle hint. */
  audioOnly: boolean;
  /** L2: idle hint pulses both prediction buttons; L3: no button pulse. */
  hintPulse: boolean;
}

const DEFAULT_DROPS_PER_STAR = 3;

/** Reads the game-specific levers of one level (`extra.mode`, `extra.dropsPerStar`, `extra.hintPulse`, `support`). */
export function planForLevel(level: LevelDescriptor | undefined): SinkFloatPlan {
  const mode: SinkFloatMode = level?.extra?.mode === 'predict' ? 'predict' : 'free';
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

/** Predict-mode adaptive trial: clean only when the prediction was right and unhinted. */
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
  },
  fr: {
    free: 'Voyons ce qui flotte et ce qui coule ! Appuie sur un objet.',
    predict: 'Devinons : est-ce que ça va flotter ou couler ?',
  },
};
const ASK_TEXT: Record<Lang, string> = {
  en: 'What do you think? Will it float or sink?',
  fr: 'À ton avis, ça va flotter ou couler ?',
};

/** Intro line for the start of a visit in free or predict mode (French on both age tracks). */
export function introLine(_content: SinkOrFloatContent, mode: SinkFloatMode, lang: Lang = 'fr'): SpeechRequest {
  return { lineId: `sinkFloat.intro.${mode}.${lang}`, lang, text: INTRO_TEXT[lang][mode] };
}

/** Lines spoken when starting a visit: the mode-specific intro when pending, empty otherwise. */
export function visitStartLines(
  content: SinkOrFloatContent,
  opts: { includeIntro: boolean; mode: SinkFloatMode; learningLang?: Lang | null },
): SpeechRequest[] {
  return opts.includeIntro ? [introLine(content, opts.mode, opts.learningLang ?? 'fr')] : [];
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
  text: "Choisis un objet et lâche-le dans l'eau pour découvrir s'il flotte ou s'il coule. Dans le jardin des grands, on devine d'abord s'il va flotter ou couler.",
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

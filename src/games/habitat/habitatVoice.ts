// Voice lines of Who Lives Here? (docs/specs/who-lives-here.md, "Voice table"). Pass 1: device TTS through
// AudioManager.play({ lineId, lang, text }). French guidance text lives here (French-first: no Hebrew is spoken in this
// game); the animal and home names and clues come from the content JSON. Pass 2 adds Leda clips with text hashes in
// voice-lines-he.json and audio-manifest.json, which this file does not touch. No Phaser: unit tests import it.
import type { HabitatAnimal, WhoLivesHereContent } from '../../content/schema';
import type { SpeechLang } from '../../core/audio/types';
import type { Lang } from '../templates/choiceServe';
import type { HabitatLevers } from './habitatRound';

export interface SpeechLine {
  lineId: string;
  lang: SpeechLang;
  /** Device-TTS text (the only source of truth until a clip exists). */
  text: string;
}

/** French guidance lines by id (device fr-FR TTS until clips are recorded). */
export const HABITAT_FR_TEXT = {
  'habitat.ask.fr': "Où habite cet animal ?",
  'habitat.correct.fr': "Bravo ! L'animal est rentré chez lui !",
  'habitat.wrong.fr': "Presque ! Essaie une autre maison.",
  'habitat.help.fr': "Aide chaque animal à trouver sa maison. Touche la maison où il habite. Tu peux toucher l'animal pour l'écouter encore.",
  'habitat.mystery.ask.fr': "Qui se cache ici ? Écoute la devinette, puis touche sa maison.",
} as const;

type FrLineId = keyof typeof HABITAT_FR_TEXT;

function frLine(lineId: FrLineId): SpeechLine {
  return { lineId, lang: 'fr', text: HABITAT_FR_TEXT[lineId] };
}

/** True for a guidance sentence (longer than a name/word token), so the scene gives it the longer wait cap. */
export function isGuidanceLine(line: SpeechLine): boolean {
  return line.lineId in HABITAT_FR_TEXT;
}

/** The animal's name line (noun levels), e.g. `habitat.name.frog.fr` -> "la grenouille". */
export function nameLine(animal: HabitatAnimal, lang: Lang): SpeechLine {
  return { lineId: `habitat.name.${animal.id}.${lang}`, lang, text: animal.name[lang] };
}

/** The animal's descriptive clue line, e.g. `habitat.clue.bird.en`. */
export function clueLine(animal: HabitatAnimal, lang: Lang): SpeechLine {
  return { lineId: `habitat.clue.${animal.id}.${lang}`, lang, text: animal.clue[lang] };
}

/** The animal's two-clue riddle (mystery levels), e.g. `habitat.mystery.owl.fr`; falls back to the clue. */
export function mysteryLine(animal: HabitatAnimal, lang: Lang): SpeechLine {
  return { lineId: `habitat.mystery.${animal.id}.${lang}`, lang, text: (animal.mystery ?? animal.clue)[lang] };
}

/** The French ask line for the round's request (the mystery ask on mystery levels). */
export function askFrLineId(levers: Pick<HabitatLevers, 'request'>): 'habitat.ask.fr' | 'habitat.mystery.ask.fr' {
  return levers.request === 'mystery' ? 'habitat.mystery.ask.fr' : 'habitat.ask.fr';
}

/**
 * The French ask line, then the name (noun levels), the descriptive clue (riddle levels) or the two-clue riddle
 * (mystery levels) in the round language.
 */
export function askLines(_content: Pick<WhoLivesHereContent, 'homes'>, animal: HabitatAnimal, levers: HabitatLevers, lang: Lang): SpeechLine[] {
  const word = levers.request === 'mystery' ? mysteryLine(animal, lang) : levers.request === 'riddle' ? clueLine(animal, lang) : nameLine(animal, lang);
  return [frLine(askFrLineId(levers)), word];
}

/** French praise, then the home's name. */
export function correctLines(content: Pick<WhoLivesHereContent, 'homes'>, animal: HabitatAnimal, lang: Lang): SpeechLine[] {
  const home = content.homes.find((h) => h.id === animal.home);
  const lines = [frLine('habitat.correct.fr')];
  if (home) lines.push({ lineId: `habitat.home.${home.id}.${lang}`, lang, text: home.name[lang] });
  return lines;
}

/** Warm French retry line; on clue-after-miss levels the descriptive clue follows. Never a failure sound or phrase. */
export function wrongLines(_content: Pick<WhoLivesHereContent, 'homes'>, animal: HabitatAnimal, levers: HabitatLevers, lang: Lang): SpeechLine[] {
  const lines = [frLine('habitat.wrong.fr')];
  if (levers.clueAfterMiss) lines.push(clueLine(animal, lang));
  return lines;
}

/** The help button line; the help card shows the same French text. */
export function helpLine(text: string = HABITAT_FR_TEXT['habitat.help.fr']): SpeechLine {
  return { lineId: 'habitat.help.fr', lang: 'fr', text };
}

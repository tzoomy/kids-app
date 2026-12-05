// French lines of Balloon Pop that are not the request itself (the request and the "popped" cheers come from
// content/games/balloon-pop.json). French-first (Maor, 2026-12-05): both age tracks hear only French.
// Device TTS speaks any line without a recorded clip.
import type { SpeechRequest } from '../../core/audio/types';

export const BALLOON_FR_TEXT = {
  intro: "Bienvenue dans le jardin des nombres ! Des ballons s'envolent dans le ciel. Écoute quel ballon éclater, puis appuie dessus.",
  help: "Écoute quel ballon on te demande, puis appuie dessus pour l'éclater. Tu peux appuyer sur le haut-parleur pour réécouter.",
  retry0: 'Presque ! Écoutons encore.',
  retry1: "Hmm, ce n'est pas celui-là. On réessaie ?",
  praise: 'Bravo, bien joué !',
  earned: "Tu as gagné encore du temps pour t'amuser !",
} as const;

export const BALLOON_INTRO_LINE: SpeechRequest = { lineId: 'balloon.intro.fr', lang: 'fr', text: BALLOON_FR_TEXT.intro };
export const BALLOON_HELP_LINE: SpeechRequest = { lineId: 'balloon.help.fr', lang: 'fr', text: BALLOON_FR_TEXT.help };
export const BALLOON_PRAISE_LINE: SpeechRequest = { lineId: 'balloon.praise.fr', lang: 'fr', text: BALLOON_FR_TEXT.praise };
export const BALLOON_EARNED_LINE: SpeechRequest = { lineId: 'balloon.earned.fr', lang: 'fr', text: BALLOON_FR_TEXT.earned };

/** The two generic retry lines (a wrong tap that is not about an animal or a colour). */
export const BALLOON_RETRY_LINES: readonly SpeechRequest[] = [
  { lineId: 'balloon.retry.0.fr', lang: 'fr', text: BALLOON_FR_TEXT.retry0 },
  { lineId: 'balloon.retry.1.fr', lang: 'fr', text: BALLOON_FR_TEXT.retry1 },
];

/** Every non-request line Balloon Pop can speak (unique lineId -> one text), for the voice render list and tests. */
export function allBalloonFrenchLines(): SpeechRequest[] {
  return [BALLOON_INTRO_LINE, BALLOON_HELP_LINE, ...BALLOON_RETRY_LINES, BALLOON_PRAISE_LINE, BALLOON_EARNED_LINE];
}

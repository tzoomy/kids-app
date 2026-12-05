// French-first (Maor, 2026-12-05): every kid-facing line of the Language House games is French, for both age
// tracks. English is dropped for now; Hebrew survives only as robot Bip's 3rd help (not part of these games).
// This module holds the French narrator lines of Animal Restaurant, Kitchen Orchestra, Letter Monster, Travel Suitcase
// and Word Train that used to be Hebrew (intros, asks, retry / praise, help). The French learning-language lines
// (food names, prompts, thanks, letter names) stay in the games' content files.
// No clip exists for these lines yet, so they play on device fr-FR TTS until Gemini renders them (lane J).
// Pure: no Phaser, no DOM.
import type { SpeechRequest } from '../../core/audio/types';
import type { Lang } from '../templates/choiceServe';

/** The only spoken language of the Language House games. Passed wherever a round language is chosen. */
export const FRENCH_ONLY: Lang = 'fr';

/** One French narrator line (`lang: 'fr'`). */
export function frLine(lineId: string, text: string): SpeechRequest {
  return { lineId, lang: 'fr', text };
}

/** French narrator text by key (lineId `<key>.fr`); numbered families (`retry`, `praise`) hold the variants. */
export const FR_TEXT = {
  'lh.retry.0': 'Presque ! On écoute encore.',
  'lh.retry.1': "Hmm, ce n'est pas ça. On réessaie ?",
  'lh.retry.2': "Ce n'est pas grave ! Écoute bien et essaie encore.",
  'lh.praise.0': 'Bravo !',
  'lh.praise.1': 'Quel beau travail !',
  'lh.praise.2': 'Super ! Tu as très bien joué !',
  'lh.leisure.earned': "Tu as gagné encore du temps pour jouer !",
  'restaurant.intro':
    "Bienvenue au restaurant des animaux ! Les animaux ont faim. Écoute ce qu'ils demandent, et choisis la bonne assiette.",
  'restaurant.help':
    "L'animal demande à manger. Écoute, puis choisis la bonne assiette. Tu peux toucher l'animal pour réécouter.",
  'orchestra.help':
    "Le chef joue un exemple. Écoute, puis touche les instruments dans le même ordre. Tu peux aussi jouer librement : une erreur ne fait jamais perdre de temps de jeu.",
  'orchestra.reverse':
    "Maintenant, on joue à l'envers ! Écoute le chef, puis joue du dernier son jusqu'au premier.",
  'monster.intro': 'Le monstre a faim ! Donnons-lui à manger.',
  'monster.askColorFrame': 'Le monstre veut quelque chose de {color}.',
  'monster.askLetter': 'Le monstre veut quelque chose qui commence par cette lettre.',
  'monster.askEnding': 'Le monstre veut quelque chose qui finit par cette lettre.',
  'monster.askWord': 'Le monstre veut le mot...',
  'monster.notThis': 'Hmm, pas celui-là. On réessaie ?',
  'monster.help':
    "Le monstre demande à manger : une couleur, la première lettre, la dernière lettre ou un mot écrit. Écoute et choisis le bon aliment. Tu peux toucher le monstre pour réécouter.",
  'suitcase.intro': 'Faisons la valise pour le voyage !',
  'suitcase.closed': 'La valise est prête ! En route pour le voyage !',
  'suitcase.help': 'Écoute ce qu\'il faut ranger, puis touche le bon objet pour le mettre dans la valise.',
  'wordtrain.introLoad': 'Chargeons le train !',
  'wordtrain.introSpell': 'Construisons un mot !',
  'wordtrain.help':
    "Écoute le mot, puis charge le bon objet dans le train. Quand tu seras plus grand, tu construiras des mots avec des lettres.",
} as const;

export type FrTextKey = keyof typeof FR_TEXT;

/** Speech request for a French narrator line: lineId `<key>.fr`; the shared families are prefixed `lh.` (Language House) so ids never clash with other games. */
export function fr(key: FrTextKey): SpeechRequest {
  return frLine(`${key}.fr`, FR_TEXT[key]);
}

/** One of the numbered variants of a French line family (retry, praise). */
export function frVariant(family: 'retry' | 'praise', random: () => number = Math.random): SpeechRequest {
  const keys = (Object.keys(FR_TEXT) as FrTextKey[]).filter((k) => k.startsWith(`lh.${family}.`));
  return fr(keys[Math.floor(random() * keys.length)] ?? keys[0]);
}

/** Every fixed French narrator line (frames with a `{placeholder}` are built per item), for the TTS render list. */
export function allFrenchNarratorLines(): SpeechRequest[] {
  return (Object.keys(FR_TEXT) as FrTextKey[]).filter((k) => !FR_TEXT[k].includes('{')).map((k) => fr(k));
}

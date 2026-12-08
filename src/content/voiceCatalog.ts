// Voice catalogue of the three Language House games that speak through device TTS today (French only since
// French-first, 2026-12-05; the English frames stay in the content files but are no longer requested):
// Travel Suitcase, Letter Monster and Word Train. It enumerates every playable
// `{ id, lang, text }` using the same frames and helpers the games use, so unit tests can prove that every
// line a game can emit is catalogued. tests/helpers/gameVoiceLines.ts maps this catalogue into the single
// TTS render list scripts/tts/game-lines.json (read by scripts/tts/generate_voice.py, which assigns clip
// paths). Lines without a clip in audio-manifest.json keep speaking through device TTS.
import {
  loadLetterMonster,
  loadTravelSuitcase,
  loadWordTrain,
} from './loadContent';
import { LETTER_MONSTER_COLOR_IDS, endingEligibleFoods } from './schema';
import {
  askColorLine,
  askEndingLine,
  askLetterLine,
  askWordLine,
  colorWordLine,
  endingModelLine,
  foodLine as monsterFoodLine,
  introLine as monsterIntroLine,
  letterModelLine,
  notThisLine,
  wordLine as monsterWordLine,
} from '../games/letterMonster/monsterRound';
import { MAX_READ_WORD_LENGTH } from '../games/letterMonster/monsterMachine';
import {
  closedLine,
  countedLine,
  countRequestSpec,
  enoughLine,
  listRequestSpec,
  planForLevel as suitcasePlanForLevel,
  introLine as suitcaseIntroLine,
  nameLine as suitcaseNameLine,
  otherLine as suitcaseOtherLine,
  requestLine as suitcaseRequestLine,
  setRequestSpec,
  type RequestLineSpec,
} from '../games/travelSuitcase/suitcaseRound';
import {
  FRENCH_LETTER_NAMES,
  introLine as trainIntroLine,
  letterLine,
  loadLine,
  nameLine as trainNameLine,
  otherLine as trainOtherLine,
  spellLine,
  wordLine as trainWordLine,
} from '../games/wordTrain/wordTrainRound';
import type { SpeechRequest } from '../core/audio/types';
import { fr } from '../games/languageHouse/frenchLines';

export type VoiceCatalogGame = 'travel-suitcase' | 'letter-monster' | 'word-train';

export interface VoiceCatalogLine {
  id: string;
  lang: 'en' | 'fr' | 'he';
  text: string;
  game: VoiceCatalogGame;
}

const LANGS = ['fr'] as const;

function suitcaseLines(): VoiceCatalogLine[] {
  const content = loadTravelSuitcase();
  const out: VoiceCatalogLine[] = [];
  const add = (r: SpeechRequest) =>
    out.push({ id: r.lineId, lang: r.lang, text: r.text, game: 'travel-suitcase' });

  add(suitcaseIntroLine(content));
  add(closedLine(content));
  add(fr('suitcase.help'));

  const choiceIds: string[] = [];
  for (const item of content.items) {
    choiceIds.push(item.id);
    for (const v of item.colors ?? []) choiceIds.push(`${item.id}-${v.color}`);
  }

  for (const lang of LANGS) {
    const spec = (kind: RequestLineSpec['kind'], key: string, targets: string[]): RequestLineSpec => ({
      kind,
      key,
      itemId: key,
      targets,
      needed: targets.length,
      targetItemIds: [],
    });
    for (const a of content.items) {
      add(suitcaseRequestLine(content, spec('noun', a.id, [a.id]), lang));
      // Two-item requests: both orders can be spoken (the builder shuffles the pair).
      for (const b of content.items) {
        if (a.id !== b.id) add(suitcaseRequestLine(content, spec('two', `${a.id}-${b.id}`, [a.id, b.id]), lang));
      }
      for (const v of a.colors ?? []) {
        const key = `${a.id}-${v.color}`;
        add(suitcaseRequestLine(content, spec('attribute', key, [key]), lang));
        add(suitcaseRequestLine(content, spec('negation', key, [key]), lang));
      }
    }
    for (const set of content.sets) {
      for (const mode of ['attribute', 'negation'] as const) {
        add(suitcaseRequestLine(content, setRequestSpec(content, set.id, mode), lang));
      }
    }
    for (const id of choiceIds) {
      add(suitcaseNameLine(content, id, lang));
      add(suitcaseOtherLine(content, id, lang));
    }
  }

  // Age-5 quantity requests (always French). Numbers 1-5 per copy reuse the recorded
  // `picnic.number.<n>.fr` clips (catalogued by Picnic Train); only feminine "une" is new.
  const counted = new Set<string>();
  const addCounted = (itemId: string, n: number) => {
    const key = `${itemId}.${n}`;
    if (counted.has(key)) return;
    counted.add(key);
    add(countedLine(content, itemId, n));
  };
  for (const level of content.adaptive.levels) {
    const plan = suitcasePlanForLevel(level);
    if (!plan.countRange) continue;
    for (const item of content.items) {
      if (!item.fr.many) continue;
      for (let n = plan.countRange[0]; n <= plan.countRange[1]; n++) {
        add(suitcaseRequestLine(content, countRequestSpec(content, item.id, n), 'fr'));
        addCounted(item.id, n);
      }
    }
  }
  for (const list of content.lists) {
    add(suitcaseRequestLine(content, listRequestSpec(content, list.id), 'fr'));
    for (const slot of list.slots) if (slot.count) addCounted(slot.item, slot.count);
  }
  add({ lineId: 'suitcase.num.une.fr', lang: 'fr', text: content.framesFr.une });
  add(enoughLine(content));
  return out;
}

function monsterLines(): VoiceCatalogLine[] {
  const content = loadLetterMonster();
  const out: VoiceCatalogLine[] = [];
  const add = (r: SpeechRequest) =>
    out.push({ id: r.lineId, lang: r.lang, text: r.text, game: 'letter-monster' });

  add(monsterIntroLine(content));
  add(askLetterLine(content));
  add(askEndingLine(content));
  add(askWordLine(content));
  add(notThisLine(content));
  add(fr('monster.help'));
  for (const color of LETTER_MONSTER_COLOR_IDS) add(askColorLine(content, color));

  for (const lang of LANGS) {
    for (const color of LETTER_MONSTER_COLOR_IDS) add(colorWordLine(content, color, lang));
    const initials = new Set(content.foods.map((f) => f.initial[lang]));
    const endings = new Set(endingEligibleFoods(content.foods, lang).map((f) => f.ending[lang]));
    for (const letter of [...initials].sort()) add(letterModelLine(content, letter, lang));
    for (const letter of [...endings].sort()) add(endingModelLine(content, letter, lang));
    for (const food of content.foods) {
      add(monsterFoodLine(content, food.id, lang));
      if (food.word[lang].length <= MAX_READ_WORD_LENGTH) add(monsterWordLine(content, food.id, lang));
    }
  }
  return out;
}

function wordTrainLines(): VoiceCatalogLine[] {
  const content = loadWordTrain();
  const out: VoiceCatalogLine[] = [];
  const add = (r: SpeechRequest) =>
    out.push({ id: r.lineId, lang: r.lang, text: r.text, game: 'word-train' });

  add(trainIntroLine(content, 'load'));
  add(trainIntroLine(content, 'spell'));
  add(fr('wordtrain.help'));
  for (const obj of content.objects) {
    add(loadLine(content, obj.id));
    add(trainNameLine(content, obj.id));
    add(trainOtherLine(content, obj.id));
  }
  // French words only: the English spelling words stay in the content but are no longer played.
  for (const w of content.words.filter((x) => x.lang === 'fr')) {
    add(spellLine(content, w.id));
    add(trainWordLine(content, w.id));
  }
  for (const lang of LANGS) {
    for (const ch of Object.keys(FRENCH_LETTER_NAMES)) add(letterLine(ch, lang));
  }
  return out;
}

/** Every playable line of Travel Suitcase, Letter Monster and Word Train, in a stable order. */
export function gameVoiceCatalog(): VoiceCatalogLine[] {
  return [...suitcaseLines(), ...monsterLines(), ...wordTrainLines()];
}


// Enumerates every voice line the games can request (lineId, lang, text) by calling the games' own line
// builders over all content. Used by tests/unit/gameVoiceLines.test.ts to keep scripts/tts/game-lines.json
// (the render list for scripts/tts/generate_voice.py) in sync with the game text.
import {
  loadAnimalRestaurant,
  loadBalloonPop,
  loadKitchenOrchestra,
  loadWordTrain,
  loadMagicMagnet,
  loadMemoryGame,
  loadNumberBridge,
  loadPotionLab,
  loadSeedToFlower,
  loadShadowMatch,
  loadSinkOrFloat,
  loadStickerBoard,
  loadWhoLivesHere,
  loadWhosHiding,
} from '@/content/loadContent';
import type { SpeechRequest } from '@/core/audio/types';
import { buildBalloonRound, balloonLevel, eligibleItemIds } from '@/games/balloon/balloonRound';
import { allBalloonFrenchLines } from '@/games/balloon/balloonVoice';
import { restaurantStretchVoiceLines } from '@/games/restaurant/restaurantVoice';
import { allFrenchNarratorLines } from '@/games/languageHouse/frenchLines';
import { COLOURING_VOICE } from '@/games/colouring/voice';
import { HABITAT_FR_TEXT, clueLine, correctLines, helpLine, mysteryLine, nameLine as habitatNameLine } from '@/games/habitat/habitatVoice';
import { HIDING_HELP_FR, HIDING_INTRO_FR, MISSING_INTRO_FR_ID, buildHidingRound, missingLines } from '@/games/hiding/hidingRound';
import { leisureEarnedFr, praiseFr, retryFr } from '@/games/natureScience/frLines';
import { SHADOW_HELP_FR, buildShadowRound } from '@/games/hiding/shadowRound';
import * as magnet from '@/games/magicMagnet/magnetRound';
import { nameLines as memoryNameLines, relationLine as memoryRelationLine } from '@/games/memory/deck';
import * as bridge from '@/games/numberBridge/bridgeRound';
import { PICNIC_LINE_TEXT } from '@/games/picnic/picnicVoice';
import * as potion from '@/games/potionLab/potionRound';
import { EXTRA_COLORS, POTION_COLORS, REQUEST_COLORS, SECONDARY_COLORS } from '@/games/potionLab/potionMachine';
import * as seed from '@/games/seedFlower/seedFlowerRound';
import { SEED_STAGES } from '@/games/seedFlower/seedFlowerMachine';
import * as sink from '@/games/sinkFloat/sinkFloatRound';
import { SORTING_LINE_TEXT } from '@/games/sorting/sortingVoice';
import { requestLine as stickerRequestLine } from '@/games/stickers/request';
import { STICKER_VOICE } from '@/games/stickers/voice';
import { gameVoiceCatalog } from '@/content/voiceCatalog';

export interface GameVoiceLine {
  id: string;
  lang: 'en' | 'fr' | 'he';
  text: string;
  game: string;
  /** Combinatorial request (every ordered pair of items): rendered last. */
  combo?: boolean;
}

const LANGS = ['en', 'fr'] as const;
// French-first (2026-12-05): the Language House games (restaurant, orchestra, monster, suitcase, word train) speak French only.
const FR_ONLY = ['fr'] as const;
const fixed = () => 0;

export function enumerateGameVoiceLines(): { lines: GameVoiceLine[]; conflicts: Record<string, string[]> } {
  const out: GameVoiceLine[] = [];
  const add = (game: string, r: { lineId: string; lang: string; text: string }, combo = false) => {
    if (!['en', 'fr', 'he'].includes(r.lang)) throw new Error(`${r.lineId}: bad lang ${r.lang}`);
    out.push({ id: r.lineId, lang: r.lang as GameVoiceLine['lang'], text: r.text, game, ...(combo ? { combo } : {}) });
  };

  // Animal Restaurant: two-step pair requests (food/attr/not/thanks are rendered from the restaurant JSON directly).
  const rest = loadAnimalRestaurant();
  for (const lang of FR_ONLY)
    for (const a of rest.items)
      for (const b of rest.items)
        if (a.id !== b.id)
          add('animal-restaurant', {
            lineId: `pair.${a.id}.${b.id}.${lang}`,
            lang,
            text: rest.twoStepFrames[lang].replace('{a}', a.phrase[lang]).replace('{b}', b.phrase[lang]),
          }, true);
  // Animal Restaurant age-5 stretch (L10-L12): ordered pairs (combinatorial) and colour + count requests.
  // French only: the English stretch lines stay buildable but are no longer requested.
  for (const r of restaurantStretchVoiceLines(rest)) if (r.lang === 'fr') add('animal-restaurant', r, r.lineId.startsWith('seq.'));

  // Kitchen Orchestra.
  const orch = loadKitchenOrchestra();
  // Age-5 reverse echo (L10).
  if (orch.reverse) {
    for (const lang of FR_ONLY) {
      add('kitchen-orchestra', { lineId: `orchestra.reverse.listen.${lang}`, lang, text: orch.reverse.listenPrompt[lang] });
      add('kitchen-orchestra', { lineId: `orchestra.reverse.yourturn.${lang}`, lang, text: orch.reverse.yourTurnPrompt[lang] });
    }
  }
  for (const lang of FR_ONLY) {
    add('kitchen-orchestra', { lineId: `orchestra.listen.${lang}`, lang, text: orch.listenPrompt[lang] });
    add('kitchen-orchestra', { lineId: `orchestra.yourturn.${lang}`, lang, text: orch.yourTurnPrompt[lang] });
    add('kitchen-orchestra', { lineId: `orchestra.retry.${lang}`, lang, text: orch.retryPrompt[lang] });
    orch.thanks[lang].forEach((t, i) => add('kitchen-orchestra', { lineId: `orchestra.thanks.${lang}.${i}`, lang, text: t }));
    for (const inst of orch.instruments) {
      if (inst.id === 'pan' && lang === 'fr') continue; // orchestra.play.pan.fr is rendered by generate_voice.py (POELE_LINE)
      add('kitchen-orchestra', { lineId: `orchestra.play.${inst.id}.${lang}`, lang, text: inst.prompts[lang] ?? `Joue sur ${inst.id} !` });
    }
  }

  // French narrator lines of the five Language House games (intros, asks, retry / praise, help).
  for (const r of allFrenchNarratorLines()) add('language-house', r);

  // Who's Hiding?
  const hiding = loadWhosHiding();
  for (const lang of LANGS) {
    hiding.found[lang].forEach((t, i) => add('who-is-hiding', { lineId: `hiding.found.${lang}.${i}`, lang, text: t }));
    // Age-5 "Who is missing?" (L9-L10): line-up and "someone left" lines (the ask and hints come from the rounds below).
    const missing = missingLines(hiding, lang);
    if (missing) for (const l of [missing.look, missing.gone]) add('who-is-hiding', { lineId: l.lineId, lang, text: l.text });
    for (const level of hiding.adaptive.levels)
      for (const a of hiding.animals) {
        const r = buildHidingRound(hiding, level, lang, a.id, fixed);
        add('who-is-hiding', { lineId: r.lineId, lang, text: r.promptText });
        add('who-is-hiding', { lineId: r.hintLineId, lang, text: r.hintText });
      }
  }

  if (hiding.missing) add('who-is-hiding', { lineId: MISSING_INTRO_FR_ID, lang: 'fr', text: hiding.missing.introFr });
  add('who-is-hiding', { lineId: HIDING_INTRO_FR.lineId, lang: 'fr', text: HIDING_INTRO_FR.text });
  add('who-is-hiding', { lineId: HIDING_HELP_FR.lineId, lang: 'fr', text: HIDING_HELP_FR.text });
  // French praise / retry / leisure-earned lines shared by the Nature Lab and Science World games.
  for (const i of [0, 1, 2]) add('who-is-hiding', praiseFr(i));
  for (const i of [0, 1, 2]) add('who-is-hiding', retryFr(i));
  add('who-is-hiding', leisureEarnedFr());

  // Shadow Match.
  const shadow = loadShadowMatch();
  add('shadow-match', { lineId: 'shadow.intro.fr', lang: 'fr', text: shadow.introFr });
  add('shadow-match', { lineId: 'he.shadow.help', lang: 'he', text: shadow.helpTextHe });
  add('shadow-match', { lineId: SHADOW_HELP_FR.lineId, lang: 'fr', text: SHADOW_HELP_FR.text });
  for (const lang of LANGS)
    for (const level of shadow.adaptive.levels)
      for (const a of hiding.animals) {
        const r = buildShadowRound(shadow, hiding.animals, level, lang, a.id, fixed);
        add('shadow-match', { lineId: r.lineId, lang, text: r.promptText });
        add('shadow-match', { lineId: r.revealLineId, lang, text: r.revealText });
      }

  // Balloon Pop (static and floating stage share the same lines).
  const balloon = loadBalloonPop();
  for (const r of allBalloonFrenchLines()) add('balloon-pop', { lineId: r.lineId, lang: r.lang, text: r.text });
  for (const lang of LANGS) {
    balloon.popped[lang].forEach((t, i) => add('balloon-pop', { lineId: `balloon.popped.${lang}.${i}`, lang, text: t }));
    for (const level of balloon.adaptive.levels)
      for (const id of eligibleItemIds(balloon, balloonLevel(level))) {
        const r = buildBalloonRound(balloon, level, lang, id, fixed);
        add('balloon-pop', { lineId: r.lineId, lang, text: r.promptText });
      }
  }

  // Who Lives Here?
  const habitat = loadWhoLivesHere();
  for (const id of Object.keys(HABITAT_FR_TEXT) as (keyof typeof HABITAT_FR_TEXT)[])
    if (id !== 'habitat.help.fr') add('who-lives-here', { lineId: id, lang: 'fr', text: HABITAT_FR_TEXT[id] });
  add('who-lives-here', helpLine());
  for (const lang of LANGS)
    for (const a of habitat.animals) {
      add('who-lives-here', habitatNameLine(a, lang));
      add('who-lives-here', clueLine(a, lang));
      if (a.mystery) add('who-lives-here', mysteryLine(a, lang));
      for (const l of correctLines(habitat, a, lang)) if (l.lineId.startsWith('habitat.home.')) add('who-lives-here', l);
    }

  // Sorting Beds and Picnic Train (text tables, including Wave 2 EN/FR task asks).
  for (const [id, text] of Object.entries(SORTING_LINE_TEXT)) add('sorting-beds', { lineId: id, lang: id.slice(-2), text });
  for (const [id, text] of Object.entries(PICNIC_LINE_TEXT)) add('picnic-train', { lineId: id, lang: id.slice(-2), text });

  // Colouring Time and Sticker Board.
  for (const r of Object.values(COLOURING_VOICE)) add('leisure-colouring', r);
  const stickers = loadStickerBoard();
  for (const r of Object.values(STICKER_VOICE)) add('sticker-board', r);
  for (const lang of LANGS)
    for (const s of stickers.stickers)
      for (const bg of stickers.backgrounds) {
        if (s.theme !== bg.id) continue;
        const lineId = `sticker-board.request.${s.id}.${lang}`;
        add('sticker-board', stickerRequestLine({ stickerId: s.id, backgroundId: bg.id, lang, lineId }, stickers));
      }

  // Word Train, Letter Monster and Travel Suitcase: the shared catalogue (src/content/voiceCatalog.ts).
  // Two-item suitcase requests (every ordered pair) are combinatorial.
  for (const l of gameVoiceCatalog()) add(l.game, { lineId: l.id, lang: l.lang, text: l.text }, l.id.startsWith('suitcase.req.two.'));

  // Number Bridge (the game's own render list, incl. the age-5 equation lines).
  const nb = loadNumberBridge();
  for (const r of bridge.allBridgeVoiceLines(nb)) add('number-bridge', r);

  // Potion Lab.
  const pl = loadPotionLab();
  add('potion-lab', potion.introLine(pl, 'free'));
  add('potion-lab', potion.introLine(pl, 'request'));
  add('potion-lab', { lineId: potion.POTION_HELP_FR.lineId, lang: 'fr', text: potion.POTION_HELP_FR.text });
  for (const c of SECONDARY_COLORS) {
    add('potion-lab', potion.requestLine(pl, c));
    add('potion-lab', potion.tryAgainLine(pl, c));
  }
  for (const c of POTION_COLORS) for (const lang of ['en', 'fr'] as const) add('potion-lab', potion.colorLine(pl, c, lang));
  // Extra colour names, request and try-again lines of the age-5 levels: French only (French-first).
  for (const c of EXTRA_COLORS) add('potion-lab', potion.colorLine(pl, c, 'fr'));
  for (const c of REQUEST_COLORS) {
    if ((SECONDARY_COLORS as readonly string[]).includes(c)) continue;
    add('potion-lab', potion.requestLine(pl, c, 'fr'));
    add('potion-lab', potion.tryAgainLine(pl, c, 'fr'));
  }
  // Wave 2 age-5 French-first / English-first task instructions (unique EN/FR ids).
  for (const lang of LANGS) {
    add('potion-lab', potion.introLine(pl, 'free', lang));
    add('potion-lab', potion.introLine(pl, 'request', lang));
    for (const c of SECONDARY_COLORS) {
      add('potion-lab', potion.requestLine(pl, c, lang));
      add('potion-lab', potion.tryAgainLine(pl, c, lang));
    }
  }

  // Sink or Float.
  const sf = loadSinkOrFloat();
  add('sink-or-float', sink.introLine(sf, 'free'));
  add('sink-or-float', sink.introLine(sf, 'predict'));
  add('sink-or-float', sink.askLine(sf));
  add('sink-or-float', sink.letsSeeLine(sf));
  add('sink-or-float', { lineId: sink.SINK_FLOAT_HELP_FR.lineId, lang: 'fr', text: sink.SINK_FLOAT_HELP_FR.text });
  for (const lang of LANGS) for (const outcome of ['floats', 'sinks'] as const) add('sink-or-float', sink.resultLearningLine(sf, outcome, lang));
  // Age-5 pick modes (odd one out / find one): French only.
  for (const mode of ['odd', 'find'] as const) {
    add('sink-or-float', sink.introLine(sf, mode, 'fr'));
    for (const outcome of ['floats', 'sinks'] as const) add('sink-or-float', sink.questionLine(mode, outcome, 'fr'));
  }
  for (const lang of LANGS) {
    add('sink-or-float', sink.introLine(sf, 'free', lang));
    add('sink-or-float', sink.introLine(sf, 'predict', lang));
    add('sink-or-float', sink.askLine(sf, lang));
  }

  // Magic Magnet (base 8 objects & free/predict lines in scripts/tts/game-lines.json; book/teddy and odd/collect intros play on device fr-FR TTS pending lane J).
  const mm = loadMagicMagnet();
  const BASE_MAGNET_OBJECTS = new Set(['paperclip', 'nail', 'screw', 'bottle-cap', 'ball', 'leaf', 'feather', 'apple']);
  const mmBaseObjects = mm.objects.filter((o) => BASE_MAGNET_OBJECTS.has(o.id));
  add('magic-magnet', magnet.introLine(mm, 'free'));
  add('magic-magnet', magnet.introLine(mm, 'predict'));
  add('magic-magnet', magnet.testLine(mm));
  add('magic-magnet', magnet.rightLine(mm));
  add('magic-magnet', magnet.surpriseLine(mm));
  add('magic-magnet', { lineId: magnet.MAGNET_HELP_FR.lineId, lang: 'fr', text: magnet.MAGNET_HELP_FR.text });
  for (const o of mmBaseObjects)
    for (const lang of LANGS) {
      for (const l of magnet.reactionLines(mm, o.id, lang)) add('magic-magnet', l);
      for (const l of magnet.askLines(mm, o.id, lang)) add('magic-magnet', l);
    }
  // Wave 2 age-5 asks: one EN/FR sentence per object (askTaskLine), plus EN/FR intro and test.
  for (const lang of LANGS) {
    add('magic-magnet', magnet.introLine(mm, 'free', lang));
    add('magic-magnet', magnet.introLine(mm, 'predict', lang));
    add('magic-magnet', magnet.testLine(mm, lang));
    for (const o of mmBaseObjects) add('magic-magnet', magnet.askTaskLine(mm, o.id, lang));
  }

  // Seed to Flower.
  const sd = loadSeedToFlower();
  for (const key of ['help', 'needWater', 'needSun'] as const) add('seed-to-flower', seed.seedFrLine(sd, key));
  for (const lang of LANGS) for (const st of SEED_STAGES) add('seed-to-flower', seed.stageLine(sd, st, lang));
  for (const lang of LANGS) {
    add('seed-to-flower', seed.seedTaskLine(sd, 'intro.free', lang));
    add('seed-to-flower', seed.seedTaskLine(sd, 'intro.ordered', lang));
  }

  // Memory Game: every card's name in French then Hebrew, the related-pair sentences and the end praise.
  const memory = loadMemoryGame();
  for (const pair of memory.pairs) {
    for (const item of pair.faces) for (const l of memoryNameLines(item)) add('memory-game', l);
    const relation = memoryRelationLine(pair);
    if (relation) add('memory-game', relation);
  }
  add('memory-game', { lineId: 'memory.praise.fr', lang: 'fr', text: 'Bravo !' });

  // De-duplicate ids; an id that maps to more than one text cannot have a single clip.
  const byId = new Map<string, GameVoiceLine>();
  const texts = new Map<string, Set<string>>();
  for (const l of out) {
    if (!byId.has(l.id)) byId.set(l.id, l);
    (texts.get(l.id) ?? texts.set(l.id, new Set()).get(l.id)!).add(l.text);
  }
  const conflicts: Record<string, string[]> = {};
  for (const [id, set] of texts) if (set.size > 1) conflicts[id] = [...set];
  const lines = [...byId.values()].filter((l) => !conflicts[l.id]);
  return { lines, conflicts };
}

export type { SpeechRequest };

/**
 * English game lines retired by French-first (2026-12-05): the games no longer request them, but their recorded clips
 * stay in public/audio and in audio-manifest.json, so the clip-coverage tests still need their text.
 * Only Kitchen Orchestra and Word Train have English clips; they are rebuilt from the content file's English strings.
 */
export function retiredEnglishGameLines(): { id: string; lang: 'en'; text: string }[] {
  const out: { id: string; lang: 'en'; text: string }[] = [];
  const add = (id: string, text: string) => out.push({ id, lang: 'en', text });
  const orch = loadKitchenOrchestra();
  add('orchestra.listen.en', orch.listenPrompt.en);
  add('orchestra.yourturn.en', orch.yourTurnPrompt.en);
  add('orchestra.retry.en', orch.retryPrompt.en);
  orch.thanks.en.forEach((t, i) => add(`orchestra.thanks.en.${i}`, t));
  for (const inst of orch.instruments) add(`orchestra.play.${inst.id}.en`, inst.prompts.en);
  const wt = loadWordTrain();
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
  for (const o of wt.objects) {
    add(`wordtrain.load.${o.id}.en`, wt.linesEn.loadFrame.replace('{word}', o.en));
    add(`wordtrain.name.${o.id}.en`, wt.linesEn.nameFrame.replace('{Word}', cap(o.en)));
    add(`wordtrain.other.${o.id}.en`, wt.linesEn.otherFrame.replace('{word}', o.en));
  }
  for (const w of wt.words.filter((x) => x.lang === 'en')) {
    add(`wordtrain.spell.${w.id}.en`, wt.linesEn.spellFrame.replace('{word}', w.word));
    add(`wordtrain.word.${w.id}.en`, wt.linesEn.wordFrame.replace('{letters}', w.word.split('').join(', ')).replace('{word}', w.word));
  }
  return out;
}

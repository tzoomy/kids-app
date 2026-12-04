import worldsJson from './worlds.json';
import animalRestaurantJson from './games/animal-restaurant.json';
import kitchenOrchestraJson from './games/kitchen-orchestra.json';
import sortingBedsJson from './games/sorting-beds.json';
import picnicTrainJson from './games/picnic-train.json';
import whosHidingJson from './games/who-is-hiding.json';
import whoLivesHereJson from './games/who-lives-here.json';
import leisureColouringJson from './games/leisure-colouring.json';
import wordTrainJson from './games/word-train.json';
import stickerBoardJson from './games/sticker-board.json';
import shadowMatchJson from './games/shadow-match.json';
import letterMonsterJson from './games/letter-monster.json';
import balloonPopJson from './games/balloon-pop.json';
import numberBridgeJson from './games/number-bridge.json';
import travelSuitcaseJson from './games/travel-suitcase.json';
import seedToFlowerJson from './games/seed-to-flower.json';
import potionLabJson from './games/potion-lab.json';
import sinkOrFloatJson from './games/sink-or-float.json';
import magicMagnetJson from './games/magic-magnet.json';
import memoryGameJson from './games/memory-game.json';
import memoryPairsJson from './memory-pairs.json';
import heJson from './i18n/he.json';
import audioManifestJson from './audio-manifest.json';
import {
  WorldsFileSchema,
  AnimalRestaurantContentSchema,
  KitchenOrchestraContentSchema,
  SortingBedsContentSchema,
  PicnicTrainContentSchema,
  WhosHidingContentSchema,
  WhoLivesHereContentSchema,
  LeisureColouringContentSchema,
  WordTrainContentSchema,
  StickerBoardContentSchema,
  ShadowMatchContentSchema,
  LetterMonsterContentSchema,
  BalloonPopContentSchema,
  NumberBridgeContentSchema,
  PotionLabContentSchema,
  SinkOrFloatContentSchema,
  TravelSuitcaseContentSchema,
  SeedToFlowerContentSchema,
  MagicMagnetContentSchema,
  MemoryGameMetaSchema,
  MemoryPairsFileSchema,
  MemoryGameContentSchema,
  type WorldsFile,
  type AnimalRestaurantContent,
  type KitchenOrchestraContent,
  type SortingBedsContent,
  type PicnicTrainContent,
  type WhosHidingContent,
  type WhoLivesHereContent,
  type LeisureColouringContent,
  type WordTrainContent,
  type StickerBoardContent,
  type ShadowMatchContent,
  type LetterMonsterContent,
  type BalloonPopContent,
  type NumberBridgeContent,
  type TravelSuitcaseContent,
  type SeedToFlowerContent,
  type PotionLabContent,
  type SinkOrFloatContent,
  type MagicMagnetContent,
  type MemoryGameContent,
} from './schema';
import type { AudioManifest } from '../core/audio/types';

/** Validates content once at module load. A broken content file fails fast, not at runtime on a tablet. */
export function loadWorlds(): WorldsFile {
  return WorldsFileSchema.parse(worldsJson);
}

export function loadAnimalRestaurant(): AnimalRestaurantContent {
  return AnimalRestaurantContentSchema.parse(animalRestaurantJson);
}

export function loadWhosHiding(): WhosHidingContent {
  return WhosHidingContentSchema.parse(whosHidingJson);
}

export function loadWhoLivesHere(): WhoLivesHereContent {
  return WhoLivesHereContentSchema.parse(whoLivesHereJson);
}

export function loadHeStrings(): typeof heJson {
  return heJson;
}

export function loadKitchenOrchestra(): KitchenOrchestraContent {
  return KitchenOrchestraContentSchema.parse(kitchenOrchestraJson);
}

export function loadSortingBeds(): SortingBedsContent {
  return SortingBedsContentSchema.parse(sortingBedsJson);
}

export function loadPicnicTrain(): PicnicTrainContent {
  return PicnicTrainContentSchema.parse(picnicTrainJson);
}

export function loadLeisureColouring(): LeisureColouringContent {
  return LeisureColouringContentSchema.parse(leisureColouringJson);
}

export function loadWordTrain(): WordTrainContent {
  return WordTrainContentSchema.parse(wordTrainJson);
}

export function loadStickerBoard(): StickerBoardContent {
  return StickerBoardContentSchema.parse(stickerBoardJson);
}

/** Shadow Match content. Its animals come from Who's Hiding? (`animalsFrom`); every animal needs a Hebrew name. */
export function loadShadowMatch(): ShadowMatchContent {
  const content = ShadowMatchContentSchema.parse(shadowMatchJson);
  const animals = loadWhosHiding().animals;
  for (const a of animals) {
    if (!content.namesHe[a.id]) throw new Error(`shadow-match: missing Hebrew name for "${a.id}"`);
  }
  for (const level of content.adaptive.levels) {
    if ((level.choiceCount ?? 0) > animals.length) throw new Error('shadow-match: choiceCount exceeds the number of animals');
  }
  return content;
}

export function loadLetterMonster(): LetterMonsterContent {
  return LetterMonsterContentSchema.parse(letterMonsterJson);
}

export function loadBalloonPop(): BalloonPopContent {
  return BalloonPopContentSchema.parse(balloonPopJson);
}

export function loadNumberBridge(): NumberBridgeContent {
  return NumberBridgeContentSchema.parse(numberBridgeJson);
}

export function loadPotionLab(): PotionLabContent {
  return PotionLabContentSchema.parse(potionLabJson);
}

export function loadSinkOrFloat(): SinkOrFloatContent {
  return SinkOrFloatContentSchema.parse(sinkOrFloatJson);
}

export function loadTravelSuitcase(): TravelSuitcaseContent {
  return TravelSuitcaseContentSchema.parse(travelSuitcaseJson);
}

export function loadSeedToFlower(): SeedToFlowerContent {
  return SeedToFlowerContentSchema.parse(seedToFlowerJson);
}

export function loadMagicMagnet(): MagicMagnetContent {
  return MagicMagnetContentSchema.parse(magicMagnetJson);
}

export function loadMemoryGame(): MemoryGameContent {
  const meta = MemoryGameMetaSchema.parse(memoryGameJson);
  const { pairs } = MemoryPairsFileSchema.parse(memoryPairsJson);
  return MemoryGameContentSchema.parse({ ...meta, pairs });
}

export function loadAudioManifest(): AudioManifest {
  const manifest: AudioManifest = {};
  for (const [key, value] of Object.entries(audioManifestJson)) {
    if (key === '_comment') continue;
    manifest[key] = value as string;
  }
  return manifest;
}

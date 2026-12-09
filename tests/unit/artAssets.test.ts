// Guards the real art contract: the manifest and the animal rigs agree with each other and
// with the files under public/ (every SVG < 15 KB, see docs/ANIMATION.md; image-model WebP <= 60 KB; scene WebPs at their manifest size).
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ART_MANIFEST } from '../../src/assets/art/manifest';
import { COLOURING_ART_MANIFEST } from '../../src/assets/art/colouringManifest';
import { STICKER_BOARD_ART_MANIFEST } from '@/assets/art/stickerBoardManifest';
import { WARDROBE_ART_MANIFEST } from '@/assets/art/wardrobeManifest';
import { ANIMAL_RIGS, ANIMAL_ART_KINDS, CHARACTER_RIGS, HABITAT_ANIMAL_RIGS, HABITAT_ANIMAL_KINDS } from '../../src/assets/art/rigs';
import { registerAnimalRigs, registerArtManifest, resetArtRegistry, getArtManifest, rigTextureKeys, foodArtKey, propArtKey, sceneArtKey, fxArtKey, instrumentArtKey, flowerArtKey, itemArtKey, homeArtKey, trainArtKey } from '../../src/anim/artRegistry';

import balloonPopJson from '../../src/content/games/balloon-pop.json';
import restaurantJson from '../../src/content/games/animal-restaurant.json';
import { DIGIT_BALLOON_COLORS } from '../../src/games/balloon/balloonRound';

const PUBLIC_DIR = path.resolve(__dirname, '../../public');
const ROOT_DIR = path.resolve(__dirname, '../..');
// Mirrors ANIMAL_KINDS in src/assets/vectorArt.ts (not imported: it pulls in Phaser).
const ANIMAL_KINDS = ['lion', 'rabbit', 'cat', 'bear', 'dog', 'panda'];
const MAX_SVG_BYTES = 15 * 1024;
const MAX_WEBP_BYTES = 60 * 1024;

/** Width and height from a WebP header (VP8, VP8L or VP8X), or undefined when the file is not a WebP. */
function webpSize(buf: Buffer): { width: number; height: number } | undefined {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return undefined;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  if (chunk === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
  }
  return undefined;
}

beforeEach(() => {
  resetArtRegistry();
  registerArtManifest(ART_MANIFEST);
  registerAnimalRigs(ANIMAL_RIGS);
  registerAnimalRigs(CHARACTER_RIGS);
  registerAnimalRigs(HABITAT_ANIMAL_RIGS);
});

describe('real art manifest', () => {
  it('has unique keys and urls', () => {
    expect(new Set(ART_MANIFEST.map((e) => e.key)).size).toBe(ART_MANIFEST.length);
    expect(new Set(ART_MANIFEST.map((e) => e.url)).size).toBe(ART_MANIFEST.length);
  });

  it('points every entry at an existing SVG (below 15 KB) or WebP (up to 60 KB) under public/', () => {
    for (const e of ART_MANIFEST) {
      const file = path.join(PUBLIC_DIR, e.url);
      expect(fs.existsSync(file), `${e.url} exists`).toBe(true);
      expect(e.url, `${e.url} type`).toMatch(/\.(svg|webp)$/);
      if (e.url.endsWith('.webp')) {
        expect(fs.statSync(file).size, `${e.url} size`).toBeLessThanOrEqual(MAX_WEBP_BYTES);
        // Scene and picker backdrops load at their intrinsic size, so the manifest must state it.
        if (/^art\/(scenes\/|ui\/picker\/bg\.)/.test(e.url)) {
          expect(webpSize(fs.readFileSync(file)), `${e.url} WebP size`).toEqual({ width: e.width, height: e.height });
        }
      } else expect(fs.statSync(file).size, `${e.url} size`).toBeLessThan(MAX_SVG_BYTES);
      expect(e.width).toBeGreaterThan(0);
      expect(e.height).toBeGreaterThan(0);
    }
  });

  it('has no SVG or scene WebP under public/art that the manifest does not list', () => {
    // Colouring Time art is lazy-loaded (never in the boot ART_MANIFEST, AC-34).
    const lazyColouring = COLOURING_ART_MANIFEST.map((e) => e.url);
    // Sticker Board art is lazy-loaded when its scene opens (docs/specs/sticker-board.md).
    const lazyStickers = STICKER_BOARD_ART_MANIFEST.map((e) => e.url);
    // Wardrobe accessories are lazy-loaded too (docs/contracts/wardrobe-art.md).
    const lazyWardrobe = WARDROBE_ART_MANIFEST.map((e) => e.url);
    const listed = new Set([...ART_MANIFEST.map((e) => e.url), ...lazyColouring, ...lazyStickers, ...lazyWardrobe]);
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
    const sceneArt = (f: string) => f.endsWith('.svg') || (f.endsWith('.webp') && /art[\\/](scenes[\\/]|ui[\\/]picker[\\/]bg\.)/.test(f));
    for (const f of walk(path.join(PUBLIC_DIR, 'art')).filter(sceneArt)) {
      expect(listed.has(path.relative(PUBLIC_DIR, f).split(path.sep).join('/')), f).toBe(true);
    }
  });

  it('registers the shared props, fx and restaurant scene pieces', () => {
    expect(propArtKey('plate')).toBeDefined();
    expect(propArtKey('plate-shadow')).toBeDefined();
    for (const fx of ['star', 'sparkle', 'heart', 'crumb'] as const) expect(fxArtKey(fx)).toBeDefined();
    for (const name of ['bg-landscape', 'bg-portrait', 'counter']) expect(sceneArtKey('restaurant', name)).toBeDefined();
    expect(foodArtKey('apple')).toBeDefined();
  });

  it('registers Who\'s Hiding? and Kitchen Orchestra art', () => {
    for (const name of ['bush-round-back', 'bush-round-front', 'bush-tall-back', 'bush-tall-front']) {
      expect(propArtKey(name), name).toBeDefined();
    }
    for (const name of ['bg-landscape', 'bg-portrait']) {
      expect(sceneArtKey('hiding', name), `hiding/${name}`).toBeDefined();
      expect(sceneArtKey('kitchen', name), `kitchen/${name}`).toBeDefined();
    }
    for (const name of ['pot', 'pan', 'glass-low', 'glass-mid', 'glass-high']) {
      expect(instrumentArtKey(name), name).toBeDefined();
    }
    expect(fxArtKey('instrument-glow')).toBe('fx-instrument-glow');
    expect(getArtManifest().find((e) => e.key === 'fx-instrument-glow')?.url).toBe('art/fx/instrument-glow.webp');
  });

  it('registers Language House game-picker assets and ensures picker-close is at least 64x64', () => {
    const registered = getArtManifest();
    for (const key of [
      'picker-card-animal-restaurant',
      'picker-card-kitchen-orchestra',
      'picker-close',
      'picker-bg',
    ]) {
      expect(ART_MANIFEST.find((e) => e.key === key), `${key} in ART_MANIFEST`).toBeDefined();
      expect(registered.find((e) => e.key === key), `${key} registered`).toBeDefined();
    }
    const closeEntry = ART_MANIFEST.find((e) => e.key === 'picker-close');
    expect(closeEntry?.width).toBeGreaterThanOrEqual(64);
    expect(closeEntry?.height).toBeGreaterThanOrEqual(64);
  });

  it('registers Sorting Beds and Travel Suitcase art', () => {
    for (const name of ['garden-bed-back', 'garden-bed-front', 'rule-sign-post', 'rule-sign-plaque', 'shelf', 'suitcase-back', 'suitcase-front']) {
      expect(propArtKey(name), name).toBeDefined();
    }
    for (const name of ['rule-icon-color-red', 'rule-icon-color-yellow', 'rule-icon-color-blue', 'rule-icon-shape-tulip', 'rule-icon-shape-daisy', 'rule-icon-shape-round', 'rule-icon-size-small', 'rule-icon-size-large']) {
      expect(propArtKey(name), name).toBeDefined();
    }
    expect(flowerArtKey('stem-small')).toBeDefined();
    expect(flowerArtKey('stem-large')).toBeDefined();
    for (const shape of ['tulip', 'daisy', 'round']) {
      for (const color of ['red', 'yellow', 'blue']) {
        expect(flowerArtKey(`bloom-${shape}-${color}`), `bloom-${shape}-${color}`).toBeDefined();
      }
    }
    for (const name of ['bg-landscape', 'bg-portrait']) {
      expect(sceneArtKey('number-garden', name), `number-garden/${name}`).toBeDefined();
      expect(sceneArtKey('language-house', name), `language-house/${name}`).toBeDefined();
    }
    for (const name of ['hat', 'hat-yellow', 'hat-blue', 'shoes', 'shoes-red', 'shoes-yellow', 'sunglasses', 'ball', 'ball-red', 'ball-blue', 'book', 'coat', 'coat-red', 'coat-blue', 'shirt', 'shirt-yellow', 'shirt-blue', 'socks', 'bottle', 'toothbrush', 'teddy', 'umbrella']) {
      expect(itemArtKey(name), name).toBeDefined();
    }
  });

  it('resolves foodArtKey to the base food art', () => {
    expect(foodArtKey('apple')).toBe('food-apple');
    expect(foodArtKey('banana')).toBe('food-banana');
    expect(foodArtKey('grapes')).toBe('food-grapes');
    expect(foodArtKey('pear')).toBe('food-pear');
    // Image-model WebPs keep French file names and resolve by the food-<id> key.
    for (const id of ['broccoli', 'egg', 'pizza', 'kiwi', 'honey', 'pineapple', 'corn']) expect(foodArtKey(id), id).toBe(`food-${id}`);
  });

  it('registers the leftover art: scene backgrounds, Number Bridge pieces, balloons and the recoloured foods', () => {
    for (const scene of ['letter-monster', 'potion-lab', 'sink-or-float', 'magic-magnet', 'wardrobe']) {
      for (const name of ['bg-landscape', 'bg-portrait']) expect(sceneArtKey(scene, name), `${scene}/${name}`).toBe(`${scene}-${name}`);
    }
    for (const name of ['bunny', 'river-landscape', 'river-portrait']) expect(sceneArtKey('number-bridge', name), name).toBe(`number-bridge-${name}`);
    // Every balloon colour (round colours and digit colours) has art, plus the pop burst; the files live under art/balloon-pop/.
    const colours = new Set<string>([...balloonPopJson.colors.map((c) => c.color), ...DIGIT_BALLOON_COLORS]);
    for (const c of colours) {
      expect(getArtManifest().find((e) => e.key === `balloon-pop-${c}`)?.url, c).toBe(`art/balloon-pop/balloon-${c}.webp`);
    }
    expect(getArtManifest().find((e) => e.key === 'balloon-pop-burst')?.url).toBe('art/balloon-pop/balloon-pop-burst.webp');
    // Every variant colour of every colour-variant food resolves: the item's own colour to food-<id>, the other to food-<id>-<colour>.
    for (const item of restaurantJson.items.filter((i) => 'variants' in i && i.variants)) {
      for (const v of item.variants!) {
        const key = v.color === item.color ? `food-${item.id}` : `food-${item.id}-${v.color}`;
        expect(foodArtKey(v.color === item.color ? item.id : `${item.id}-${v.color}`), `${item.id} ${v.color}`).toBe(key);
      }
    }
    expect(fs.readFileSync(path.join(ROOT_DIR, 'vite.config.ts'), 'utf8')).toMatch(/art\/balloon-pop\/\*\.webp/);
  });

  it('leaves no code-drawn source behind for the balloons, the five scene backgrounds, the bunny, the river and the variant foods', () => {
    const read = (f: string) => fs.readFileSync(path.join(ROOT_DIR, 'src/games', f), 'utf8');
    expect(read('balloon/BalloonScene.ts')).not.toMatch(/fillEllipse|fillTriangle|strokeEllipse/);
    const bridge = read('numberBridge/NumberBridgeScene.ts');
    expect(bridge).not.toMatch(/drawAnimal|streamH/);
    expect(bridge).toMatch(/sceneArtKey\('number-bridge', 'bunny'\)/);
    const food = read('restaurant/restaurantArt.ts');
    expect(food).not.toMatch(/TODO/);
    expect(food).not.toMatch(/drawFoodIcon\(scene, choice\.item\.shape, choice\.color/);
    for (const f of ['letterMonster/LetterMonsterScene.ts', 'potionLab/PotionScene.ts', 'sinkFloat/SinkFloatScene.ts', 'magicMagnet/MagnetScene.ts', 'wardrobe/WardrobeScene.ts']) {
      const src = read(f);
      expect(src, f).toMatch(/sceneArtKey\('[a-z-]+', \w+ >= \w+ \? 'bg-landscape' : 'bg-portrait'\)/);
      expect(src, f).not.toMatch(/setBackgroundColor|paintFloor|0xd8a46f/);
    }
  });

  it('registers Sorting Beds flower-basket and layered back/front props with matching dimensions', () => {
    const keys = ['flower-basket', 'flower-basket-back', 'flower-basket-front'] as const;
    const entries = keys.map((key) => {
      const entry = ART_MANIFEST.find((e) => e.key === key);
      expect(entry, key).toBeDefined();
      return entry!;
    });
    // Back/front are the 500x384 WebP redo (same 520x400 aspect as the legacy single-layer SVG).
    expect([entries[2].width, entries[2].height]).toEqual([entries[1].width, entries[1].height]);
    expect(entries[1].width / entries[1].height).toBeCloseTo(entries[0].width / entries[0].height, 1);
    expect(propArtKey('flower-basket')).toBe('flower-basket');
    expect(propArtKey('flower-basket-back')).toBe('flower-basket-back');
    expect(propArtKey('flower-basket-front')).toBe('flower-basket-front');
  });

  it('registers Who Lives Here? and Picnic Train art', () => {
    for (const name of ['nest-back', 'nest-front', 'burrow-back', 'burrow-front', 'pond-back', 'pond-front', 'hive-back', 'hive-front', 'kennel-back', 'kennel-front', 'tree-hollow-back', 'tree-hollow-front']) {
      expect(homeArtKey(name), name).toBeDefined();
    }
    for (const name of ['clue-icon-feather', 'clue-icon-leaf', 'picnic-basket']) {
      expect(propArtKey(name), name).toBeDefined();
    }
    for (const name of ['engine', 'car', 'car-single', 'seat-outline', 'item-outline']) {
      expect(trainArtKey(name), name).toBeDefined();
    }
    for (const name of ['bg-landscape', 'bg-portrait']) {
      expect(sceneArtKey('habitats', name), `habitats/${name}`).toBeDefined();
      expect(sceneArtKey('picnic-train', name), `picnic-train/${name}`).toBeDefined();
    }
  });
});

describe('real animal rigs', () => {
  it('has a complete rig for every animal kind the restaurant can pick', () => {
    for (const kind of ANIMAL_KINDS) {
      const rig = ANIMAL_RIGS[kind];
      expect(rig, `rig for ${kind}`).toBeDefined();
      expect(rig.kind).toBe(kind);
      for (const id of ['body', 'head']) expect(rig.parts[id], `${kind}.${id}`).toBeDefined();
      expect(rigTextureKeys(rig), `${kind} textures are all in the manifest`).toBeDefined();
    }
  });

  it('matches every rig part size to its manifest entry', () => {
    for (const rig of Object.values(ANIMAL_RIGS)) {
      for (const part of Object.values(rig.parts)) {
        const entry = ART_MANIFEST.find((e) => e.url === `art/animals/${rig.kind}/${part.key}.webp` || e.url === `art/animals/${rig.kind}/${part.key}.svg`);
        expect(entry, `${rig.kind}/${part.key}`).toBeDefined();
        expect([entry?.width, entry?.height], `${rig.kind}/${part.key} size`).toEqual([part.width, part.height]);
      }
    }
  });

  it('keeps every animal ear above the Who\'s Hiding? L5 reveal line (0.3), still overlapping the head', () => {
    // L5 hides the animal so only the top 30% of its rig shows (feet at y=0, so the line is at
    // -(1 - 0.3) * height). The ears are the only clue left there, so each ear's top must clear
    // the line by a readable margin, and its bottom must still tuck under the head when fully shown.
    const L5_REVEAL = 0.3;
    const MIN_EAR_ABOVE_LINE = 24;
    for (const kind of ANIMAL_KINDS) {
      const rig = ANIMAL_RIGS[kind];
      const line = -(1 - L5_REVEAL) * rig.height;
      const head = rig.parts.head;
      const headTop = head.y - head.originY * head.height;
      for (const id of ['earL', 'earR']) {
        const ear = rig.parts[id];
        expect(ear, `${kind}.${id}`).toBeDefined();
        const earTop = ear.y - ear.originY * ear.height;
        const earBottom = earTop + ear.height;
        expect(line - earTop, `${kind}.${id} top clears the L5 line`).toBeGreaterThanOrEqual(MIN_EAR_ABOVE_LINE);
        expect(earBottom, `${kind}.${id} reaches below the head top`).toBeGreaterThan(headTop);
      }
    }
  });
});

describe('chef rig', () => {
  it('is complete, registered, and kept out of the restaurant animal list', () => {
    expect(ANIMAL_RIGS.chef).toBeUndefined();
    const rig = CHARACTER_RIGS.chef;
    expect(rig, 'chef rig').toBeDefined();
    expect(rig.kind).toBe('chef');
    for (const id of ['body', 'head', 'hat', 'eyeL', 'eyeR', 'mouth']) {
      expect(rig.parts[id], `chef.${id}`).toBeDefined();
    }
    expect(rigTextureKeys(rig), 'chef textures are all in the manifest').toBeDefined();
  });

  it('matches every chef part size to its manifest entry', () => {
    const rig = CHARACTER_RIGS.chef;
    for (const part of Object.values(rig.parts)) {
      const entry = ART_MANIFEST.find((e) => e.url === `art/characters/${rig.kind}/${part.key}.webp` || e.url === `art/characters/${rig.kind}/${part.key}.svg`);
      expect(entry, `chef/${part.key}`).toBeDefined();
      expect([entry?.width, entry?.height], `chef/${part.key} size`).toEqual([part.width, part.height]);
    }
  });
});

describe('habitat animal rigs', () => {
  it('is complete, registered, and kept out of the restaurant animal list', () => {
    for (const kind of HABITAT_ANIMAL_KINDS) {
      expect(ANIMAL_ART_KINDS.includes(kind), `${kind} must not be a restaurant kind`).toBe(false);
      const rig = HABITAT_ANIMAL_RIGS[kind];
      expect(rig, `rig for ${kind}`).toBeDefined();
      expect(rig.kind).toBe(kind);
      for (const id of ['body', 'head']) expect(rig.parts[id], `${kind}.${id}`).toBeDefined();
      expect(rigTextureKeys(rig), `${kind} textures are all in the manifest`).toBeDefined();
    }
  });

  it('matches every habitat rig part size to its manifest entry', () => {
    for (const rig of Object.values(HABITAT_ANIMAL_RIGS)) {
      for (const part of Object.values(rig.parts)) {
        const entry = ART_MANIFEST.find((e) => e.url === `art/animals/${rig.kind}/${part.key}.webp` || e.url === `art/animals/${rig.kind}/${part.key}.svg`);
        expect(entry, `${rig.kind}/${part.key}`).toBeDefined();
        expect([entry?.width, entry?.height], `${rig.kind}/${part.key} size`).toEqual([part.width, part.height]);
      }
    }
  });
});

// Pluggable art source. Pure (no Phaser). Today nothing is registered, so every lookup
// falls back to the procedural art in src/assets/vectorArt.ts. When the art branch
// lands, wiring it in is two lines in src/anim/registerArt.ts:
//   registerAnimalRigs(ANIMAL_RIGS);
//   registerArtManifest(ART_MANIFEST);
import type { AnimalRig, ArtManifestEntry } from './rigTypes';

let rigs: Record<string, AnimalRig> = {};
let manifest: ArtManifestEntry[] = [];
let byUrl = new Map<string, ArtManifestEntry>();

function normalizeUrl(url: string): string {
  return url.replace(/^\.?\//, '');
}

export function registerAnimalRigs(next: Record<string, AnimalRig>): void {
  rigs = { ...rigs, ...next };
}

export function registerArtManifest(entries: readonly ArtManifestEntry[]): void {
  for (const e of entries) {
    const entry = { ...e, url: normalizeUrl(e.url) };
    const existing = manifest.findIndex((m) => m.key === entry.key);
    if (existing >= 0) manifest[existing] = entry;
    else manifest.push(entry);
    byUrl.set(entry.url, entry);
  }
}

/** Test helper: forget everything registered. */
export function resetArtRegistry(): void {
  rigs = {};
  manifest = [];
  byUrl = new Map();
}

export function getArtManifest(): readonly ArtManifestEntry[] {
  return manifest;
}

export function getAnimalRig(kind: string): AnimalRig | undefined {
  return rigs[kind];
}

export function registeredAnimalKinds(): string[] {
  return Object.keys(rigs);
}

/** Texture key of the manifest entry at a relative url, if registered. */
export function keyForUrl(url: string): string | undefined {
  return byUrl.get(normalizeUrl(url))?.key;
}

/** Part keys are file names ("ear-left") and repeat across kinds, so resolve by path. */
export function animalPartKey(kind: string, partKey: string): string | undefined {
  // Rig parts migrate to image-model WebPs one animal at a time; the SVG lookup stays for animals that still ship vector parts.
  return (
    keyForUrl(`art/animals/${kind}/${partKey}.webp`) ??
    keyForUrl(`art/animals/${kind}/${partKey}.svg`) ??
    keyForUrl(`art/characters/${kind}/${partKey}.webp`) ??
    keyForUrl(`art/characters/${kind}/${partKey}.svg`)
  );
}

export function foodArtKey(foodId: string): string | undefined {
  // The shared foods are image-model WebPs; the SVG lookup stays for foods that still ship vector art.
  // Ending foods with French file names (miel, ananas, mais, brocoli) resolve by their `food-<id>` key.
  return keyForUrl(`art/foods/${foodId}.webp`) ?? keyForUrl(`art/foods/${foodId}.svg`) ?? keyForKey(`food-${foodId}`);
}

function keyForKey(key: string): string | undefined {
  return manifest.some((m) => m.key === key) ? key : undefined;
}

/** Props migrate to image-model WebPs one game at a time; the SVG lookup stays for props that still ship vector art. */
export function propArtKey(name: string): string | undefined {
  return keyForUrl(`art/props/${name}.webp`) ?? keyForUrl(`art/props/${name}.svg`);
}

/** Scene backgrounds are image-model WebPs; the SVG lookup stays for scenes that still ship vector art. */
export function sceneArtKey(scene: string, name: string): string | undefined {
  return keyForUrl(`art/scenes/${scene}/${name}.webp`) ?? keyForUrl(`art/scenes/${scene}/${name}.svg`);
}

/** FX particles are image-model WebPs (2x-4x the 64px FX box); the SVG lookup stays for fx that still ship vector art. */
export function fxArtKey(name: string): string | undefined {
  return keyForUrl(`art/fx/${name}.webp`) ?? keyForUrl(`art/fx/${name}.svg`);
}

/** Kitchen instruments are image-model WebPs; the SVG lookup stays as a fallback. */
export function instrumentArtKey(name: string): string | undefined {
  return keyForUrl(`art/instruments/${name}.webp`) ?? keyForUrl(`art/instruments/${name}.svg`);
}

export function homeArtKey(name: string): string | undefined {
  return keyForUrl(`art/homes/${name}.webp`);
}

/** Train pieces are image-model WebPs; the scaffold outlines (seat, item) are still SVG. */
export function trainArtKey(name: string): string | undefined {
  return keyForUrl(`art/train/${name}.webp`) ?? keyForUrl(`art/train/${name}.svg`);
}

/** Flower stems and blooms are image-model WebPs; the SVG lookup stays as a fallback. */
export function flowerArtKey(name: string): string | undefined {
  return keyForUrl(`art/flowers/${name}.webp`) ?? keyForUrl(`art/flowers/${name}.svg`);
}

/** Map building art (`art/buildings/<world-id>.webp`, style A); the procedural building is the fallback. */
export function buildingArtKey(worldId: string): string | undefined {
  return keyForUrl(`art/buildings/${worldId}.webp`) ?? keyForUrl(`art/buildings/${worldId}.svg`);
}

/** Travel Suitcase items are image-model WebPs; the SVG lookup stays as a fallback. */
export function itemArtKey(name: string): string | undefined {
  return keyForUrl(`art/items/${name}.webp`) ?? keyForUrl(`art/items/${name}.svg`);
}

/**
 * Lists every texture key a rig needs (parts plus the eye-closed and mouth variants),
 * or undefined when any of them is not in the manifest. The Character uses this to
 * decide between the full rig and the single-image fallback.
 */
export function rigTextureKeys(rig: AnimalRig): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  const fileKeys = new Set<string>([
    ...Object.values(rig.parts).map((p) => p.key),
    rig.eyeClosedKey,
    rig.mouthKeys.smile,
    rig.mouthKeys.open,
    rig.mouthKeys.hmm,
  ]);
  for (const fileKey of fileKeys) {
    const key = animalPartKey(rig.kind, fileKey);
    if (!key) return undefined;
    out[fileKey] = key;
  }
  return out;
}

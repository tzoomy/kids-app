// Queues every file in the registered art manifest on a Phaser loader (SVGs rasterised at the
// manifest size; raster WebP/PNG/JPEG files at their intrinsic size, so display code scales them). Missing files
// only log a warning; the PreloadScene also has a hard timeout so it never blocks.
import type Phaser from 'phaser';
import type { ArtManifestEntry } from './rigTypes';

/** Joins the Vite base URL ("/kids-app/") with a relative asset url ("art/x.svg"). */
export function assetUrl(base: string, url: string): string {
  const b = base.endsWith('/') ? base : `${base}/`;
  return `${b}${url.replace(/^\.?\//, '')}`;
}

/** True for raster art (WebP/PNG/JPEG), which loads as an image instead of an SVG. */
export function isRasterArtUrl(url: string): boolean {
  return /\.(?:webp|png|jpe?g)$/i.test(url);
}

/** True for a full-screen background of the orientation that is not in use (e.g. `*-bg-portrait` on a landscape canvas). */
export function isInactiveOrientationKey(key: string, landscape: boolean): boolean {
  return landscape ? key.endsWith('-bg-portrait') : key.endsWith('-bg-landscape');
}

/**
 * Returns how many files were queued (already-loaded keys are skipped). The canvas size is
 * fixed at boot, so backgrounds for the other orientation are never loaded.
 */
export function queueArtManifest(
  scene: Phaser.Scene,
  entries: readonly ArtManifestEntry[],
  base: string,
  landscape: boolean = scene.scale.width >= scene.scale.height,
): number {
  let queued = 0;
  for (const e of entries) {
    if (scene.textures.exists(e.key) || isInactiveOrientationKey(e.key, landscape)) continue;
    if (isRasterArtUrl(e.url)) scene.load.image(e.key, assetUrl(base, e.url));
    else scene.load.svg(e.key, assetUrl(base, e.url), { width: e.width, height: e.height });
    queued++;
  }
  return queued;
}

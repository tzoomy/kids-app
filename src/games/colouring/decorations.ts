// Colouring Time background craft props: the box of each prop drawn in the background WebP, in game units of the
// base canvas (1280x800 landscape, 800x1280 portrait; the art is 16:10 and cover-scaled onto the canvas, anchored top-left). The wood planks
// carry no prop, so they are never reported. Measured from public/art/scenes/leisure-colouring/bg-*.webp with a few
// px of slack; re-measure when the art changes. Pure data, no Phaser and no DOM.
import type { VuRect } from './pageGeometry';

export type DecorationList = ReadonlyArray<{ id: string; rect: VuRect }>;

export const BACKGROUND_DECORATIONS: Readonly<Record<'leisure-colouring-bg-landscape' | 'leisure-colouring-bg-portrait', DecorationList>> = {
  'leisure-colouring-bg-landscape': [
    { id: 'deco-crayons', rect: { x: 90, y: 276, width: 144, height: 114 } },
    { id: 'deco-eraser', rect: { x: 53, y: 416, width: 83, height: 67 } },
    { id: 'deco-pencil-cup', rect: { x: 182, y: 408, width: 101, height: 139 } },
    { id: 'deco-palette', rect: { x: 16, y: 549, width: 224, height: 248 } },
    { id: 'deco-sparkle-1', rect: { x: 146, y: 211, width: 33, height: 45 } },
    { id: 'deco-sparkle-2', rect: { x: 46, y: 520, width: 16, height: 18 } },
  ],
  'leisure-colouring-bg-portrait': [
    { id: 'deco-crayons', rect: { x: 24, y: 898, width: 165, height: 108 } },
    { id: 'deco-eraser', rect: { x: 600, y: 902, width: 46, height: 46 } },
    { id: 'deco-palette', rect: { x: 590, y: 883, width: 197, height: 136 } },
    { id: 'deco-sparkle-1', rect: { x: 760, y: 885, width: 19, height: 19 } },
  ],
};

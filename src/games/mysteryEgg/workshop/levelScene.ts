// The scene-only part of a Workshop level config (`decor.scene` in src/content/workshop-levels/lNN.json): what the generic level scene
// draws (sleeper, tray views, start object art) and the board poses that differ from the drop pose. Never physics. Pure TS, no Phaser.
import { z } from 'zod';
import type { LevelDef } from './engine/levelDef';
import type { TrayPartDef } from './WorkshopScene';

const point = z.object({ x: z.number(), y: z.number() });

const trayPart = z.object({
  id: z.string(),
  kind: z.string(),
  art: z.string(),
  home: point,
  trayScale: z.number(),
  minHit: z.number(),
  boardScaleX: z.number().optional(),
  traySway: z.boolean().optional(),
  startFlipped: z.boolean().optional(),
});

const sceneConfig = z.object({
  /** Who sleeps in the level (art `char-<who>-asleep|stir|awake`, `bg-<who>-fg`), where and how big. */
  sleeper: z.object({ who: z.enum(['moustache', 'bruno']), x: z.number(), y: z.number(), scale: z.number() }),
  /** One view per def tray copy. */
  tray: z.array(trayPart).min(1),
  /** The start object's art (the ball, Bruno's parcel). */
  startArt: z.enum(['part-ball', 'prop-parcel']).default('part-ball'),
  releaseSfx: z.enum(['sfx-ball-roll', 'sfx-ws-trapdoor']).default('sfx-ball-roll'),
  /** A cosmetic reward the sleeper hands Bip on the win (L3: the whisk). */
  reward: z.object({ art: z.string() }).optional(),
  /** Board poses that are not the drop pose: by part kind, optionally only on one socket, a fixed point and/or an angle (degrees, clockwise). */
  poses: z.array(z.object({ kind: z.string(), socket: z.string().optional(), at: point.optional(), angle: z.number() })).default([]),
  /** A minimal config waiting for its real design (the new L1, until the Band 1 doc). */
  placeholder: z.boolean().default(false),
});

export type LevelSceneConfig = z.infer<typeof sceneConfig>;

const cache = new WeakMap<LevelDef, LevelSceneConfig>();

/** The scene config of a level def; throws naming the level when it is missing or malformed. */
export function levelSceneConfig(def: LevelDef): LevelSceneConfig {
  const hit = cache.get(def);
  if (hit) return hit;
  const parsed = sceneConfig.safeParse(def.decor.scene);
  if (!parsed.success) throw new Error(`LevelDef ${String(def.id)}: decor.scene is invalid: ${parsed.error.message}`);
  cache.set(def, parsed.data);
  return parsed.data;
}

export function trayViewsOf(def: LevelDef): readonly TrayPartDef[] {
  return levelSceneConfig(def).tray;
}

/** Where a part sits on the board once placed in `socketId` (dropped at `at`), and its angle in degrees clockwise. */
export function boardPoseOf(def: LevelDef, kind: string, socketId: string, at: { x: number; y: number }): { x: number; y: number; angle: number } {
  const pose = levelSceneConfig(def).poses.find((p) => p.kind === kind && (p.socket === undefined || p.socket === socketId));
  if (!pose) return { x: at.x, y: at.y, angle: 0 };
  return { x: pose.at?.x ?? at.x, y: pose.at?.y ?? at.y, angle: pose.angle };
}

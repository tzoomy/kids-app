// The scene-only part of a Workshop level config (`decor.scene` in src/content/workshop-levels/lNN.json): what the generic level scene
// draws (sleeper, tray views, start object art) and the board poses that differ from the drop pose. Never physics. Pure TS, no Phaser.
import { z } from 'zod';
import { displaySize } from '../assets';
import type { LevelDef } from './engine/levelDef';
import type { TrayPartDef } from './WorkshopScene';
import type { VoLine } from './voice/voRegistry';

// The closed lists a level config picks from. Extending one is a one-line change here plus what the new value needs elsewhere:
/** Sleepers (`decor.scene.sleeper.who`): a new one also needs its art (`char-<who>-asleep|stir|awake`, `bg-<who>-fg`) and its VO lines
 * (voice/voRegistry.ts, whose cast must name it: the guard below fails tsc otherwise). The scene's speaker is whoever the config names. */
export const SLEEPERS = ['moustache', 'bruno'] as const;
export type SleeperId = (typeof SLEEPERS)[number];
/** Start-object art (`decor.scene.startArt`): a new one also needs its scale in WorkshopLevelScene's START_VIEW_SCALE (tsc enforces the row). */
export const START_ARTS = ['part-ball', 'prop-parcel'] as const;
export type StartArt = (typeof START_ARTS)[number];
/** Release sounds (`decor.scene.releaseSfx`), played by playEggSfx when the start object is released. */
export const RELEASE_SFX = ['sfx-ball-roll', 'sfx-ws-trapdoor'] as const;
export type ReleaseSfx = (typeof RELEASE_SFX)[number];

/** Every sleeper is a voiced character (compile-time guard). */
const SLEEPERS_ARE_VO_CAST: readonly VoLine['character'][] = SLEEPERS;
void SLEEPERS_ARE_VO_CAST;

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
  sleeper: z.object({ who: z.enum(SLEEPERS), x: z.number(), y: z.number(), scale: z.number() }),
  /** One view per def tray copy. */
  tray: z.array(trayPart).min(1),
  /** The start object's art (the ball, Bruno's parcel). */
  startArt: z.enum(START_ARTS).default('part-ball'),
  releaseSfx: z.enum(RELEASE_SFX).default('sfx-ball-roll'),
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

/** The board box (px) the asleep sleeper is drawn in: its art's display size times the config's scale, centred on the config's point. */
export function sleeperBox(def: LevelDef): { x0: number; y0: number; x1: number; y1: number } {
  const { who, x, y, scale } = levelSceneConfig(def).sleeper;
  const { w, h } = displaySize(`char-${who}-asleep`);
  return { x0: x - (w * scale) / 2, y0: y - (h * scale) / 2, x1: x + (w * scale) / 2, y1: y + (h * scale) / 2 };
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

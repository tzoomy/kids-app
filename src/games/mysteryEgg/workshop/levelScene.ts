// The scene-only part of a Workshop level config (`decor.scene` in src/content/workshop-levels/lNN.json): what the generic level scene
// draws (sleeper, tray views, start object art) and the board poses that differ from the drop pose. Never physics. Pure TS, no Phaser.
import { z } from 'zod';
import { allAssetsManifest, displaySize } from '../assets';
import type { LevelDef } from './engine/levelDef';
import type { TrayPartDef } from './WorkshopScene';
import { type Box, PLAY_BOX, ROBOT_BOX, TRAY_PANEL } from './hud';
import { BELL } from './engine/materials';
import { basketFactory } from './parts/basket';
import { rampFactory } from './parts/ramp';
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

/** Unsocketed part kinds the scene draws itself (`drawStaticPart`); every other unsocketed part gets the generic body views. */
export const STATIC_VIEW_KINDS: ReadonlySet<string> = new Set(['basket', 'ramp']);

/** The def's unsocketed parts that get the generic part view (kid parts are the tray views). */
export function partViewParts(def: LevelDef): Array<Extract<LevelDef['build'][number], { part: unknown }>['part']> {
  return def.build.flatMap((e) => ('part' in e && e.part.socket === undefined && !STATIC_VIEW_KINDS.has(e.part.kind) ? [e.part] : []));
}

/** The art the generic part view needs loaded for this level: `ws-<kind>` of each such part, when the manifest has that key (else the view draws a placeholder card). */
export function partViewArtIds(def: LevelDef): string[] {
  const manifest = allAssetsManifest();
  return [...new Set(partViewParts(def).map((p) => `ws-${p.kind}`))].filter((id) => id in manifest);
}

/** The smallest height (board px) a sleeper is drawn at: the config's scale is a floor on this, never a way to make the character tiny. */
export const SLEEPER_MIN_H = 180;
const SLEEPER_GAP = 4;
/** The floor line the sleeper stands on: just above the tray (the parts shelf, `TRAY_PANEL`); the art's bottom padding is 3-5%, so the feet touch it. */
const SLEEPER_FLOOR = TRAY_PANEL.y0 - SLEEPER_GAP;
const BOARD_W = 1280;

/** The axis-aligned box of a `w` x `h` rectangle centred on (x, y) and turned `angle` radians. */
function turnedBox(x: number, y: number, w: number, h: number, angle: number): Box {
  const c = Math.abs(Math.cos(angle));
  const s = Math.abs(Math.sin(angle));
  const hw = (w * c + h * s) / 2;
  const hh = (w * s + h * c) / 2;
  return { x0: x - hw, y0: y - hh, x1: x + hw, y1: y + hh };
}

/**
 * The boxes (board px) the level's machine is drawn in, from the level data: its walls and rails, its unsocketed baskets and ramps,
 * the bell, and every part a socket takes, as drawn once placed there (the tray art at `boardPoseOf`).
 */
export function machineBoxes(def: LevelDef): Box[] {
  const out: Box[] = [];
  const art = (id: string, x: number, y: number, scale = 1, angle = 0): void => {
    const { w, h } = displaySize(id);
    out.push(turnedBox(x, y, w * scale, h * scale, angle));
  };
  for (const entry of def.build) {
    if ('fixture' in entry) {
      const f = entry.fixture;
      if (f.kind === 'box') out.push({ x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1 });
      if (f.kind === 'chute') out.push({ x0: f.x - 52, y0: f.top, x1: f.x + 52, y1: f.bottom });
      if (f.kind === 'rect') out.push(turnedBox(f.at.x, f.at.y, f.w, f.h, f.angle));
      if (f.kind === 'seg') {
        // The top surface runs a→b; the thickness hangs on one side of it (as the level scene draws it).
        const len = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) || 1;
        const n = { x: (-(f.b.y - f.a.y) / len) * f.thickness, y: ((f.b.x - f.a.x) / len) * f.thickness };
        const pts = [f.a, f.b, { x: f.a.x + n.x, y: f.a.y + n.y }, { x: f.b.x + n.x, y: f.b.y + n.y }];
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        out.push({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
      }
    } else if (entry.part.socket === undefined && entry.part.kind === 'basket') {
      const { x0, x1, top, bottom } = basketFactory.params.parse(entry.part.params);
      out.push({ x0: x0 - 12, y0: top, x1: x1 + 12, y1: bottom }); // the prop art is drawn 12 px wider on each side
    } else if (entry.part.socket === undefined && entry.part.kind === 'ramp') {
      const { x, y } = rampFactory.params.parse(entry.part.params);
      art('part-ramp', x, y);
    }
  }
  for (const s of def.sensors) art('part-bell', s.at.x, s.at.y, (BELL.r * 2 + 8) / displaySize('part-bell').w);
  const tray = trayViewsOf(def);
  for (const socket of def.placement.sockets) {
    for (const kind of socket.accepts) {
      const part = tray.find((t) => t.kind === kind);
      if (!part) continue;
      const pose = boardPoseOf(def, kind, socket.id, socket.at);
      art(part.art, pose.x, pose.y, 1, (pose.angle * Math.PI) / 180);
    }
  }
  return out;
}

/**
 * Where and how big the sleeper is drawn: the config's x and scale (`decor.scene.sleeper`) with a floor on the size
 * (`SLEEPER_MIN_H`), standing on the floor line (`SLEEPER_FLOOR`, never floating or lifted: the config's y is not used), kept inside the
 * board, left of Bip and above the tray. Play never moves (hud.ts `playButtonPlacement`), so a sleeper that would reach into Play's
 * largest box (`PLAY_BOX`) moves left of it instead, on to the nearest spot clear of the machine (`machineBoxes`). Every sleeper draw
 * and `sleeperBox` read this.
 */
export function sleeperPose(def: LevelDef): { who: SleeperId; x: number; y: number; scale: number } {
  const cfg = levelSceneConfig(def).sleeper;
  const { w, h } = displaySize(`char-${cfg.who}-asleep`);
  const scale = Math.max(cfg.scale, SLEEPER_MIN_H / h);
  const dw = w * scale;
  const dh = h * scale;
  // Standing on the floor line it would meet Bip (bottom right): stay left of Bip's box.
  let x = Math.min(Math.max(cfg.x, dw / 2), BOARD_W - dw / 2, ROBOT_BOX.x0 - dw / 2);
  const left = PLAY_BOX.x0 - SLEEPER_GAP - dw / 2; // the rightmost spot that stays clear of Play
  if (x > left) {
    const inBand = machineBoxes(def).filter((b) => b.y1 > SLEEPER_FLOOR - dh && b.y0 < SLEEPER_FLOOR);
    // One pass from the right: each box in the way sends the sleeper to its left.
    let free = left;
    for (const b of inBand.sort((p, q) => q.x1 - p.x1)) if (free - dw / 2 < b.x1 && free + dw / 2 > b.x0) free = b.x0 - SLEEPER_GAP - dw / 2;
    // A level with no free spot on the floor keeps only the Play keep-out.
    x = free >= dw / 2 ? free : left;
  }
  return { who: cfg.who, x, y: SLEEPER_FLOOR - dh / 2, scale };
}

/** The board box (px) the asleep sleeper is drawn in: its art's display size times the pose's scale, centred on the pose's point. */
export function sleeperBox(def: LevelDef): Box {
  const { who, x, y, scale } = sleeperPose(def);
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

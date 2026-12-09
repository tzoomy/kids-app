// The scene-only part of a Workshop level config (`decor.scene` in src/content/workshop-levels/lNN.json): what the generic level scene
// draws (sleeper, tray views, start object art) and the board poses that differ from the drop pose. Never physics. Pure TS, no Phaser.
import { z } from 'zod';
import { allAssetsManifest, displaySize } from '../assets';
import type { LevelDef } from './engine/levelDef';
import type { PartHandle } from './engine/partTypes';
import type { Point } from './engine/placement/sockets';
import { basketFactory } from './parts/basket';
import type { RopeHandle } from './parts/rope';
import { tippingTrayFactory } from './parts/tippingTray';
import type { TrayPartDef } from './WorkshopScene';
import { ROBOT_BOX, TRAY_PANEL } from './hud';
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

/**
 * Part kinds pinned on a hinge: the view draws the `ws-<kind>` manifest anchor (the art's pivot mark: the seesaw's knob, the lever's pin, the
 * catapult's ring) on the hinge's world point (the part's `params.pivot`, carried by the body), not on the body's centre of mass: the cup,
 * the counterweight and unequal arms shift the centre of mass off the pivot. A kind not listed keeps the old rule (anchor on the centre of mass).
 * A new hinged kind with art needs a row here and a manifest anchor on its pivot mark.
 */
export const PIVOT_ART_KINDS: ReadonlySet<string> = new Set(['seesaw', 'lever', 'catapult']);

/** The hinge point of a pivot-anchored part in its body's own frame (un-rotated, from the body's centre of mass); {0,0} for every other part. */
export function viewPin(part: { kind: string; params: unknown }, body: { position: Point; angle: number }): Point {
  const pivot = (part.params as { pivot?: Point }).pivot;
  if (!PIVOT_ART_KINDS.has(part.kind) || !pivot) return { x: 0, y: 0 };
  const dx = pivot.x - body.position.x;
  const dy = pivot.y - body.position.y;
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

/** Where the art's anchor is drawn for a body at `pos` turned by `angle`: the pin carried with the body (the pin is {0,0} for an unpinned part: the centre of mass). */
export function viewPoint(pin: Point, pos: Point, angle: number): Point {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: pos.x + pin.x * c - pin.y * s, y: pos.y + pin.x * s + pin.y * c };
}

/** The art of a rope cord (a 10x64 twisted-rope tile, stretched along the cord); the pulley wheel reuses the library prop. */
export const CORD_ART = 'ws-rope';
export const PULLEY_ART = 'prop-pulley';

/** A straight cord between two board points. */
export interface CordSegment {
  a: Point;
  b: Point;
}

/**
 * Where a scripted pulley (no body, no position param) is drawn, derived from the machine around it: the wheel hangs from the ceiling
 * band, centred between the bucket's top and the tipping tray that names this pulley (`params.pulley`); one cord runs from the wheel
 * down to the bucket's top centre and one to the tray's hinge end (its top-left corner, turned with the live tray body: the loaded ball
 * rides on the middle of the tray and would hide a cord tied to its centre). Without a tray the wheel hangs straight above the bucket.
 */
export interface PulleyPlan {
  wheel: Point;
  bucket: Point;
  /** The tipping tray's part id, its cord point at rest and in its own frame (from the body's centre), or null when no tray names this pulley. */
  tray: { partId: string; rest: Point; local: Point } | null;
}

/** The lowest the wheel hangs from (board px): the ceiling band sits at about y 40, the bracket of the wheel art reaches up from here. */
const PULLEY_MIN_Y = 100;
/** How far above the tray (or above the bucket, without a tray) the wheel hangs. */
const PULLEY_RISE = 140;
const PULLEY_NO_TRAY_RISE = 260;
/** How far in from the tray's hinge end the cord is tied (board px). */
const TRAY_CORD_INSET = 8;

type DefPart = Extract<LevelDef['build'][number], { part: unknown }>['part'];

/** The plan of one `pulley` part, or null when its `bucket` is not a basket of the def. */
export function pulleyPlan(def: LevelDef, pulley: DefPart): PulleyPlan | null {
  const parts = def.build.flatMap((e) => ('part' in e ? [e.part] : []));
  const bucketPart = parts.find((p) => p.kind === 'basket' && p.id === (pulley.params as { bucket?: unknown }).bucket);
  if (!bucketPart) return null;
  const b = basketFactory.params.parse(bucketPart.params);
  const bucket = { x: (b.x0 + b.x1) / 2, y: b.top };
  const trayPart = parts.find((p) => p.kind === 'tippingTray' && (p.params as { pulley?: unknown }).pulley === pulley.id);
  if (!trayPart) return { wheel: { x: bucket.x, y: Math.max(PULLEY_MIN_Y, b.top - PULLEY_NO_TRAY_RISE) }, bucket, tray: null };
  const t = tippingTrayFactory.params.parse(trayPart.params);
  const local = { x: -t.length / 2 + TRAY_CORD_INSET, y: -t.thickness / 2 };
  const rest = { x: t.x0 + t.length / 2 + local.x, y: t.topY + t.startBelow + local.y };
  const centreX = t.x0 + t.length / 2;
  return { wheel: { x: (bucket.x + centreX) / 2, y: Math.max(PULLEY_MIN_Y, t.topY - PULLEY_RISE) }, bucket, tray: { partId: trayPart.id, rest, local } };
}

/** What the level scene draws for a body-less rope or pulley part (no body, so the generic part view skips it). */
export type LinkSpec = { kind: 'rope'; partId: string } | { kind: 'pulley'; partId: string; plan: PulleyPlan };

/** The def's unsocketed rope and pulley parts that get a link view (a pulley whose bucket is not a basket draws nothing). */
export function linkSpecs(def: LevelDef): LinkSpec[] {
  return partViewParts(def).flatMap((p): LinkSpec[] => {
    if (p.kind === 'rope') return [{ kind: 'rope', partId: p.id }];
    if (p.kind !== 'pulley') return [];
    const plan = pulleyPlan(def, p);
    return plan ? [{ kind: 'pulley', partId: p.id, plan }] : [];
  });
}

/**
 * The cords of a link for the world's current poses. A rope is its live constraint (world anchor to the hung body's centre) and has no
 * cord once cut; a pulley is two cords from the wheel, the tray end following the live tray body.
 */
export function linkSegments(world: { handle(id: string): PartHandle }, spec: LinkSpec): CordSegment[] {
  if (spec.kind === 'rope') {
    const c = (world.handle(spec.partId) as RopeHandle).constraint;
    return c?.bodyB ? [{ a: { x: c.pointA.x, y: c.pointA.y }, b: { x: c.bodyB.position.x, y: c.bodyB.position.y } }] : [];
  }
  const { wheel, bucket, tray } = spec.plan;
  const segs: CordSegment[] = [{ a: wheel, b: bucket }];
  if (tray) {
    const body = world.handle(tray.partId).bodies.tray;
    segs.push({ a: wheel, b: body ? viewPoint(tray.local, body.position, body.angle) : tray.rest });
  }
  return segs;
}

/** The art the link views need loaded: the cord for any rope or pulley, the wheel for a pulley (when the manifest has them). */
export function linkArtIds(def: LevelDef): string[] {
  const manifest = allAssetsManifest();
  const specs = linkSpecs(def);
  const wanted = [...(specs.length > 0 ? [CORD_ART] : []), ...(specs.some((s) => s.kind === 'pulley') ? [PULLEY_ART] : [])];
  return wanted.filter((id) => id in manifest);
}

/** The smallest height (board px) a sleeper is drawn at: the config's scale is a floor on this, never a way to make the character tiny. */
export const SLEEPER_MIN_H = 180;
const SLEEPER_GAP = 4;
/** The floor line the sleeper stands on: just above the tray (the parts shelf, `TRAY_PANEL`); the art's bottom padding is 3-5%, so the feet touch it. */
const SLEEPER_FLOOR = TRAY_PANEL.y0 - SLEEPER_GAP;
const BOARD_W = 1280;

/**
 * Where and how big the sleeper is drawn: the config's x and scale (`decor.scene.sleeper`) with a floor on the size
 * (`SLEEPER_MIN_H`), standing on the floor line (`SLEEPER_FLOOR`, never floating or lifted: the config's y is not used), kept inside the
 * board, left of Bip and above the tray. Play moves off it by itself (hud.ts `playButtonPlacement`, fed `sleeperBox`). Every sleeper draw and `sleeperBox`
 * read this, so the drawing and Play's keep-out never disagree.
 */
export function sleeperPose(def: LevelDef): { who: SleeperId; x: number; y: number; scale: number } {
  const cfg = levelSceneConfig(def).sleeper;
  const { w, h } = displaySize(`char-${cfg.who}-asleep`);
  const scale = Math.max(cfg.scale, SLEEPER_MIN_H / h);
  const dw = w * scale;
  const dh = h * scale;
  // Standing on the floor line it would meet Bip (bottom right): stay left of Bip's box.
  const x = Math.min(Math.max(cfg.x, dw / 2), BOARD_W - dw / 2, ROBOT_BOX.x0 - dw / 2);
  return { who: cfg.who, x, y: SLEEPER_FLOOR - dh / 2, scale };
}

/** The board box (px) the asleep sleeper is drawn in: its art's display size times the pose's scale, centred on the pose's point. */
export function sleeperBox(def: LevelDef): { x0: number; y0: number; x1: number; y1: number } {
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

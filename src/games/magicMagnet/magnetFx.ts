// Procedural Phaser celebration FX for Magic Magnet (docs/specs/magic-magnet.md).
// Built strictly from Phaser graphics/tweens/particles and src/anim helpers; all transients register via `track`.
import Phaser from 'phaser';
import { Juice, addFxImage } from '../../anim/juice';
import { isReducedMotion } from '../../anim/motion';
import { bounce } from '../../anim/tweens';

export type TransientTracker = <T extends Phaser.GameObjects.GameObject>(obj: T) => T;

export interface Point {
  x: number;
  y: number;
}

export interface StuckBounceTarget {
  container: Phaser.GameObjects.Container;
  from: Point;
}

export interface MagnetCelebrateOptions {
  x: number;
  y: number;
  tips: Point;
  stuckViews: readonly StuckBounceTarget[];
  magnetView?: Phaser.GameObjects.Container;
  depth?: number;
}

function dispose(obj: Phaser.GameObjects.GameObject): void {
  if (obj.scene) obj.destroy();
}

function spawnPullTrail(
  scene: Phaser.Scene,
  from: Point,
  to: Point,
  reduced: boolean,
  track: TransientTracker,
  depth: number,
): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;

  // Short glowing pull streak from the object's resting spot toward the magnet pole tips.
  const streak = track(scene.add.graphics().setDepth(depth));
  streak.lineStyle(reduced ? 4 : 6, 0xfff59d, 0.85);
  streak.beginPath();
  streak.moveTo(from.x, from.y);
  streak.lineTo(to.x, to.y);
  streak.strokePath();
  if (!reduced) {
    streak.lineStyle(2, 0xffffff, 0.9);
    streak.beginPath();
    streak.moveTo(from.x, from.y);
    streak.lineTo(to.x, to.y);
    streak.strokePath();
  }
  scene.tweens.add({
    targets: streak,
    alpha: { from: 0.9, to: 0 },
    duration: reduced ? 140 : 320,
    ease: 'Quad.easeOut',
    onComplete: () => dispose(streak),
    onStop: () => dispose(streak),
  });

  const dotCount = reduced ? 1 : 3;
  const duration = reduced ? 140 : 280;
  for (let i = 0; i < dotCount; i++) {
    const startT = i * 0.16;
    const sx = from.x + dx * startT;
    const sy = from.y + dy * startT;
    const dot = track(addFxImage(scene, sx, sy, 'sparkle', reduced ? 0.35 : 0.45 - i * 0.06).setDepth(depth + 1));
    scene.tweens.add({
      targets: dot,
      x: to.x,
      y: to.y,
      scale: dot.scaleX * 0.35,
      alpha: { from: 1, to: 0 },
      delay: i * (reduced ? 0 : 45),
      duration,
      ease: 'Cubic.easeOut',
      onComplete: () => dispose(dot),
      onStop: () => dispose(dot),
    });
  }
}

/**
 * Round-completion celebration: pull sparkle streaks to the magnet tips, unified bounce of
 * stuck objects on the magnet, plus confetti, hearts, and star bursts.
 */
export function celebrate(scene: Phaser.Scene, opts: MagnetCelebrateOptions, track: TransientTracker): void {
  const reduced = isReducedMotion();
  const depth = opts.depth ?? 290;

  const origins = opts.stuckViews.length > 0 ? opts.stuckViews.map((v) => v.from) : [{ x: opts.x, y: opts.y }];
  for (const from of origins) {
    spawnPullTrail(scene, from, opts.tips, reduced, track, depth);
  }

  if (!reduced) {
    for (const view of opts.stuckViews) {
      void bounce(scene, view.container, 18);
    }
    if (opts.magnetView) {
      void bounce(scene, opts.magnetView, 10);
    }
  }

  const juice = Juice.for(scene);
  juice.burst('confetti', opts.x, opts.y, reduced ? 5 : 16);
  juice.burst('heart', opts.x, opts.y, reduced ? 2 : 5);
  juice.burst('star', opts.x, opts.y, reduced ? 3 : 8);
}

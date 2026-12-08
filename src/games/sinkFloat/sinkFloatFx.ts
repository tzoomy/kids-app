// Procedural FX for Sink or Float: splash rings/droplets and a celebration burst. No image assets.
// Everything is tween-driven (no scene.time) so killTweensOf on shutdown cancels it all; nothing is awaited.
import Phaser from 'phaser';
import { Juice } from '../../anim/juice';
import { isReducedMotion } from '../../anim/motion';
import { squashStretch } from '../../anim/tweens';

export type FxTrack = <T extends Phaser.GameObjects.GameObject>(obj: T) => T;

/** Above in-tank objects (25), below props (30). */
const FX_DEPTH = 26;

function release(obj: Phaser.GameObjects.GameObject): void {
  if (obj.scene) obj.destroy();
}

/** Two expanding rings and a few droplets where an object hits the water. */
export function splash(scene: Phaser.Scene, x: number, waterY: number, track: FxTrack): void {
  const rm = isReducedMotion();
  for (let i = 0; i < 2; i++) {
    const ring = track(
      scene.add.ellipse(x, waterY, 44, 14, 0xffffff, 0).setStrokeStyle(4, 0xffffff, 0.9).setDepth(FX_DEPTH),
    );
    scene.tweens.add({
      targets: ring,
      scaleX: i === 0 ? 3.0 : 4.2,
      scaleY: i === 0 ? 1.8 : 2.4,
      alpha: 0,
      duration: rm ? 160 : 420 + i * 120,
      delay: rm ? 0 : i * 90,
      ease: 'Quad.easeOut',
      onComplete: () => release(ring),
    });
  }

  const n = rm ? 3 : 6;
  const total = rm ? 180 : 460;
  for (let i = 0; i < n; i++) {
    const drop = track(
      scene.add
        .circle(x, waterY, 5 + (i % 3), i % 2 ? 0xffffff : 0x8bd3f7, 1)
        .setStrokeStyle(2, 0x2b7bb9)
        .setDepth(FX_DEPTH),
    );
    const dx = (i - (n - 1) / 2) * 18;
    const peak = 40 + (i % 3) * 14;
    scene.tweens.add({ targets: drop, x: x + dx * 1.6, duration: total, ease: 'Linear' });
    scene.tweens.add({
      targets: drop,
      y: waterY - peak,
      duration: total / 2,
      ease: 'Quad.easeOut',
      yoyo: true,
      onComplete: () => release(drop),
    });
  }
}

/** Rising bubbles, a tank squash, sparkles, and extra confetti/stars/hearts when a star was earned. */
export function celebrate(
  scene: Phaser.Scene,
  x: number,
  y: number,
  earnedStar: boolean,
  track: FxTrack,
  tank?: Phaser.GameObjects.Container,
): void {
  const rm = isReducedMotion();
  const n = rm ? 4 : 8;
  for (let i = 0; i < n; i++) {
    const bubble = track(
      scene.add
        .circle(x + ((i * 53) % 180) - 90, y + 40 + ((i * 37) % 110), 6 + (i % 3) * 2, 0xffffff, 0.35)
        .setStrokeStyle(3, 0xffffff, 0.9)
        .setDepth(FX_DEPTH),
    );
    scene.tweens.add({
      targets: bubble,
      y: y - 25,
      x: '+=' + (i % 2 ? 10 : -10),
      duration: rm ? 260 : 620 + (i % 3) * 90,
      delay: rm ? 0 : i * 45,
      ease: 'Sine.easeOut',
      onComplete: () => {
        if (!bubble.scene) return;
        scene.tweens.add({
          targets: bubble,
          scale: 1.6,
          alpha: 0,
          duration: 120,
          onComplete: () => release(bubble),
        });
      },
    });
  }

  if (tank) void squashStretch(scene, tank);

  const juice = Juice.for(scene);
  juice.burst('sparkle', x, y, rm ? 6 : 12);
  if (earnedStar) {
    const count = rm ? 2 : 4;
    juice.burst('confetti', x, y, count);
    juice.burst('star', x, y, count);
    juice.burst('heart', x, y - 20, count);
  }
}

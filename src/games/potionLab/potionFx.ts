// Procedural Phaser FX for Potion Lab (docs/specs/potion-lab.md): pour splashes, bubbling brew swirls, and bursts.
// Built strictly from Phaser graphics/shapes/tweens/particles and src/anim helpers; all transients register via `track`.
import Phaser from 'phaser';
import { Juice, fxScale, fxTextureKey } from '../../anim/juice';
import { ampCount, isReducedMotion } from '../../anim/motion';
import { bounce, squashStretch, wait, wobble } from '../../anim/tweens';

export type TransientTracker = <T extends Phaser.GameObjects.GameObject>(obj: T) => T;

const OUTLINE_COLOR = 0x3b2a22;
const DROPLET_OFFSETS = [-36, -18, 0, 18, 36] as const;

function dispose(obj: Phaser.GameObjects.GameObject): void {
  if (obj.scene) obj.destroy();
}

/** Ripple ring + 4-6 tinted droplets that hop and fall back on the liquid surface. */
export function pourSplash(
  scene: Phaser.Scene,
  x: number,
  y: number,
  colorHex: number,
  track: TransientTracker,
  depth = 23,
): void {
  const reduced = isReducedMotion();

  const ring = track(
    scene.add
      .ellipse(x, y, 52, 14)
      .setFillStyle(colorHex, 0.18)
      .setStrokeStyle(3, 0xffffff, 0.85)
      .setDepth(depth),
  );
  scene.tweens.add({
    targets: ring,
    scaleX: reduced ? 1.55 : 2.3,
    scaleY: reduced ? 1.4 : 1.9,
    alpha: { from: 0.9, to: 0 },
    duration: reduced ? 160 : 320,
    ease: 'Quad.easeOut',
    onComplete: () => dispose(ring),
  });

  const offsets = reduced ? [-18, 18] : DROPLET_OFFSETS;
  offsets.forEach((dx, i) => {
    const r = reduced ? 5 : 4 + (i % 3) * 1.5;
    const drop = track(
      scene.add
        .circle(x + dx * 0.3, y, r, colorHex, 0.95)
        .setStrokeStyle(2, OUTLINE_COLOR, 0.65)
        .setDepth(depth + 1),
    );
    const startX = drop.x;
    const endDx = dx * (reduced ? 0.55 : 1);
    const peak = reduced ? 14 : 26 + (i % 2) * 14;
    scene.tweens.add({
      targets: { t: 0 },
      t: 1,
      duration: reduced ? 140 : 280 + (i % 3) * 35,
      ease: 'Linear',
      onUpdate: (tween) => {
        if (!drop.scene) return;
        const t = tween.getValue() ?? 0;
        drop.setPosition(startX + endDx * t, y - 4 * peak * t * (1 - t) + t * 6);
        drop.setAlpha(t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3);
      },
      onComplete: () => dispose(drop),
    });
  });
}

function drawSpiralSwirl(scene: Phaser.Scene, x: number, y: number, c1: number, c2: number, depth: number): Phaser.GameObjects.Container {
  const container = scene.add.container(x, y).setDepth(depth);
  const g = scene.add.graphics();
  const arms: readonly [number, number][] = [
    [c1, 0],
    [c2, Math.PI],
  ];
  for (const [hex, offset] of arms) {
    g.lineStyle(6, hex, 0.9);
    g.beginPath();
    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = offset + t * Math.PI * 2.2;
      const radius = 8 + t * 48;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius * 0.42;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.strokePath();
  }
  g.lineStyle(3, 0xffffff, 0.5);
  g.beginPath();
  g.arc(0, 0, 26, 0, Math.PI * 1.15);
  g.strokePath();
  container.add(g);
  return container;
}

function spawnSteamPuff(
  scene: Phaser.Scene,
  x: number,
  y: number,
  delay: number,
  reduced: boolean,
  track: TransientTracker,
  depth: number,
): void {
  const puff = track(scene.add.container(x, y).setDepth(depth).setAlpha(0));
  const g = scene.add.graphics();
  g.fillStyle(0xffffff, 0.45);
  g.fillCircle(-8, 2, 11);
  g.fillCircle(8, 2, 10);
  g.fillCircle(0, -6, 13);
  puff.add(g);

  const driftX = reduced ? 0 : (Math.random() - 0.5) * 28;
  scene.tweens.add({
    targets: puff,
    x: x + driftX,
    y: y - (reduced ? 34 : 78 + Math.random() * 26),
    scale: { from: 0.65, to: reduced ? 1.1 : 1.45 },
    alpha: { from: 0.55, to: 0 },
    delay,
    duration: reduced ? 150 : 540,
    ease: 'Sine.easeOut',
    onComplete: () => dispose(puff),
  });
}

function spawnBubble(
  scene: Phaser.Scene,
  x: number,
  y: number,
  colorHex: number,
  delay: number,
  reduced: boolean,
  track: TransientTracker,
  depth: number,
): void {
  const radius = reduced ? 6 : 5 + Math.random() * 8;
  const bubble = track(
    scene.add
      .circle(x, y, radius, colorHex, 0.85)
      .setStrokeStyle(2, 0xffffff, 0.75)
      .setDepth(depth)
      .setScale(0.3),
  );
  const rise = reduced ? 28 + Math.random() * 20 : 42 + Math.random() * 78;
  const sway = reduced ? 0 : (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 10);
  const riseMs = reduced ? 110 : 340 + Math.random() * 210;

  scene.tweens.add({
    targets: { t: 0 },
    t: 1,
    delay,
    duration: riseMs,
    ease: 'Quad.easeOut',
    onUpdate: (tween) => {
      if (!bubble.scene) return;
      const t = tween.getValue() ?? 0;
      bubble.setPosition(x + Math.sin(t * Math.PI * 2.5) * sway, y - rise * t);
      bubble.setScale(0.4 + 0.6 * Math.min(1, t * 2));
    },
    onComplete: () => {
      if (!bubble.scene || !scene.sys.isActive()) {
        dispose(bubble);
        return;
      }
      scene.tweens.add({
        targets: bubble,
        scale: 1.45,
        alpha: 0,
        duration: reduced ? 45 : 90,
        ease: 'Quad.easeOut',
        onComplete: () => dispose(bubble),
      });
    },
  });
}

/**
 * Awaited brew sequence (~900 ms normal, ~200 ms reduced motion):
 * bowl wobble, two-tone spiral swirl, rising bubbles, soft white steam puffs, then a bright pop ring.
 */
export async function brew(
  scene: Phaser.Scene,
  x: number,
  y: number,
  pouredHexes: readonly number[],
  resultHex: number,
  bowlView: Phaser.GameObjects.Container | undefined,
  track: TransientTracker,
  depth = 22,
): Promise<void> {
  const reduced = isReducedMotion();
  const c1 = pouredHexes[0] ?? resultHex;
  const c2 = pouredHexes.find((c) => c !== c1) ?? pouredHexes[1] ?? resultHex;

  if (bowlView && !reduced) {
    void wobble(scene, bowlView);
  }

  const swirl = track(drawSpiralSwirl(scene, x, y + 6, c1, c2, depth));
  scene.tweens.add({
    targets: swirl,
    angle: reduced ? 90 : 540,
    scale: { from: 0.72, to: 1.06 },
    alpha: { from: 0.95, to: 0 },
    duration: reduced ? 160 : 720,
    ease: 'Cubic.easeOut',
    onComplete: () => dispose(swirl),
  });

  const palette = [...pouredHexes, resultHex];
  const bubbleCount = reduced ? 4 : 12;
  for (let i = 0; i < bubbleCount; i++) {
    const bx = x + (Math.random() - 0.5) * 150;
    const by = y + 4 + (Math.random() - 0.5) * 14;
    const hex = palette[i % palette.length];
    spawnBubble(scene, bx, by, hex, i * (reduced ? 12 : 36), reduced, track, depth + 1);
  }

  const steamCount = reduced ? 1 : 3;
  for (let i = 0; i < steamCount; i++) {
    const sx = x + (i - (steamCount - 1) / 2) * 44;
    spawnSteamPuff(scene, sx, y - 16, i * 150, reduced, track, depth + 2);
  }

  await wait(scene, reduced ? 130 : 680);
  if (!scene.sys.isActive()) return;

  // Final pop: liquid flashes brighter + expanding ring in the result colour.
  const flash = track(scene.add.ellipse(x, y - 4, 210, 42, 0xffffff, 0.78).setDepth(depth + 1));
  scene.tweens.add({
    targets: flash,
    scale: reduced ? 1.04 : 1.08,
    alpha: { from: 0.78, to: 0 },
    duration: reduced ? 70 : 200,
    ease: 'Quad.easeOut',
    onComplete: () => dispose(flash),
  });

  const popRing = track(
    scene.add
      .ellipse(x, y - 4, 90, 32)
      .setStrokeStyle(6, resultHex, 0.95)
      .setDepth(depth + 2),
  );
  scene.tweens.add({
    targets: popRing,
    scaleX: reduced ? 1.45 : 2.3,
    scaleY: reduced ? 1.35 : 2.1,
    alpha: { from: 1, to: 0 },
    duration: reduced ? 75 : 230,
    ease: 'Quad.easeOut',
    onComplete: () => dispose(popRing),
  });

  if (bowlView && !reduced) {
    void squashStretch(scene, bowlView);
  }

  await wait(scene, reduced ? 70 : 220);
}

/**
 * Celebration burst: scene-local tinted sparkle emitter (<= 40 total alive particles across bursts) +
 * confetti/star Juice bursts (when `big`) + happy bowl bounce (y only).
 */
export function celebrate(
  scene: Phaser.Scene,
  x: number,
  y: number,
  resultHex: number,
  bowlView: Phaser.GameObjects.Container | undefined,
  big: boolean,
  track: TransientTracker,
  depth = 300,
): void {
  const reduced = isReducedMotion();
  const key = fxTextureKey(scene, 'sparkle');
  const k = fxScale(scene, key);
  const lifespan = reduced ? 320 : big ? 750 : 520;
  // Total alive particles stay <= 40: 14 sparkle + 14 confetti + 8 star = 36 (big), or 8 sparkle (small).
  const sparkleCount = ampCount(big ? 14 : 8);

  const emitter = track(
    scene.add.particles(0, 0, key, {
      emitting: false,
      maxAliveParticles: big ? 16 : 10,
      lifespan,
      speed: big ? { min: 110, max: 280 } : { min: 60, max: 160 },
      angle: { min: 0, max: 360 },
      scale: { start: (big ? 0.85 : 0.6) * k, end: 0 },
      alpha: { start: 1, end: 0, ease: 'Quad.easeIn' },
      rotate: { min: -180, max: 180 },
      gravityY: big ? 120 : 0,
      tint: resultHex,
    }),
  );
  emitter.setDepth(depth);
  emitter.explode(sparkleCount, x, y);
  scene.time.delayedCall(lifespan + 80, () => dispose(emitter));

  if (big) {
    const juice = Juice.for(scene);
    juice.burst('confetti', x, y, 14);
    juice.burst('star', x, y, 8);
  }

  // Only a hop on y here: brew() already ran the bowl's squashStretch, and two chains on the same scale would collide.
  if (bowlView && !reduced) {
    void bounce(scene, bowlView, big ? 24 : 10);
  }
}

// Workshop L1 (mission 1.1) drawing helpers: the fixed board, the slot glow, the hint pointer and the code-drawn reject cue pieces.
// Pure drawing from layout.ts numbers (the same ones the world's bodies are built from); no state, no input. Used by MysteryEggBuildScene.
import Phaser from 'phaser';
import { displaySize } from '../assets';
import { panel, playSpriteOnce, eggArt } from '../art';
import { drawArrowIcon, goalCard, makeButton, type EggButton } from '../ui';
import { BELL, BOARD, BED, FLOOR, PIT_WALL, RAMP_POLY, RAMP_SLOT, RIGHT_WALL, SHELF, TABLE } from '../layout';
import { REJECT_HALO, REJECT_PUFF, type RejectCue } from './freePlacement/dropFeedback';

/** The cat sleeps on the bed; the art is drawn at 1.15x and asleep / awake / wake art share the bed line (their bottoms line up). */
export const CAT_POS = { x: BED.x + 20, y: 290 } as const;
export const CAT_SCALE = 1.15;
export const CAT_BOTTOM = CAT_POS.y + (displaySize('cat-asleep').h * CAT_SCALE) / 2;
export const CAT_AWAKE_Y = CAT_BOTTOM - (displaySize('cat-awake').h * CAT_SCALE) / 2;

/** Fixed scenery: wall, planks, bracket, rope. */
export function drawL1Board(scene: Phaser.Scene): void {
  const wall = scene.add.graphics().setDepth(0);
  wall.fillStyle(0xf1dcc2, 1);
  wall.fillRect(-400, -400, BOARD.width + 800, BOARD.height + 800);
  wall.fillStyle(0xe6c9a6, 1);
  for (let x = -200; x < BOARD.width + 200; x += 160) wall.fillRect(x, -400, 6, BOARD.height + 800);

  const plank = (cx: number, cy: number, w: number, h: number, angle = 0, color = 0xb8814f): void => {
    const c = scene.add.container(cx, cy).setDepth(5).setRotation(angle);
    const g = scene.add.graphics();
    g.fillStyle(color, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 6);
    g.lineStyle(4, 0x3b2a22, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);
    c.add(g);
  };
  plank(SHELF.x, SHELF.y, SHELF.w, SHELF.h, SHELF.angle);
  plank(SHELF.x - 100, SHELF.y + 120, 24, 180, 0, 0x9a6b45);
  plank(TABLE.x, TABLE.y, TABLE.w, TABLE.h);
  plank(TABLE.x - 120, TABLE.y + 70, 22, 120, 0, 0x9a6b45);
  plank(RIGHT_WALL.x, RIGHT_WALL.y, RIGHT_WALL.w, RIGHT_WALL.h, 0, 0x9a6b45);
  plank(856, 372, 124, 14, 0, 0x9a6b45); // bracket the bell hangs from
  plank(FLOOR.x, FLOOR.y, FLOOR.w, FLOOR.h, 0, 0x8c6a47);
  plank(PIT_WALL.x, PIT_WALL.y, PIT_WALL.w, PIT_WALL.h, 0, 0x9a6b45);
  const rope = scene.add.graphics().setDepth(11);
  rope.lineStyle(5, 0x3b2a22, 1);
  rope.lineBetween(BELL.x, 379, BELL.x, BELL.y - BELL.radius);
}

/** The one glowing slot: the wedge polygon itself (the shape the ramp body has), a little grown, pulsing. */
export function makeSlotGlow(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const slotGlow = scene.add.container(RAMP_SLOT.x, RAMP_SLOT.y).setDepth(8);
  const glow = scene.add.graphics();
  const cx = RAMP_POLY.reduce((a, p) => a + p.x, 0) / RAMP_POLY.length;
  const cy = RAMP_POLY.reduce((a, p) => a + p.y, 0) / RAMP_POLY.length;
  const grown = RAMP_POLY.map((p) => new Phaser.Math.Vector2(cx + (p.x - cx) * 1.18, cy + (p.y - cy) * 1.18));
  glow.fillStyle(0xfff176, 0.35);
  glow.fillPoints(grown, true);
  glow.lineStyle(6, 0xffc400, 1);
  glow.strokePoints(grown, true);
  slotGlow.add(glow);
  scene.tweens.add({ targets: slotGlow, alpha: 0.45, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return slotGlow;
}

/** A bobbing arrow pulsing above the empty slot. */
export function makeHintPointer(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const c = scene.add.container(RAMP_SLOT.x, RAMP_SLOT.y - 110).setDepth(300);
  const g = scene.add.graphics();
  g.fillStyle(0xff5252, 1);
  g.fillTriangle(-34, -30, 34, -30, 0, 34);
  g.fillRoundedRect(-14, -90, 28, 64, 8);
  g.lineStyle(5, 0x3b2a22, 1);
  g.strokeTriangle(-34, -30, 34, -30, 0, 34);
  c.add(g);
  scene.tweens.add({ targets: c, y: c.y + 26, scale: 1.15, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return c;
}

/** The code-drawn halo outline of a rejected spot, centred on (cx, cy) in `g`'s space: 260 x 160. Fallback of `fx-reject-halo`. */
export function drawHalo(g: Phaser.GameObjects.Graphics, cx: number, cy: number): Phaser.GameObjects.Graphics {
  g.clear();
  g.fillStyle(0xff7043, 0.14);
  g.fillRoundedRect(cx - REJECT_HALO.w / 2, cy - REJECT_HALO.h / 2, REJECT_HALO.w, REJECT_HALO.h, 40);
  g.lineStyle(8, 0xff7043, 0.9);
  g.strokeRoundedRect(cx - REJECT_HALO.w / 2, cy - REJECT_HALO.h / 2, REJECT_HALO.w, REJECT_HALO.h, 40);
  return g;
}

/** The code-drawn puff (3 frames at 6 fps), used only while the `fx-reject-puff` strip is missing. */
export function drawPlaceholderPuff(scene: Phaser.Scene, cue: RejectCue): void {
  const puff = scene.add.graphics().setDepth(420);
  const radii = [REJECT_PUFF.w * 0.22, REJECT_PUFF.w * 0.34, REJECT_PUFF.w * 0.46];
  const alphas = [0.55, 0.38, 0.18];
  for (let i = 0; i < REJECT_PUFF.frames; i++) {
    scene.time.delayedCall((i * 1000) / REJECT_PUFF.fps, () => {
      if (!puff.scene) return;
      puff.clear();
      puff.fillStyle(0x8d6e63, alphas[i]);
      puff.fillCircle(cue.puff.x, cue.puff.y, radii[i]);
      puff.fillCircle(cue.puff.x - radii[i] * 0.7, cue.puff.y + radii[i] * 0.3, radii[i] * 0.6);
      puff.fillCircle(cue.puff.x + radii[i] * 0.7, cue.puff.y + radii[i] * 0.3, radii[i] * 0.6);
    });
  }
  scene.time.delayedCall(REJECT_PUFF.frames * (1000 / REJECT_PUFF.fps), () => puff.destroy());
}

/**
 * The non-colour cue of a rejected drop at the release point: the halo fades out and a small dust puff plays once. Gemini's
 * `fx-reject-halo` and `fx-reject-puff` (3 frames, 96 x 96, 6 fps) are used when loaded (`haloArt`); code-drawn versions are the fallback.
 */
export function playRejectCue(scene: Phaser.Scene, cue: RejectCue, haloArt: boolean, alive: () => boolean): void {
  const halo = haloArt
    ? scene.add.image(cue.halo.x, cue.halo.y, 'fx-reject-halo').setDisplaySize(REJECT_HALO.w, REJECT_HALO.h).setDepth(390)
    : drawHalo(scene.add.graphics().setDepth(390), cue.halo.x, cue.halo.y);
  scene.tweens.add({ targets: halo, alpha: 0, duration: 420, onComplete: () => halo.destroy() });
  void playSpriteOnce(scene, 'fx-reject-puff', cue.puff.x, cue.puff.y, { depth: 420 }).then((sprite) => {
    if (sprite) sprite.destroy();
    else if (alive()) drawPlaceholderPuff(scene, cue);
  });
}

/** The intro overlay: dim, panel, the sleeping cat and the goal card, plus the Go button (returned for the scene's button table). */
export function buildIntroLayer(scene: Phaser.Scene, onGo: () => void): { layer: Phaser.GameObjects.Container; go: EggButton } {
  const layer = scene.add.container(0, 0).setDepth(500);
  layer.add(scene.add.rectangle(640, 400, BOARD.width + 800, BOARD.height + 800, 0x2b1d14, 0.6).setInteractive());
  layer.add(panel(scene, 640, 400, 960, 600));
  const cat = eggArt(scene, 'cat-asleep', 640, 300).setScale(1.7);
  scene.tweens.add({ targets: cat, scaleY: 1.75, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  layer.add(cat);
  layer.add(goalCard(scene, 640, 520).setScale(1.2));
  const go = makeButton(scene, 640, 700, 160, 112, drawArrowIcon, onGo);
  go.container.setDepth(600);
  scene.tweens.add({ targets: go.container, scale: 1.08, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return { layer, go };
}

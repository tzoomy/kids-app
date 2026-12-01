// Workshop L1 success view (mission 1.1): the cat wakes, croissants and confetti, and the success panel (heart panel, egg nest, feather).
// Drawing and tweens only, no input and no state of its own; MysteryEggBuildScene owns the timing (the `l1-win-finale` hook constants),
// the voice and Continue. Moved here unchanged from the live scene (P2 T6c).
import Phaser from 'phaser';
import { displaySize } from '../assets';
import { ensureSpriteAnim, ensureSpriteFrames, eggArt, panel, playSpriteOnce } from '../art';
import { playEggSfx } from '../eggSound';
import { BOARD, heartSlotCentres } from '../layout';
import { HEART_SLOT_COUNT, eggLevel, litHearts, type MysteryEggProgress } from '../progress';
import { CAT_AWAKE_Y, CAT_BOTTOM, CAT_POS, CAT_SCALE } from './l1Views';

/** The heart panel in the success view: 1.5x its 1x manifest size. */
const HEART_VIEW = { x: 640, y: 150, scale: 1.5 } as const;
/** The cat wake-up holds its last frame this long before swapping to the awake art. */
const CAT_WAKE_HOLD_MS = 500;

/**
 * The cat wakes: the `cat-wake` strip plays once (frames and fps from the manifest) and holds its last frame for 0.5 s, then the awake
 * art takes over (`onAwake` hands it to the scene; the asleep view is destroyed). Without the strip the swap happens synchronously, in the
 * call itself (the speech cue of the line requested right after reads the awake view), with a stretch tween.
 */
export async function wakeCat(scene: Phaser.Scene, catView: Phaser.GameObjects.Container, alive: () => boolean, onAwake: (awake: Phaser.GameObjects.Container) => void): Promise<void> {
  let playedStrip = false;
  if (ensureSpriteAnim(scene, 'cat-wake')) {
    catView.setVisible(false);
    const sprite = await playSpriteOnce(scene, 'cat-wake', catView.x, CAT_AWAKE_Y, { scale: CAT_SCALE, holdMs: CAT_WAKE_HOLD_MS });
    if (!alive()) return;
    sprite?.destroy();
    playedStrip = sprite !== null;
  }
  if (!alive()) return;
  const awake = eggArt(scene, 'cat-awake', catView.x, CAT_AWAKE_Y).setDepth(10).setScale(CAT_SCALE);
  catView.destroy();
  onAwake(awake);
  if (!playedStrip) {
    scene.tweens.add({
      targets: awake,
      scaleY: { from: CAT_SCALE * 0.85, to: CAT_SCALE * 1.12 },
      scaleX: { from: CAT_SCALE * 1.1, to: CAT_SCALE * 0.95 },
      duration: 260,
      yoyo: true,
      ease: 'Sine.easeOut',
      onComplete: () => awake.setScale(CAT_SCALE),
    });
  }
}

/** Fallback confetti piece (a white square, tinted by the emitter) while the `confetti` strip is missing. */
function confettiTexture(scene: Phaser.Scene): string {
  const key = 'egg-confetti-px';
  if (!scene.textures.exists(key)) {
    const g = scene.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 16, 10);
    g.generateTexture(key, 16, 10);
    g.destroy();
  }
  return key;
}

/** Croissants and confetti, all drawn. */
export function celebrate(scene: Phaser.Scene): void {
  const colors = [0xff5252, 0xffd93d, 0x4d96ff, 0x6bcb77, 0xff6fb5, 0x9b5de5];
  // Particle frames 0-5 of the `confetti` strip (pink rect, mint rect, lavender curl, star, dot, heart) when it loaded;
  // otherwise a generated square, tinted. The strip is not an animation (no fps).
  const strip = ensureSpriteFrames(scene, 'confetti');
  const frameWidth = strip ? scene.textures.getFrame('confetti', '0').width : 0;
  const drawn = strip && frameWidth > 0 ? strip.w / frameWidth : 1;
  const emitter = scene.add.particles(CAT_POS.x, CAT_POS.y - 40, strip ? 'confetti' : confettiTexture(scene), {
    ...(strip ? { frame: Array.from({ length: strip.frames }, (_, i) => String(i)) } : { tint: colors }),
    speed: { min: 240, max: 620 },
    angle: { min: 205, max: 335 },
    gravityY: 800,
    lifespan: 2200,
    rotate: { min: 0, max: 360 },
    scale: { start: drawn, end: drawn * 0.6 },
    emitting: false,
  });
  playEggSfx('sfx-pop');
  emitter.setDepth(250);
  emitter.explode(70);
  scene.time.delayedCall(2600, () => emitter.destroy());
  // Croissants pop up in a row in front of the bed (drawn; no croissant art exists), clear of the cat's face.
  for (let i = 0; i < 5; i++) {
    const c = scene.add.container(CAT_POS.x - 190 + i * 72, CAT_BOTTOM - 30).setDepth(260);
    const g = scene.add.graphics();
    g.fillStyle(0xd9902f, 1);
    g.fillEllipse(0, 0, 66, 34);
    g.fillStyle(0xe8a94a, 1);
    g.fillEllipse(-4, -4, 46, 20);
    g.lineStyle(3, 0x3b2a22, 1);
    g.strokeEllipse(0, 0, 66, 34);
    g.lineBetween(-12, -14, -6, 12);
    g.lineBetween(8, -14, 14, 10);
    c.add(g);
    c.setScale(0);
    const top = CAT_BOTTOM + 4 - (i % 2) * 20;
    scene.tweens.add({ targets: c, scale: 1, y: top, duration: 420, delay: 200 + i * 90, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: c, y: top + 14, duration: 700, delay: 700 + i * 90, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' });
  }
}

export interface SuccessPanelHooks {
  alive: () => boolean;
  /** The feather landed (or there was nothing to fly): the egg and heart state is final. */
  onFeatherArrived: () => void;
  /** The Bravo line and Continue start (after the feather landed, or at once when no heart lights). */
  continueAfterBravo: () => void;
}

/**
 * The nest, the egg and the robot's hearts: the feather flies to the nest, the egg glows brighter, exactly one heart lights up.
 * `levelBefore` is the egg level to start from (the current level on a replay: nothing new changes).
 */
export function showSuccessPanel(scene: Phaser.Scene, progress: MysteryEggProgress, levelBefore: number, hooks: SuccessPanelHooks): void {
  const layer = scene.add.container(0, 0).setDepth(800);
  layer.add(scene.add.rectangle(640, 400, BOARD.width + 800, BOARD.height + 800, 0x2b1d14, 0.55).setInteractive());
  layer.add(panel(scene, 640, 390, 1000, 640));
  const lit = new Set(litHearts(progress));
  const newLevel = eggLevel(progress);
  const newlyLit = levelBefore < newLevel;

  layer.add(eggArt(scene, 'heart-panel', HEART_VIEW.x, HEART_VIEW.y).setScale(HEART_VIEW.scale));
  const sockets = heartSlotCentres(HEART_VIEW.x, HEART_VIEW.y, displaySize('heart-panel'), HEART_VIEW.scale);
  const slots: Phaser.GameObjects.Container[] = [];
  for (let i = 0; i < HEART_SLOT_COUNT; i++) {
    // Slots about to light start empty; they flip when the feather lands.
    const filled = lit.has(i) && !(newlyLit && i === 0);
    const s = eggArt(scene, filled ? 'slot-filled' : 'slot-empty', sockets[i].x, sockets[i].y).setScale(HEART_VIEW.scale);
    slots.push(s);
    layer.add(s);
  }
  let egg = eggArt(scene, `egg-nest-${levelBefore}`, 640, 400);
  layer.add(egg);
  const feather = eggArt(scene, 'feather', CAT_POS.x, CAT_POS.y - 60).setDepth(900);
  if (newlyLit) {
    feather.setScale(1);
    scene.tweens.add({
      targets: feather,
      x: 700,
      y: 450,
      angle: 720 - 35,
      scale: 0.7,
      duration: 1100,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        if (!hooks.alive()) return;
        hooks.onFeatherArrived();
        const bigger = eggArt(scene, `egg-nest-${newLevel}`, 640, 400);
        layer.add(bigger);
        egg.destroy();
        egg = bigger;
        scene.tweens.add({ targets: bigger, scale: { from: 1.18, to: 1 }, duration: 420, ease: 'Back.easeOut' });
        const idx = [...lit][0] ?? 0;
        const filled = eggArt(scene, 'slot-filled', sockets[idx].x, sockets[idx].y).setScale(HEART_VIEW.scale);
        layer.add(filled);
        slots[idx]?.destroy();
        scene.tweens.add({ targets: filled, scale: { from: HEART_VIEW.scale * 0.2, to: HEART_VIEW.scale * 1.15 }, duration: 480, yoyo: true, ease: 'Back.easeOut', onComplete: () => filled.setScale(HEART_VIEW.scale) });
        playEggSfx('sfx-robot-beep-3');
        hooks.continueAfterBravo();
      },
    });
  } else {
    feather.destroy();
    hooks.onFeatherArrived();
    hooks.continueAfterBravo();
  }
  scene.tweens.add({ targets: egg, angle: 2, duration: 700, yoyo: true, repeat: -1 });
}

// The rotate / flip handle of a selected part: a round, high-contrast button with a code-drawn circular (rotate) or two-way (flip)
// arrow, and an invisible hit area of at least 72 CSS px (the drawn disc stays 48 CSS px; the layout from `rotateLayout.ts` is applied by the scene on every resize).
// Tap = `onStep`; dragging it around the part = `onDrag` (live) then `onDragEnd`. Placeholder art: Gemini's `ui-rotate-handle` /
// `ui-flip-handle` replace the drawing. Spec: docs/specs/workshop-features.md (AC-14, AC-15).
import Phaser from 'phaser';
import { eggAvailability } from '../voiceProvider';
import { classifyGesture } from './freePlacement/gesture';
import type { HandleLayout } from './freePlacement/rotateLayout';

export type HandleMode = 'rotate' | 'flip';
const DEPTH = 450;

export interface HandleCallbacks {
  onStep: () => void;
  /** Only for the `rotate` mode: the pointer moved while dragging the handle. */
  onDrag?: (p: { x: number; y: number }) => void;
  onDragStart?: (p: { x: number; y: number }) => void;
  onDragEnd?: (p: { x: number; y: number }) => void;
  /** The pointer left the canvas (or the touch was cancelled) in the middle of a drag: the scene decides what to keep. */
  onDragLeave?: () => void;
  /**
   * Only for the `flip` mode (the handle sits ON the part): a press that moved past the tap threshold is a DRAG of the part, not a
   * flip. The view lets go of the gesture and hands over the point where the press began and the live pointer; only a tap flips.
   */
  onLift?: (down: { x: number; y: number }, pointer: Phaser.Input.Pointer) => void;
}

export class RotateHandleView {
  private readonly container: Phaser.GameObjects.Container;
  private readonly art: Phaser.GameObjects.Graphics;
  private readonly zone: Phaser.GameObjects.Zone;
  private pulse: Phaser.Tweens.Tween | null = null;
  private down: { id: number; x: number; y: number; dragging: boolean } | null = null;
  private size = 0;
  /** Gemini's `ui-rotate-handle` / `ui-flip-handle` (96 x 96); created once the texture exists, else the code-drawn disc is shown. */
  private image: Phaser.GameObjects.Image | null = null;
  /** Completed hint pulses (each breath in and out), read by the e2e hook: 3 after the first appearance. */
  pulses = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly mode: HandleMode,
    private readonly cb: HandleCallbacks,
  ) {
    this.art = scene.add.graphics();
    this.container = scene.add.container(0, 0, [this.art]).setDepth(DEPTH).setVisible(false);
    this.zone = scene.add.zone(0, 0, 10, 10).setDepth(DEPTH).setInteractive();
    this.zone.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    // A pointer that leaves the canvas (or a cancelled touch) never delivers its pointerup: forget it instead of staying dead.
    scene.input.on('gameout', this.onOut, this);
  }

  /** Gemini's handle texture is drawn (false = the code-drawn fallback, used while the file is missing or failed to load). */
  get artInUse(): boolean {
    return this.image?.visible === true;
  }

  get visible(): boolean {
    return this.container.visible;
  }

  /** Shows the handle at `layout` (board px); the hit zone is the full 72 CSS px square, the drawn disc stays `layout.art` (48 CSS px). */
  show(layout: HandleLayout): void {
    this.container.setPosition(layout.x, layout.y).setVisible(true);
    this.zone.setPosition(layout.x, layout.y).setSize(layout.w, layout.h).setActive(true);
    if (this.zone.input) {
      this.zone.input.enabled = true;
      (this.zone.input.hitArea as Phaser.Geom.Rectangle).setTo(0, 0, layout.w, layout.h);
    }
    const art = layout.art ?? layout.w;
    if (Math.abs(art - this.size) > 0.5) this.draw(art);
    this.showArt(art);
  }

  /** The delivered texture replaces the drawn disc while it is loaded; a missing or failed file leaves the code-drawn handle. */
  private showArt(side: number): void {
    const id = this.mode === 'rotate' ? 'ui-rotate-handle' : 'ui-flip-handle';
    const ready = eggAvailability.isReady(id) && this.scene.textures.exists(id);
    if (ready && !this.image) {
      this.image = this.scene.add.image(0, 0, id);
      this.container.add(this.image);
    }
    this.image?.setVisible(ready).setDisplaySize(side * 0.92, side * 0.92);
    this.art.setVisible(!ready);
  }

  hide(): void {
    this.container.setVisible(false);
    if (this.zone.input) this.zone.input.enabled = false;
    this.stopPulse();
    this.down = null;
  }

  /** The first-selection hint: the handle breathes three times (cosmetic); `pulses` counts each completed breath. */
  pulseOnce(): void {
    this.stopPulse();
    this.container.setScale(1);
    const breathe = (left: number): void => {
      this.pulse = this.scene.tweens.add({
        targets: this.container,
        scale: 1.25,
        duration: 260,
        yoyo: true,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          this.pulses++;
          this.container.setScale(1);
          if (left > 1) breathe(left - 1);
        },
      });
    };
    breathe(3);
  }

  private stopPulse(): void {
    this.pulse?.remove();
    this.pulse = null;
    this.container.setScale(1);
  }

  destroy(): void {
    this.scene.input.off('pointermove', this.onMove, this);
    this.scene.input.off('pointerup', this.onUp, this);
    this.scene.input.off('gameout', this.onOut, this);
    this.stopPulse();
    this.zone.destroy();
    this.container.destroy();
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    if (!this.container.visible || this.down) return;
    const p = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.down = { id: pointer.id, x: p.x, y: p.y, dragging: false };
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    const d = this.down;
    if (!d || d.id !== pointer.id) return;
    const p = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    if (!d.dragging && classifyGesture(d, p) === 'drag') {
      if (this.mode === 'flip') {
        // Hand the gesture to the part drag: this press is no longer ours, so its release can never flip.
        this.down = null;
        this.cb.onLift?.({ x: d.x, y: d.y }, pointer);
        return;
      }
      d.dragging = true;
      this.cb.onDragStart?.({ x: d.x, y: d.y });
    }
    if (d.dragging) this.cb.onDrag?.({ x: p.x, y: p.y });
  }

  private onOut(): void {
    const d = this.down;
    this.down = null;
    if (d?.dragging) this.cb.onDragLeave?.();
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    const d = this.down;
    if (!d || d.id !== pointer.id) return;
    this.down = null;
    const p = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    if (d.dragging) this.cb.onDragEnd?.({ x: p.x, y: p.y });
    else this.cb.onStep();
  }

  /** The code-drawn placeholder: a white disc with a green ring and a circular arrow (rotate) or a two-way arrow (flip). */
  private draw(side: number): void {
    this.size = side;
    const r = side * 0.46;
    const g = this.art;
    g.clear();
    g.fillStyle(0x000000, 0.18);
    g.fillCircle(2, 4, r);
    g.fillStyle(0xffffff, 0.96);
    g.fillCircle(0, 0, r);
    g.lineStyle(Math.max(4, side * 0.06), 0x2f7d32, 1);
    g.strokeCircle(0, 0, r);
    g.lineStyle(Math.max(4, side * 0.09), 0x2f7d32, 1);
    g.fillStyle(0x2f7d32, 1);
    const a = r * 0.55;
    if (this.mode === 'rotate') {
      g.beginPath();
      g.arc(0, 0, a, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(230), false);
      g.strokePath();
      const tip = Phaser.Math.DegToRad(230);
      const cx = Math.cos(tip) * a;
      const cy = Math.sin(tip) * a;
      g.fillTriangle(cx - a * 0.55, cy - a * 0.1, cx + a * 0.2, cy + a * 0.55, cx + a * 0.45, cy - a * 0.35);
    } else {
      g.lineBetween(-a, 0, a, 0);
      g.fillTriangle(-a - a * 0.35, 0, -a + a * 0.25, -a * 0.45, -a + a * 0.25, a * 0.45);
      g.fillTriangle(a + a * 0.35, 0, a - a * 0.25, -a * 0.45, a - a * 0.25, a * 0.45);
    }
  }
}

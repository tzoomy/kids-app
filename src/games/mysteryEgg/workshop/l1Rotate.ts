// The rotate handle of L1's ramp (docs/specs/workshop-features.md AC-11..AC-14), ported unchanged from the original scene. In the real L1 the
// ramp cannot turn (`levelRotation` gives a fixed angle list): the handle only appears when the e2e fixture seeds snap angles. The scene
// owns the ramp's pose and committed angle (the model); this controller owns the handle, its hint and the turn gestures, and commits a turn
// through the host (model first: angle and placement entry; the art's turn is cosmetic).
import Phaser from 'phaser';
import { boardRectToPage } from '../boardView';
import { playEggSfx } from '../eggSound';
import { REJECT_HALO, REJECT_PUFF, REJECT_SHAKE, type RejectCue } from './freePlacement/dropFeedback';
import { boundingBox } from './freePlacement/geometry';
import { RAMP_SHAPE, l1RampContext } from './freePlacement/l1Board';
import { handleLayout, type HandleLayout } from './freePlacement/rotateLayout';
import { createDragAngleTracker, dragAngle, levelRotation, nextAngle, rotatePolygonShape, rotateTo, rotationOf, type DragAngleTracker, type PartRotation } from './freePlacement/rotation';
import { RotateHandleView } from './rotateHandleView';

/** Mission 1.1 is Workshop level L1. */
const LEVEL_NO = 1;

export interface L1RotateHost {
  readonly scene: Phaser.Scene;
  /** The scene is built and tappable (the handle waits for it). */
  isReady(): boolean;
  cssPerBoard(): number;
  /** Where the ramp stands (art centre, board px), or null while it is in the tray. */
  pose(): { x: number; y: number } | null;
  /** The ramp's committed angle (degrees, clockwise). */
  angle(): number;
  /** The build phase with no part held: the only time a turn is allowed. */
  canTurn(): boolean;
  /** The ramp's art container. */
  rampView(): Phaser.GameObjects.Container | undefined;
  /** Commits the turn to the model: the angle and the world's placement entry. */
  commitAngle(angle: number): void;
  showRejectCue(cue: RejectCue): void;
}

export class L1Rotate {
  /** How the ramp may turn: fixed in the real L1, or the e2e fixture's seeded snap angles. */
  private rotation: PartRotation = levelRotation(LEVEL_NO, 'ramp');
  private handle: RotateHandleView | null = null;
  private layoutNow: HandleLayout | null = null;
  private hinted = false;
  /** The angle a tap was just refused at: the next tap moves on from it, so a refusal never traps the child on one angle. */
  private refusedAngle: number | null = null;
  private drag: { startAngle: number; startPointer: { x: number; y: number }; tracker: DragAngleTracker } | null = null;
  private key = '';

  constructor(private readonly host: L1RotateHost) {}

  /** A fresh visit: the seeded snap angles (the e2e registry value) or the level's fixed ramp; the handle state is forgotten. */
  reset(seeded: number[] | null | undefined): void {
    this.rotation = seeded ? rotationOf(seeded) : levelRotation(LEVEL_NO, 'ramp');
    this.destroy();
    this.layoutNow = null;
    this.hinted = false;
    this.drag = null;
    this.refusedAngle = null;
    this.key = '';
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
  }

  /** ?e2e=1 seed (config only): gives the ramp a snap-angle list; null restores the fixed ramp. */
  seed(angles: number[] | null): void {
    this.rotation = angles ? rotationOf(angles) : levelRotation(LEVEL_NO, 'ramp');
    this.key = '';
  }

  /** The angle a ramp arrives with (the first snap angle, 0 when it cannot turn). */
  arrivalAngle(): number {
    return this.rotation.mode === 'angles' ? this.rotation.snapAngles[0] : 0;
  }

  angles(): readonly number[] {
    return this.rotation.mode === 'angles' ? this.rotation.snapAngles : [0];
  }

  /** A placement was committed: a refused tap no longer pins the next tap's start angle. */
  placed(): void {
    this.refusedAngle = null;
  }

  /**
   * Shows, moves or hides the rotate handle from the model: visible only for a placed, rotatable ramp while the child builds (not
   * while the ramp is held, not during a run). Re-run when the pose, the angle, the phase or the live board scale changes, so a
   * resize or a device rotation re-applies the 48 CSS px hit size. The first time it appears in a visit it pulses (the hint).
   */
  sync(phase: string, dragging: boolean): void {
    const h = this.host;
    if (!h.isReady()) return;
    const scale = h.cssPerBoard();
    const pose = h.pose();
    const angle = h.angle();
    const key = `${pose?.x},${pose?.y},${angle},${phase},${dragging ? 1 : 0},${scale.toFixed(3)}`;
    if (key === this.key) return;
    this.key = key;
    const layout =
      pose && !dragging && phase === 'build'
        ? handleLayout({ rotation: this.rotation, placed: true, box: boundingBox({ shape: rotatePolygonShape(RAMP_SHAPE, angle), at: pose }), cssPerBoard: scale })
        : null;
    this.layoutNow = layout;
    if (!layout) {
      this.handle?.hide();
      return;
    }
    this.handle ??= new RotateHandleView(h.scene, 'rotate', {
      onStep: () => this.tryRotate(nextAngle(this.angles(), this.refusedAngle ?? h.angle()), true),
      onDragStart: (p) => {
        const at = h.pose();
        if (!at) return;
        this.drag = {
          startAngle: h.angle(),
          startPointer: p,
          tracker: createDragAngleTracker({
            angles: this.angles(),
            startAngle: h.angle(),
            center: at,
            startPointer: p,
            isLegal: (a) => rotateTo({ ctx: l1RampContext([], 0), at, angle: a }).ok,
          }),
        };
      },
      onDrag: (p) => {
        if (this.drag) h.rampView()?.setRotation((this.drag.tracker.move(p) * Math.PI) / 180);
      },
      // The pointer left the canvas mid-drag: keep the last LEGAL snap angle the drag reached (the start angle when none), never snap back.
      onDragLeave: () => {
        const d = this.drag;
        this.drag = null;
        if (d) this.tryRotate(d.tracker.lastLegal());
      },
      onDragEnd: (p) => {
        const d = this.drag;
        this.drag = null;
        const at = h.pose();
        if (d && at) this.tryRotate(dragAngle(this.angles(), d.startAngle, at, d.startPointer, p));
      },
    });
    const wasShown = this.handle.visible;
    this.handle.show(layout);
    if (!wasShown && !this.hinted) {
      this.hinted = true;
      this.handle.pulseOnce();
    }
  }

  /**
   * Turns the placed ramp to `angle` if the rotated wedge is legal there: the MODEL (angle, placement entry) is committed at once and
   * the turn of the art is cosmetic (drop-time restore semantics). An illegal turn leaves the angle and the entry alone and plays
   * the rejected-drop cue (soft no, halo, puff, a short wiggle). Returns whether it turned.
   */
  private tryRotate(angle: number, byTap = false): boolean {
    const h = this.host;
    const pose = h.pose();
    const c = h.rampView();
    if (!pose || !c || !h.canTurn()) return false;
    const current = h.angle();
    const target = (angle * Math.PI) / 180;
    const own = (current * Math.PI) / 180;
    const tweens = h.scene.tweens;
    if (angle === current) {
      this.refusedAngle = null;
      tweens.add({ targets: c, rotation: own, duration: 120 });
      return true;
    }
    const res = rotateTo({ ctx: l1RampContext([], 0), at: pose, angle });
    tweens.killTweensOf(c);
    if (!res.ok) {
      this.refusedAngle = byTap ? angle : null;
      playEggSfx('sfx-ws-nope');
      h.showRejectCue({
        halo: { ...REJECT_HALO, x: pose.x, y: pose.y },
        puff: { ...REJECT_PUFF, x: pose.x, y: pose.y },
        shakeMs: REJECT_SHAKE.ms,
      });
      tweens.add({ targets: c, rotation: own + 0.05, duration: REJECT_SHAKE.ms / 4, yoyo: true, repeat: 1, onComplete: () => c.setRotation(own) });
      return false;
    }
    this.refusedAngle = null;
    h.commitAngle(angle);
    playEggSfx('sfx-pop');
    tweens.add({ targets: c, rotation: target, duration: 140, ease: 'Back.easeOut' });
    return true;
  }

  /** The `rotate` block of the e2e info (shape unchanged). */
  info(): { visible: boolean; angle: number; angles: number[]; handle: ReturnType<typeof boardRectToPage> | null; hintShown: boolean; pulses: number; artInUse: boolean } {
    const l = this.layoutNow;
    return {
      visible: this.handle?.visible ?? false,
      angle: this.host.angle(),
      angles: [...this.angles()],
      handle: this.handle?.visible && l ? boardRectToPage(this.host.scene, l.x, l.y, l.w, l.h) : null,
      hintShown: this.hinted,
      pulses: this.handle?.pulses ?? 0,
      artInUse: this.handle?.artInUse ?? false,
    };
  }
}

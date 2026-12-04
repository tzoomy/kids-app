// The speaker's gentle motion while its voice line plays (docs/specs/game-shell.md AC-31): a small bob up and a small scale pulse, eased in
// and out. Pure maths over plain transform objects (no Phaser), driven by `update(deltaMs)`. It only ever writes the transform of the visuals it
// was given and puts every value back EXACTLY on release / cancel, so a speaker never ends up shifted, scaled or off its hit area.

/** The transform fields of a Phaser game object (x, y, scaleX, scaleY are plain read / write properties there). */
export interface MotionVisual {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
}

export interface SpeakerMotionOptions {
  /** How far the visuals rise at the top of a bob, in their parent's local px. */
  bobPx: number;
  /** Extra scale at the top of a pulse (0.04 = 4%), about the parent's origin. */
  pulse: number;
  /** One bob + pulse cycle. */
  periodMs?: number;
  /** Ease in at the line's start / ease out after its end. */
  rampInMs?: number;
  rampOutMs?: number;
  /** A line shorter than this (a missing-file chime) still moves for this long before it winds down. */
  minMs?: number;
  /** A visual that was destroyed meanwhile (a scene restart) is left alone. */
  isAlive?: (visual: MotionVisual) => boolean;
}

export const SPEAKER_PERIOD_MS = 560;
export const SPEAKER_RAMP_IN_MS = 120;
export const SPEAKER_RAMP_OUT_MS = 160;
export const SPEAKER_MIN_MS = 700;

interface Base {
  visual: MotionVisual;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
}

export class SpeakerMotion {
  private bases: Base[] = [];
  private isActive = false;
  private releaseRequested = false;
  /** Time since this speaking episode began (the phase of the wave, and the minimum-duration clock). */
  private elapsedMs = 0;
  /** 0 = at rest, 1 = full amplitude. */
  private envelope = 0;
  private readonly period: number;
  private readonly rampIn: number;
  private readonly rampOut: number;
  private readonly minMs: number;

  constructor(
    private readonly visuals: readonly MotionVisual[],
    private readonly opts: SpeakerMotionOptions,
  ) {
    this.period = opts.periodMs ?? SPEAKER_PERIOD_MS;
    this.rampIn = opts.rampInMs ?? SPEAKER_RAMP_IN_MS;
    this.rampOut = opts.rampOutMs ?? SPEAKER_RAMP_OUT_MS;
    this.minMs = opts.minMs ?? SPEAKER_MIN_MS;
  }

  /** Moving or winding down (the original transform is not back yet). */
  get active(): boolean {
    return this.isActive;
  }

  /** The line is still playing (or the minimum time has not passed): not yet winding down. */
  get speaking(): boolean {
    return this.isActive && (!this.releaseRequested || this.elapsedMs < this.minMs);
  }

  /** The line starts. While winding down from a previous line this simply carries on (same snapshot, no jump). */
  start(): void {
    this.releaseRequested = false;
    if (this.isActive) return;
    this.bases = this.visuals
      .filter((v) => this.alive(v))
      .map((visual) => ({ visual, x: visual.x, y: visual.y, scaleX: visual.scaleX, scaleY: visual.scaleY }));
    this.isActive = true;
    this.elapsedMs = 0;
    this.envelope = 0;
  }

  /** The line ended: wind down (after the minimum time) and restore. */
  release(): void {
    if (this.isActive) this.releaseRequested = true;
  }

  /** Back to the exact original transform right now (a cut line, the scene leaving). */
  cancel(): void {
    this.restore();
  }

  update(deltaMs: number): void {
    if (!this.isActive) return;
    this.elapsedMs += deltaMs;
    if (this.speaking) this.envelope = Math.min(1, this.envelope + deltaMs / this.rampIn);
    else this.envelope = Math.max(0, this.envelope - deltaMs / this.rampOut);
    if (!this.speaking && this.envelope <= 0) {
      this.restore();
      return;
    }
    const wave = (1 - Math.cos((2 * Math.PI * this.elapsedMs) / this.period)) / 2;
    const k = this.envelope * wave;
    const scale = 1 + this.opts.pulse * k;
    const bob = this.opts.bobPx * k;
    for (const b of this.bases) {
      if (!this.alive(b.visual)) continue;
      b.visual.x = b.x * scale;
      b.visual.y = b.y * scale - bob;
      b.visual.scaleX = b.scaleX * scale;
      b.visual.scaleY = b.scaleY * scale;
    }
  }

  private restore(): void {
    for (const b of this.bases) {
      b.visual.x = b.x;
      b.visual.y = b.y;
      b.visual.scaleX = b.scaleX;
      b.visual.scaleY = b.scaleY;
    }
    this.bases = [];
    this.isActive = false;
    this.releaseRequested = false;
    this.envelope = 0;
    this.elapsedMs = 0;
  }

  private alive(v: MotionVisual): boolean {
    return this.opts.isAlive ? this.opts.isAlive(v) : true;
  }
}

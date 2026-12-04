// Games-room replay button (docs/specs/game-shell.md AC-34), drawn with Phaser graphics in the game's own art language: dark outline,
// flat bright fills, one soft highlight. No image files and no emoji, so it never depends on a loader. The look per game is
// `REPLAY_STYLES`; the tap calls `onTap` (the scene decides, through `canReplay`, whether the request may be repeated now).
import Phaser from 'phaser';
import { pressSquash } from '../anim/tweens';
import { gameRectToPageRect, type Rect } from '../testing/pageRect';
import { GAME_INK, REPLAY_STYLES, type ReplayGameId, type ReplaySpot, type ReplayStyle } from './gameReplayStyle';

/** Everything is drawn for a radius of 44 game px and scaled. */
const BASE_RADIUS = 44;
const OUTLINE = 5;

export interface ReplayButtonOptions {
  game: ReplayGameId;
  spot: ReplaySpot;
  depth: number;
  onTap: () => void;
}

export interface ReplayButtonHandle {
  readonly container: Phaser.GameObjects.Container;
  readonly game: ReplayGameId;
  /** Taps received so far (read by the e2e hook). */
  readonly taps: number;
  /** The tap rectangle in page CSS px (what a real finger hits). */
  pageRect(): Rect;
  destroy(): void;
}

let active: ReplayButtonHandle | null = null;

/** The replay button of the scene on screen, or null. Read by the ?e2e=1 hook `getReplayInfo`. */
export function activeReplayButton(): ReplayButtonHandle | null {
  return active && active.container.scene ? active : null;
}

function speakerIcon(g: Phaser.GameObjects.Graphics, color: number, thick: number): void {
  // A small box and a cone, then two sound arcs (the shape the three older speaker buttons used).
  g.fillStyle(color, 1);
  g.fillRect(-20, -9, 12, 18);
  g.fillTriangle(-8, -9, 8, -22, 8, 22);
  g.fillTriangle(-8, 9, 8, -22, 8, 22);
  g.lineStyle(thick, color, 1);
  g.beginPath();
  g.arc(10, 0, 11, -0.9, 0.9);
  g.strokePath();
  g.beginPath();
  g.arc(10, 0, 21, -0.9, 0.9);
  g.strokePath();
}

function drawBody(g: Phaser.GameObjects.Graphics, s: ReplayStyle): void {
  const R = BASE_RADIUS;
  g.lineStyle(OUTLINE, GAME_INK, 1);
  switch (s.shape) {
    case 'plate': {
      // A plate: rim, then the inner dip.
      g.fillStyle(s.body, 1).fillCircle(0, 0, R).strokeCircle(0, 0, R);
      g.lineStyle(4, s.shade, 1).strokeCircle(0, 0, R * 0.78);
      g.fillStyle(s.light, 1).fillCircle(0, 0, R * 0.74);
      break;
    }
    case 'bush': {
      // A bush: a ring of round lobes in the darker green, the lighter face on top.
      const lobes = 8;
      for (let i = 0; i < lobes; i++) {
        const a = (i / lobes) * Math.PI * 2;
        g.fillStyle(s.shade, 1).fillCircle(Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78, R * 0.34);
        g.lineStyle(4, GAME_INK, 1).strokeCircle(Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78, R * 0.34);
      }
      g.fillStyle(s.body, 1).fillCircle(0, 0, R * 0.86);
      g.lineStyle(OUTLINE, GAME_INK, 1).strokeCircle(0, 0, R * 0.86);
      g.fillStyle(s.light, 0.55).fillEllipse(-R * 0.28, -R * 0.4, R * 0.5, R * 0.26);
      break;
    }
    case 'night': {
      // A shadow: a dark disc with a thin sun-yellow rim.
      g.fillStyle(s.body, 1).fillCircle(0, 0, R).strokeCircle(0, 0, R);
      g.lineStyle(4, s.light, 1).strokeCircle(0, 0, R * 0.8);
      g.fillStyle(s.shade, 1).fillCircle(0, 0, R * 0.74);
      break;
    }
    case 'balloon': {
      // A balloon: egg body, knot and a curly string that stays inside the tap circle.
      g.lineStyle(4, GAME_INK, 1).beginPath().moveTo(0, R * 0.92).lineTo(-6, R * 1.1).strokePath();
      g.fillStyle(s.shade, 1).fillTriangle(-7, R * 0.88, 7, R * 0.88, 0, R * 0.7);
      g.fillStyle(s.body, 1).fillEllipse(0, -R * 0.05, R * 1.8, R * 1.9);
      g.lineStyle(OUTLINE, GAME_INK, 1).strokeEllipse(0, -R * 0.05, R * 1.8, R * 1.9);
      g.fillStyle(s.light, 0.55).fillEllipse(-R * 0.42, -R * 0.52, R * 0.3, R * 0.5);
      break;
    }
    case 'gingham': {
      // A picnic cloth: a rounded square in red and cream checks.
      const half = R * 0.9;
      g.fillStyle(s.light, 1).fillRoundedRect(-half, -half, half * 2, half * 2, 14);
      const cell = (half * 2) / 4;
      g.fillStyle(s.body, 0.75);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2 === 0) g.fillRect(-half + c * cell, -half + r * cell, cell, cell);
      g.lineStyle(OUTLINE, GAME_INK, 1).strokeRoundedRect(-half, -half, half * 2, half * 2, 14);
      // The cream patch that holds the icon.
      g.fillStyle(s.light, 1).fillCircle(0, 0, R * 0.62);
      g.lineStyle(4, GAME_INK, 1).strokeCircle(0, 0, R * 0.62);
      break;
    }
    case 'sign': {
      // A wooden garden sign: a plank with grain and two nails.
      const w = R * 1.85;
      const h = R * 1.5;
      g.fillStyle(s.body, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 12);
      g.lineStyle(3, s.shade, 1).beginPath().moveTo(-w / 2 + 8, -h * 0.18).lineTo(w / 2 - 8, -h * 0.18).moveTo(-w / 2 + 8, h * 0.2).lineTo(w / 2 - 8, h * 0.2).strokePath();
      g.lineStyle(OUTLINE, GAME_INK, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
      g.fillStyle(s.light, 1).fillCircle(-w / 2 + 11, -h / 2 + 11, 3.5).fillCircle(w / 2 - 11, -h / 2 + 11, 3.5);
      break;
    }
    case 'leaf': {
      // The cream home disc with two leaves on top.
      g.fillStyle(s.light, 1).fillEllipse(-R * 0.45, -R * 0.82, R * 0.7, R * 0.4).fillEllipse(R * 0.45, -R * 0.82, R * 0.7, R * 0.4);
      g.lineStyle(4, GAME_INK, 1).strokeEllipse(-R * 0.45, -R * 0.82, R * 0.7, R * 0.4).strokeEllipse(R * 0.45, -R * 0.82, R * 0.7, R * 0.4);
      g.fillStyle(s.body, 1).fillCircle(0, 0, R * 0.95).lineStyle(OUTLINE, GAME_INK, 1).strokeCircle(0, 0, R * 0.95);
      g.lineStyle(3, s.shade, 1).strokeCircle(0, 0, R * 0.78);
      break;
    }
    case 'drum': {
      // A round drum seen from the front: coloured skin, gold studs around the hoop.
      g.fillStyle(s.body, 1).fillCircle(0, 0, R).strokeCircle(0, 0, R);
      g.lineStyle(5, s.shade, 1).strokeCircle(0, 0, R * 0.7);
      g.fillStyle(s.light, 1);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        g.fillCircle(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, 3.6);
      }
      break;
    }
  }
}

/** Draws the replay button of `game` at `spot` and wires `onTap`. The tap circle is the spot's radius at least. */
export function createReplayButton(scene: Phaser.Scene, opts: ReplayButtonOptions): ReplayButtonHandle {
  const style = REPLAY_STYLES[opts.game];
  const { x, y, radius } = opts.spot;
  const body = scene.add.graphics();
  drawBody(body, style);
  const icon = scene.add.graphics();
  // A dark halo first, then the icon on top: readable on every body colour.
  icon.setScale(0.86).setPosition(-4, 0);
  speakerIcon(icon, GAME_INK, 9);
  const iconTop = scene.add.graphics();
  iconTop.setScale(0.86).setPosition(-4, 0);
  speakerIcon(iconTop, style.icon, 4);
  const container = scene.add.container(x, y, [body, icon, iconTop]).setDepth(opts.depth);
  container.setScale(radius / BASE_RADIUS);
  container.setInteractive(new Phaser.Geom.Circle(0, 0, BASE_RADIUS), Phaser.Geom.Circle.Contains);
  if (container.input) container.input.cursor = 'pointer';
  const handle: ReplayButtonHandle = {
    container,
    game: opts.game,
    taps: 0,
    pageRect() {
      const c = scene.game.canvas.getBoundingClientRect();
      return gameRectToPageRect(
        { x: x - radius, y: y - radius, width: radius * 2, height: radius * 2 },
        { x: c.left, y: c.top, width: c.width, height: c.height },
        { width: scene.scale.width, height: scene.scale.height },
      );
    },
    destroy() {
      scene.tweens.killTweensOf(container);
      container.destroy();
      if (active === handle) active = null;
    },
  };
  container.on('pointerdown', () => {
    (handle as { taps: number }).taps++;
    void pressSquash(scene, container, container.scaleX, container.scaleY);
    opts.onTap();
  });
  container.once(Phaser.GameObjects.Events.DESTROY, () => {
    if (active === handle) active = null;
  });
  active = handle;
  return handle;
}

// The workshop's door to the games room (docs/specs/home-workshop.md): geometry, the open/closed state and the tap guard. Pure, no Phaser.
import { mapTapAllowed } from './mapRules';
import type { EggPhase } from './types';

export const HOME_DOOR_ART_IDS = ['prop-door-games', 'prop-door-games-open'] as const;

/** Board px: the doorstep point (art anchor) sits at (x, y); the art is w x h nominal, drawn at `scale`. */
export const HOME_DOOR = { x: 1200, y: 545, scale: 0.7, w: 220, h: 320, anchor: [110, 317] as const } as const;

/** The open door shows this long before the games room fades in. */
export const DOOR_OPEN_HOLD_MS = 350;

/** The tap zone starts at this board y so it never overlaps the detective tile's tap rectangle (bottom at y 351). */
const HIT_TOP_Y = 352;

export interface DoorRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Centre and size of the DRAWN door, board px. */
export function doorRect(): DoorRect {
  const { x, y, scale, w, h, anchor } = HOME_DOOR;
  return { x: x + (w / 2 - anchor[0]) * scale, y: y - (anchor[1] - h / 2) * scale, w: w * scale, h: h * scale };
}

/** Centre and size of the tap zone (and the hook rect): the drawn door clipped to y >= 352. */
export function doorHitRect(): DoorRect {
  const d = doorRect();
  const top = Math.max(d.y - d.h / 2, HIT_TOP_Y);
  const bottom = d.y + d.h / 2;
  return { x: d.x, y: (top + bottom) / 2, w: d.w, h: bottom - top };
}

/** A door tap counts on a live, loaded map in phase `map`, and once (not while it is already opening). No unlock condition. */
export function doorTapAllowed(s: { alive: boolean; ready: boolean; phase: EggPhase; opening: boolean }): boolean {
  return mapTapAllowed(s) && !s.opening;
}

export class HomeDoorState {
  state: 'closed' | 'open' = 'closed';

  /** True only on the first call. */
  open(): boolean {
    if (this.state === 'open') return false;
    this.state = 'open';
    return true;
  }

  texture(): string {
    return this.state === 'open' ? 'prop-door-games-open' : 'prop-door-games';
  }
}

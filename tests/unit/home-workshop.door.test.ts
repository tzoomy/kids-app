import { describe, expect, it } from 'vitest';
import { DOOR_OPEN_HOLD_MS, HOME_DOOR, HOME_DOOR_ART_IDS, HomeDoorState, doorHitRect, doorRect, doorTapAllowed } from '../../src/games/mysteryEgg/homeDoor';
import { baseSizeFor } from '../../src/game/baseSize';
import { BOARD } from '../../src/games/mysteryEgg/layout';
import { WORLDS } from '../../src/games/mysteryEgg/worlds';

type R = { x: number; y: number; w: number; h: number };
const edges = (r: R) => ({ l: r.x - r.w / 2, r: r.x + r.w / 2, t: r.y - r.h / 2, b: r.y + r.h / 2 });
const intersects = (a: R, b: R): boolean => {
  const p = edges(a);
  const q = edges(b);
  return p.l < q.r && q.l < p.r && p.t < q.b && q.t < p.b;
};

/** CSS px per board px at a window size: Phaser FIT of the base canvas into the window, times the board zoom (`fitBoard`). */
function cssPerBoardPx(winW: number, winH: number): number {
  const base = baseSizeFor(winW, winH);
  const fit = Math.min(winW / base.width, winH / base.height);
  const zoom = Math.min(base.width / BOARD.width, base.height / BOARD.height);
  return fit * zoom;
}

/** Tablet windows the app supports and QA measures (portrait and landscape), plus the common 4:3 tablets. */
const SUPPORTED_WINDOWS: ReadonlyArray<readonly [number, number]> = [
  [1280, 800],
  [800, 1280],
  [1180, 820],
  [820, 1180],
  [1024, 768],
  [768, 1024],
];

describe('home door geometry', () => {
  it('[AC-02] the door tap zone is at least 96 CSS px in both dimensions at every supported window size, 820x1180 included', () => {
    const h = doorHitRect();
    for (const [w, hh] of SUPPORTED_WINDOWS) {
      const k = cssPerBoardPx(w, hh);
      expect(Math.min(h.w, h.h) * k, `${w}x${hh}`).toBeGreaterThanOrEqual(96);
    }
    // The QA measurement that failed: 820x1180 -> 0.576 css px per board px.
    expect(cssPerBoardPx(820, 1180)).toBeCloseTo(0.576, 2);
  });

  it('[AC-02] the drawn door has its doorstep at (1200,545) at scale 0.7', () => {
    expect(HOME_DOOR).toMatchObject({ x: 1200, y: 545, scale: 0.7 });
    const d = doorRect();
    expect(d.x).toBeCloseTo(1200);
    expect(d.y).toBeCloseTo(435.1);
    expect(d.w).toBeCloseTo(154);
    expect(d.h).toBeCloseTo(224);
    expect(HOME_DOOR_ART_IDS).toEqual(['prop-door-games', 'prop-door-games-open']);
    expect(DOOR_OPEN_HOLD_MS).toBe(350);
  });

  it('[AC-02] the tap zone is at least 96 CSS px at the portrait board scale and covers the drawn door below y 352', () => {
    const h = doorHitRect();
    expect(h.w * 0.625).toBeGreaterThanOrEqual(96);
    expect(h.h * 0.625).toBeGreaterThanOrEqual(96);
    const he = edges(h);
    const de = edges(doorRect());
    // Every pixel of the drawn door at or below y 352 is tappable; the zone only grows leftwards, never above y 352, never past the drawn bottom.
    expect(he.l).toBeLessThanOrEqual(de.l + 1e-6);
    expect(he.r).toBeCloseTo(de.r);
    expect(he.t).toBeCloseTo(352);
    expect(he.b).toBeCloseTo(de.b);
    expect(h.w).toBeCloseTo(192);
    expect(h.x).toBeCloseTo(1181);
    expect(h.y).toBeCloseTo(449.55);
    expect(h.h).toBeCloseTo(195.1);
  });

  it('[AC-02] the tap zone overlaps no world hit, the heart panel or the back button, and is inside the board', () => {
    const h = doorHitRect();
    for (const w of WORLDS) expect(intersects(h, w.hit), w.id).toBe(false);
    expect(intersects(h, { x: 640, y: 700 + 200, w: 520, h: 400 })).toBe(false);
    expect(intersects(h, { x: 70, y: 70, w: 96, h: 96 })).toBe(false);
    const e = edges(h);
    expect(e.l).toBeGreaterThanOrEqual(0);
    expect(e.t).toBeGreaterThanOrEqual(0);
    expect(e.r).toBeLessThanOrEqual(1280);
    expect(e.b).toBeLessThanOrEqual(800);
  });
});

describe('home door state', () => {
  it('[AC-03] starts closed, opens once', () => {
    const s = new HomeDoorState();
    expect(s.state).toBe('closed');
    expect(s.texture()).toBe('prop-door-games');
    expect(s.open()).toBe(true);
    expect(s.state).toBe('open');
    expect(s.texture()).toBe('prop-door-games-open');
    expect(s.open()).toBe(false);
  });

  it('[AC-03] the tap counts only on a ready map and not while opening', () => {
    const base = { alive: true, ready: true, phase: 'map' as const, opening: false };
    expect(doorTapAllowed(base)).toBe(true);
    for (const phase of ['hub', 'intro', 'entry', 'walking'] as const) expect(doorTapAllowed({ ...base, phase })).toBe(false);
    expect(doorTapAllowed({ ...base, opening: true })).toBe(false);
    expect(doorTapAllowed({ ...base, ready: false })).toBe(false);
  });

  it('[AC-04] no unlock gate: the guard takes no progress or level input', () => {
    expect(doorTapAllowed.length).toBe(1);
  });
});

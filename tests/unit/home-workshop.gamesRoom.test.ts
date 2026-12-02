// @vitest-environment jsdom
// docs/specs/home-workshop.md: games room backdrop framing (AC-05) and the way back to the workshop (AC-07).
import { describe, expect, it, vi } from 'vitest';
import { coverRect, GAMES_ROOM_BG } from '../../src/worlds/gamesRoomBackdrop';
import { renderMapChrome, type MapChromeOptions } from '../../src/ui/hud';

function opts(extra: Partial<MapChromeOptions> = {}): MapChromeOptions {
  const canvas = document.createElement('canvas');
  document.body.appendChild(canvas);
  return { title: 'map', balanceSec: 0, onParent: vi.fn(), pins: [], canvas, gameWidth: 1280, gameHeight: 800, ...extra };
}

describe('games room backdrop', () => {
  it('[AC-05] the backdrop is bg-games-room, 1280x800', () => {
    expect(GAMES_ROOM_BG).toEqual({ id: 'bg-games-room', w: 1280, h: 800 });
  });
  it('[AC-05] 1280x800 view: scale 1, no crop', () => {
    const r = coverRect(1280, 800);
    expect(r.scale).toBe(1);
    expect(r.x).toBe(0);
    expect(r.y).toBe(0);
    expect(r.visible).toEqual({ x0: 0, x1: 1280, y0: 0, y1: 800 });
  });
  it('[AC-05] portrait 800x1280 view: scale 1.6, centre 500px column visible', () => {
    const r = coverRect(800, 1280);
    expect(r.scale).toBeCloseTo(1.6);
    expect(r.visible.x0).toBeCloseTo(390);
    expect(r.visible.x1).toBeCloseTo(890);
    expect(r.visible.y0).toBe(0);
    expect(r.visible.y1).toBe(800);
  });
  it('[AC-05] square 1000x1000 view: no letterbox', () => {
    const r = coverRect(1000, 1000);
    expect(r.scale * 800).toBeGreaterThanOrEqual(1000);
    expect(r.scale * 1280).toBeGreaterThanOrEqual(1000);
    expect(r.visible.x0).toBeGreaterThanOrEqual(0);
    expect(r.visible.x1).toBeLessThanOrEqual(1280);
    expect(r.visible.y0).toBeGreaterThanOrEqual(0);
    expect(r.visible.y1).toBeLessThanOrEqual(800);
  });
});

describe('games room chrome', () => {
  it('[AC-07] without onSwitchProfile there is no switch-profile pill', () => {
    const root = document.createElement('div');
    renderMapChrome(root, opts());
    expect(root.querySelector('[data-testid="switch-profile-btn"]')).toBeNull();
  });
  it('[AC-07] the egg button goes back to the workshop and is labelled so', () => {
    const root = document.createElement('div');
    const onMysteryEgg = vi.fn();
    renderMapChrome(root, opts({ onMysteryEgg }));
    const btn = root.querySelector<HTMLButtonElement>('[data-testid="mystery-egg-btn"]')!;
    expect(btn.getAttribute('aria-label')).toBe('חזרה לסדנה של ביפ');
    btn.click();
    expect(onMysteryEgg).toHaveBeenCalledOnce();
  });
});

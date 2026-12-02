// Workshop in-level HUD size (docs/specs/workshop-features.md AC-19; lead decision 2026-12-02 on Maor's tablet note "the helper
// buttons are too big"): the home/exit button draws a ~58 CSS px disc and keeps an invisible hit of at least 72 CSS px, at every
// supported viewport, from the live board scale. The flip handle keeps its 48 CSS px layout. The home-screen chrome kit is separate.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boardFitScale, buttonBox, clampCenteredBox, HOME_BUTTON, HOME_BUTTON_CENTER, HUD_DISC_CSS, HUD_HIT_CSS, HUD_VIEWPORTS, hudButtonSize, hudHomePlacement, PLAY_BUTTON, ROBOT_POS, workshopBoardScale, BIP_HIT_BOUNDS, BOARD_BOX, clampCenteredBoxIn } from '../../src/games/mysteryEgg/workshop/l20Hud';
import { PACK_KEEP_OUTS } from '../../src/games/mysteryEgg/workshop/packLayout';
import { HANDLE_ART_CSS, HANDLE_MIN_CSS, handleLayout } from '../../src/games/mysteryEgg/workshop/freePlacement/rotateLayout';
import { minControlHitWorld } from '../../src/games/mysteryEgg/workshop/engine/placement/touch';

const VIEWPORTS = [...HUD_VIEWPORTS];
const TABLET = { width: 1180, height: 820 };

describe('workshop-features HUD: a smaller visible disc, a big invisible hit', () => {
  it('[AC-19] the board fit scale is the letterbox rule (the smaller of the two axis ratios of the 1280x800 board)', () => {
    expect(boardFitScale({ width: 1280, height: 800 })).toBe(1);
    expect(boardFitScale(TABLET)).toBeCloseTo(Math.min(1180 / 1280, 820 / 800), 10);
    expect(boardFitScale({ width: 820, height: 1180 })).toBeCloseTo(820 / 1280, 10);
  });

  it('[AC-19] workshopBoardScale matches the live portrait letterbox (game 800x1280 FIT, board zoom 0.625)', () => {
    expect(workshopBoardScale({ width: 1280, height: 800 })).toBe(1);
    expect(workshopBoardScale({ width: 1180, height: 820 })).toBeCloseTo(1180 / 1280, 10);
    expect(workshopBoardScale({ width: 820, height: 1180 })).toBeCloseTo(Math.min(820 / 800, 1180 / 1280) * (800 / 1280), 10);
    expect(workshopBoardScale({ width: 768, height: 1024 })).toBeCloseTo(0.5, 10);
    expect(workshopBoardScale({ width: 800, height: 1280 })).toBeCloseTo(0.625, 10);
  });

  it('[AC-19] at the 1180x820 tablet the home disc is 56-60 CSS px and its hit at least 72 CSS px (the old button was 96 board px = 88.5 CSS)', () => {
    const s = boardFitScale(TABLET);
    const size = hudButtonSize(s);
    expect(size.disc * s).toBeGreaterThanOrEqual(56);
    expect(size.disc * s).toBeLessThanOrEqual(60);
    expect(size.hit * s).toBeGreaterThanOrEqual(72);
    expect(size.hit).toBeGreaterThan(size.disc);
    expect(HUD_DISC_CSS).toBeGreaterThanOrEqual(56);
    expect(HUD_DISC_CSS).toBeLessThanOrEqual(60);
    expect(HUD_HIT_CSS).toBeGreaterThanOrEqual(72);
  });

  it('[AC-19] the same CSS sizes hold at every supported viewport, including 768x1024, using the live workshop board scale', () => {
    for (const v of VIEWPORTS) {
      const s = workshopBoardScale(v);
      const size = hudButtonSize(s);
      expect(size.disc * s, JSON.stringify(v)).toBeCloseTo(HUD_DISC_CSS, 5);
      expect(size.hit * s, JSON.stringify(v)).toBeGreaterThanOrEqual(HUD_HIT_CSS);
      expect(size.hit * s, JSON.stringify(v)).toBeLessThan(HUD_HIT_CSS + 2);
    }
  });

  it('[AC-19] clamp math: a centred hit that would run off the board is nudged fully inside; a 72 CSS px home hit at 768x1024 stays on screen', () => {
    expect(clampCenteredBox(1218, 68, 73, 73)).toEqual({ x: 1218, y: 68 });
    const s = workshopBoardScale({ width: 768, height: 1024 });
    expect(s).toBeCloseTo(0.5, 10);
    const place = hudHomePlacement(s);
    expect(place.hit * s).toBeGreaterThanOrEqual(72);
    expect(place.x - place.hit / 2).toBeGreaterThanOrEqual(0);
    expect(place.x + place.hit / 2).toBeLessThanOrEqual(1280);
    expect(place.y - place.hit / 2).toBeGreaterThanOrEqual(0);
    expect(place.y + place.hit / 2).toBeLessThanOrEqual(800);
    // The unclamped centre (1218, 68) would overflow the right by 5.25 CSS px and the top by 2.25 CSS px at this scale.
    expect(place.x).toBeLessThan(HOME_BUTTON_CENTER.x);
    expect(place.y).toBeGreaterThan(HOME_BUTTON_CENTER.y);
    const onScreenW = Math.min(1280, place.x + place.hit / 2) - Math.max(0, place.x - place.hit / 2);
    expect(onScreenW * s).toBeGreaterThanOrEqual(72);
  });

  it('[AC-19] the home spot covers the largest hit (the smallest board scale), so the pack keep-out keeps parts out from under it', () => {
    const largest = Math.max(...VIEWPORTS.map((v) => hudButtonSize(workshopBoardScale(v)).hit));
    expect(HOME_BUTTON.w).toBe(largest);
    expect(HOME_BUTTON.h).toBe(largest);
    const box = buttonBox(HOME_BUTTON);
    expect(box.x0).toBeGreaterThanOrEqual(0);
    expect(box.x1).toBeLessThanOrEqual(1280);
    expect(box.y0).toBeGreaterThanOrEqual(0);
    expect(box.y1).toBeLessThanOrEqual(800);
    const keepOut = PACK_KEEP_OUTS[0];
    expect(keepOut.at).toEqual({ x: HOME_BUTTON.x, y: HOME_BUTTON.y });
    expect(keepOut.shape.kind).toBe('poly');
    const pts = keepOut.shape.kind === 'poly' ? keepOut.shape.points : [];
    expect(Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x))).toBe(largest);
    expect(Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y))).toBe(largest);
  });

  it('[AC-19] the flip/rotate handle hit is at least 72 CSS px and the drawn disc stays 48 CSS px, clamped on the board', () => {
    const s = workshopBoardScale(TABLET);
    const layout = handleLayout({ rotation: { mode: 'flip' }, placed: true, box: { minX: 100, minY: 100, maxX: 340, maxY: 240 }, cssPerBoard: s });
    expect(HANDLE_MIN_CSS).toBe(72);
    expect(HANDLE_ART_CSS).toBe(48);
    expect(layout).not.toBeNull();
    expect(layout!.w * s).toBeGreaterThanOrEqual(72);
    expect(layout!.h * s).toBeGreaterThanOrEqual(72);
    expect(layout!.art * s).toBeGreaterThanOrEqual(48);
    expect(layout!.art * s).toBeLessThan(50);
    expect(layout!.x - layout!.w / 2).toBeGreaterThanOrEqual(0);
    expect(layout!.x + layout!.w / 2).toBeLessThanOrEqual(1280);
    for (const v of VIEWPORTS) {
      const vs = workshopBoardScale(v);
      const h = handleLayout({ rotation: { mode: 'angles', snapAngles: [0, 90] }, placed: true, box: { minX: 1200, minY: 2, maxX: 1275, maxY: 40 }, cssPerBoard: vs })!;
      expect(h.w * vs, JSON.stringify(v)).toBeGreaterThanOrEqual(72);
      expect(h.x - h.w / 2).toBeGreaterThanOrEqual(0);
      expect(h.y - h.h / 2).toBeGreaterThanOrEqual(0);
      expect(h.x + h.w / 2).toBeLessThanOrEqual(1280);
      expect(h.y + h.h / 2).toBeLessThanOrEqual(800);
    }
  });

  it('[AC-19] every in-level Workshop scene sizes its home button through hudButtonSize (no 96 px MIN_TAP floor)', () => {
    const base = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop/WorkshopScene.ts'), 'utf8');
    expect(base).toMatch(/hudHomePlacement\(/);
    expect(base).toMatch(/makeButton\(this, hud\.x, hud\.y, [^)]*drawHomeIcon, \(\) => this\.goBack\(\), 0\)/);
    // L1 uses the shared spot (no 96 x 96 copy of its own).
    const l1 = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/MysteryEggBuildScene.ts'), 'utf8');
    expect(l1).not.toMatch(/HOME_POS = \{[^}]*w: 96/);
    expect(l1).toMatch(/home: HOME_BUTTON/);
  });

  it('[AC-19] minControlHitWorld is at least 72 CSS px at every supported viewport', () => {
    for (const v of VIEWPORTS) {
      const s = workshopBoardScale(v);
      const world = minControlHitWorld(s);
      expect(world * s, JSON.stringify(v)).toBeGreaterThanOrEqual(72);
    }
  });

  it('[AC-19] Play and Bip hits are clamped on the board while their art stays at the nominal spot (only the invisible hit moves)', () => {
    const small = minControlHitWorld(0.5);
    const playHit = clampCenteredBoxIn(PLAY_BUTTON.x, PLAY_BUTTON.y, Math.max(PLAY_BUTTON.w, small), Math.max(PLAY_BUTTON.h, small), BOARD_BOX);
    expect(playHit.y).toBe(800 - small / 2);
    expect(playHit.y).not.toBe(PLAY_BUTTON.y); // the hit moved up; the art is not moved by it (see the source test below)
    const bipHit = clampCenteredBoxIn(ROBOT_POS.x, ROBOT_POS.y, small, small, BIP_HIT_BOUNDS);
    expect(bipHit.y).toBe(800 - small / 2);
    expect(bipHit.x + small / 2).toBeLessThanOrEqual(BIP_HIT_BOUNDS.x1);
    // At scale 1 the nominal spot already fits: no nudge at all.
    const full = minControlHitWorld(1);
    expect(clampCenteredBoxIn(PLAY_BUTTON.x, PLAY_BUTTON.y, Math.max(PLAY_BUTTON.w, full), Math.max(PLAY_BUTTON.h, full), BOARD_BOX)).toEqual({ x: PLAY_BUTTON.x, y: PLAY_BUTTON.y });
    // The two grown hits at the smallest scale stay on the board and do not overlap each other.
    expect(playHit.x + Math.max(PLAY_BUTTON.w, small) / 2).toBeLessThanOrEqual(bipHit.x - small / 2);
  });

  it('[AC-19] the invisible hits are fitted without moving the art: Bip, Play and Continue go through the hit offset, never container.setPosition', () => {
    const base = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop/WorkshopScene.ts'), 'utf8');
    const fitRobot = base.slice(base.indexOf('protected fitRobotHit'), base.indexOf('/** Bip\'s tap rectangle in page px'));
    expect(fitRobot).toMatch(/clampCenteredBoxIn\(robot\.x, robot\.y,/);
    expect(fitRobot).toMatch(/robotHitBounds \?\? BOARD_BOX/);
    expect(fitRobot).not.toMatch(/robotView\.setPosition/);
    expect(base).toMatch(/b\.fitHit\(minWorld, BOARD_BOX\)/);
    expect(base).toMatch(/b\.container\.x \+ b\.hitOffsetX, b\.container\.y \+ b\.hitOffsetY/);
    expect(base).toMatch(/v\.x \+ this\.robotHitOffset\.x, v\.y \+ this\.robotHitOffset\.y/);
    const fitControls = base.slice(base.indexOf('private fitControlButtons'), base.indexOf('/** The in-level home button'));
    expect(fitControls).not.toMatch(/setPosition/);
    for (const f of ['WorkshopPackScene.ts', 'WorkshopL20Scene.ts', 'MysteryEggBuildScene.ts']) {
      const src = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg', f.startsWith('Mystery') ? f : `workshop/${f}`), 'utf8');
      expect(src, f).toMatch(/registerControl\('continueBtn', btn\)/);
      expect(src, f).not.toMatch(/buttons\.set\('continueBtn'/);
    }
  });

  it('[AC-19] Play yields to a part under its grown hit (build phase, nothing held), like Bip: the part is picked up and Play stays silent', () => {
    const base = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop/WorkshopScene.ts'), 'utf8');
    expect(base).toMatch(/this\.playBtn\.setTapGuard\(\(pointer\) => this\.pressYieldsToPart\(pointer\)\)/);
    const yields = base.slice(base.indexOf('protected pressYieldsToPart'), base.indexOf('/** The part under a press'));
    expect(yields).toContain("robotTapYieldsToPart(id, this.phase === 'build' && !this.dragging)");
    expect(yields).toContain('this.onPartDown(part, pointer)');
    const ui = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/ui.ts'), 'utf8');
    expect(ui).toMatch(/if \(guard\?\.\(pointer\)\) return;/);
    // L1 picks parts by its grab pads, so it hands the press to the pad pick the same way Bip does.
    const l1 = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/MysteryEggBuildScene.ts'), 'utf8');
    const l1Yields = l1.slice(l1.indexOf('protected pressYieldsToPart'), l1.indexOf('private onPointerDown'));
    expect(l1Yields).toContain('this.partUnder(pointer)');
    expect(l1Yields).toContain('this.startDrag(part, this.worldPoint(pointer))');
  });
});

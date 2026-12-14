// Workshop in-level HUD size (docs/specs/workshop-features.md AC-19; the owner dropped the 72 CSS px hit rule on 2026-12-03):
// the home/exit button draws a ~58 CSS px disc whose hit matches the disc, at every supported viewport, from the live board
// scale. The flip handle's hit matches its 48 CSS px disc. The home-screen chrome kit is separate. Hits stay clamped on the board.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boardFitScale, buttonBox, clampCenteredBox, HOME_BUTTON, playButtonPlacement, ROBOT_BOX, TRAY_PANEL, HUD_DISC_CSS, HUD_HIT_CSS, HUD_VIEWPORTS, hudButtonSize, hudHomePlacement, PLAY_BOX, PLAY_BUTTON, ROBOT_POS, workshopBoardScale, BIP_HIT_BOUNDS, BOARD_BOX, clampCenteredBoxIn } from '../../src/games/mysteryEgg/workshop/hud';
import { PACK_KEEP_OUTS } from '../../src/games/mysteryEgg/workshop/packLayout';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { clearSleeperX, levelSceneConfig, machineBoxes, SLEEPER_FREE_MAX_X, SLEEPER_MIN_H, sleeperBox, sleeperKeepOuts, sleeperPose } from '../../src/games/mysteryEgg/workshop/levelScene';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import type { Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { HANDLE_ART_CSS, HANDLE_MIN_CSS, handleLayout } from '../../src/games/mysteryEgg/workshop/freePlacement/rotateLayout';
import { minControlHitWorld } from '../../src/games/mysteryEgg/workshop/engine/placement/touch';
import { rectShape } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { checkPlacement } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';
import { freeLegalityContext } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import type { LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';

const VIEWPORTS = [...HUD_VIEWPORTS];
const TABLET = { width: 1180, height: 820 };

describe('workshop-features HUD: the visible disc, a matching hit, clamped on the board', () => {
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

  it('[AC-19] at the 1180x820 tablet the home disc is 56-60 CSS px and its hit matches the disc (the owner dropped the 72 CSS px rule)', () => {
    const s = boardFitScale(TABLET);
    const size = hudButtonSize(s);
    expect(size.disc * s).toBeGreaterThanOrEqual(56);
    expect(size.disc * s).toBeLessThanOrEqual(60);
    expect(size.hit).toBe(size.disc);
    expect(HUD_DISC_CSS).toBeGreaterThanOrEqual(56);
    expect(HUD_DISC_CSS).toBeLessThanOrEqual(60);
    expect(HUD_HIT_CSS).toBe(HUD_DISC_CSS);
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

  it('[AC-19] clamp math: a centred hit that would run off the board is nudged fully inside; the home hit at 768x1024 stays on screen', () => {
    expect(clampCenteredBox(1218, 68, 73, 73)).toEqual({ x: 1218, y: 68 });
    // A hit large enough to overflow the top-right corner is nudged in (the live 58 CSS px disc already fits at 768x1024).
    const overflow = clampCenteredBox(1218, 68, 160, 160);
    expect(overflow.x + 80).toBeLessThanOrEqual(1280);
    expect(overflow.y - 80).toBeGreaterThanOrEqual(0);
    expect(overflow.x).toBeLessThan(1218);
    expect(overflow.y).toBeGreaterThan(68);
    const s = workshopBoardScale({ width: 768, height: 1024 });
    expect(s).toBeCloseTo(0.5, 10);
    const place = hudHomePlacement(s);
    expect(place.hit * s).toBeCloseTo(HUD_HIT_CSS, 5);
    expect(place.x - place.hit / 2).toBeGreaterThanOrEqual(0);
    expect(place.x + place.hit / 2).toBeLessThanOrEqual(1280);
    expect(place.y - place.hit / 2).toBeGreaterThanOrEqual(0);
    expect(place.y + place.hit / 2).toBeLessThanOrEqual(800);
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

  it('[AC-19] the flip/rotate handle hit matches the 48 CSS px drawn disc and is clamped on the board', () => {
    const s = workshopBoardScale(TABLET);
    const layout = handleLayout({ rotation: { mode: 'flip' }, placed: true, box: { minX: 100, minY: 100, maxX: 340, maxY: 240 }, cssPerBoard: s });
    expect(HANDLE_MIN_CSS).toBe(HANDLE_ART_CSS);
    expect(HANDLE_ART_CSS).toBe(48);
    expect(layout).not.toBeNull();
    expect(layout!.w * s).toBeGreaterThanOrEqual(48);
    expect(layout!.h * s).toBeGreaterThanOrEqual(48);
    expect(layout!.art * s).toBeGreaterThanOrEqual(48);
    expect(layout!.art * s).toBeLessThan(50);
    expect(Math.abs(layout!.w - layout!.art)).toBeLessThan(2);
    expect(layout!.x - layout!.w / 2).toBeGreaterThanOrEqual(0);
    expect(layout!.x + layout!.w / 2).toBeLessThanOrEqual(1280);
    for (const v of VIEWPORTS) {
      const vs = workshopBoardScale(v);
      const h = handleLayout({ rotation: { mode: 'angles', snapAngles: [0, 90] }, placed: true, box: { minX: 1200, minY: 2, maxX: 1275, maxY: 40 }, cssPerBoard: vs })!;
      expect(h.w * vs, JSON.stringify(v)).toBeGreaterThanOrEqual(48);
      expect(h.x - h.w / 2).toBeGreaterThanOrEqual(0);
      expect(h.y - h.h / 2).toBeGreaterThanOrEqual(0);
      expect(h.x + h.w / 2).toBeLessThanOrEqual(1280);
      expect(h.y + h.h / 2).toBeLessThanOrEqual(800);
    }
  });

  it('[AC-19] every in-level Workshop scene sizes its home button through hudButtonSize (no 96 px MIN_TAP floor)', () => {
    const base = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop/WorkshopScene.ts'), 'utf8');
    expect(base).toMatch(/hudHomePlacement\(/);
    expect(base).toMatch(/makeButton\(this, hud\.x, hud\.y, [^)]*BUTTON.home, \(\) => this\.goBack\(\), 0\)/);
    // Every level scene uses the shared spot (no 96 x 96 copy of its own).
    const levels = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop/packLayout.ts'), 'utf8');
    expect(levels).toMatch(/home: HOME_BUTTON/);
  });

  it('[AC-19] minControlHitWorld is the 48 CSS px floor at every supported viewport (the owner dropped the 72 CSS px rule)', () => {
    for (const v of VIEWPORTS) {
      const s = workshopBoardScale(v);
      const world = minControlHitWorld(s);
      expect(world * s, JSON.stringify(v)).toBeGreaterThanOrEqual(48);
      expect(world * s, JSON.stringify(v)).toBeLessThan(50);
    }
  });

  it('[AC-19] Play and Bip hits are clamped on the board while their art stays at the nominal spot (only the invisible hit moves)', () => {
    const small = minControlHitWorld(0.5);
    // At the 48 CSS px floor the live Play / Bip hits already fit at their nominal spots (the old 72 CSS px floor overflowed and was nudged).
    const playHit = clampCenteredBoxIn(PLAY_BUTTON.x, PLAY_BUTTON.y, Math.max(PLAY_BUTTON.w, small), Math.max(PLAY_BUTTON.h, small), BOARD_BOX);
    expect(playHit).toEqual({ x: PLAY_BUTTON.x, y: PLAY_BUTTON.y });
    const bipHit = clampCenteredBoxIn(ROBOT_POS.x, ROBOT_POS.y, small, small, BIP_HIT_BOUNDS);
    expect(bipHit.x + small / 2).toBeLessThanOrEqual(BIP_HIT_BOUNDS.x1);
    expect(bipHit.y + small / 2).toBeLessThanOrEqual(800);
    // A hit large enough to overflow is still nudged; the art is not moved by it (see the source test below).
    const oversized = clampCenteredBoxIn(PLAY_BUTTON.x, PLAY_BUTTON.y, PLAY_BUTTON.w, 200, BOARD_BOX);
    expect(oversized.y).toBe(800 - 100);
    expect(oversized.y).not.toBe(PLAY_BUTTON.y);
    const full = minControlHitWorld(1);
    expect(clampCenteredBoxIn(PLAY_BUTTON.x, PLAY_BUTTON.y, Math.max(PLAY_BUTTON.w, full), Math.max(PLAY_BUTTON.h, full), BOARD_BOX)).toEqual({ x: PLAY_BUTTON.x, y: PLAY_BUTTON.y });
    expect(playHit.x + Math.max(PLAY_BUTTON.w, small) / 2).toBeLessThanOrEqual(bipHit.x - small / 2);
  });

  // landscape-1280x800, fold-inner-832, fold-inner-1024, fold-cover-landscape (the cover portrait only shows the rotate cover).
  const DEVICES = [{ width: 1280, height: 800 }, { width: 832, height: 750 }, { width: 1024, height: 923 }, { width: 915, height: 412 }];

  it('[AC-19] Play is in one spot on every level and fixed device, never covers the sleeper, and stays between the board edge, the tray and Bip', () => {
    for (const vp of DEVICES) {
      const p = playButtonPlacement(workshopBoardScale(vp));
      const device = `${String(vp.width)}x${String(vp.height)}`;
      // One spot: the same centre and bottom edge on every device (the cover screen only draws it taller, for the CSS floor).
      expect(p.x, device).toBe(PLAY_BUTTON.x);
      expect(p.y + p.h / 2, device).toBe(BOARD_BOX.y1);
      const play = buttonBox(p);
      expect(play.x0 >= PLAY_BOX.x0 && play.x1 <= PLAY_BOX.x1 && play.y0 >= PLAY_BOX.y0, `${device}: Play outside PLAY_BOX`).toBe(true);
      expect(play.x0 >= TRAY_PANEL.x1 && play.x1 <= ROBOT_BOX.x0, `${device}: Play over the tray or Bip`).toBe(true);
      for (const def of Object.values(LEVELS)) {
        const box = sleeperBox(def);
        const where = `L${String(def.id)} at ${device}`;
        expect(box.x0 < play.x1 && box.x1 > play.x0 && box.y0 < play.y1 && box.y1 > play.y0, `${where}: Play covers the sleeper`).toBe(false);
        // The sleeper itself: big enough to see at every device, inside the board, standing on the floor above the tray, clear of Bip.
        expect(box.y1 - box.y0, `${where}: sleeper too small`).toBeGreaterThanOrEqual(SLEEPER_MIN_H);
        expect(box.x0, `${where}: sleeper left of the board`).toBeGreaterThanOrEqual(0);
        expect(box.x1, `${where}: sleeper right of the board`).toBeLessThanOrEqual(1280);
        expect(box.y1, `${where}: sleeper over the tray`).toBeLessThanOrEqual(TRAY_PANEL.y0);
        expect(box.y1, `${where}: sleeper floats above the floor line`).toBeGreaterThanOrEqual(TRAY_PANEL.y0 - 8);
        expect(box.x1 <= ROBOT_BOX.x0 || box.y1 <= ROBOT_BOX.y0, `${where}: sleeper over Bip`).toBe(true);
        expect(sleeperPose(def).scale, where).toBeGreaterThan(0);
      }
    }
    // The scenes ask for Play by scale alone: nothing level-specific can move it.
    for (const f of ['WorkshopScene.ts', 'WorkshopFinishedScene.ts']) {
      const src = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop', f), 'utf8');
      expect(src.match(/playButtonPlacement\([^;]*/g)?.every((c) => /^playButtonPlacement\((this\.touchScale|s)\)$/.test(c)), f).toBe(true);
    }
  });

  /**
   * Every placement a child can make on `def`: nothing, each official solution, and each part a socket accepts on its own with a variant
   * that part has (a plank takes the socket's snap angles, any other part its tray item's variants). No placement here may fail to build.
   */
  function legitimatePlacements(def: LevelDef): Placement[] {
    const placements: Placement[] = [{}, ...def.solutions];
    for (const socket of def.placement.sockets) {
      for (const part of socket.accepts) {
        const variants = part === 'plank' && socket.snapAngles?.length ? socket.snapAngles : (def.tray.find((t) => t.part === part)?.variants ?? [undefined]);
        for (const variant of variants) placements.push({ [socket.id]: { part, variant } });
      }
    }
    return placements;
  }

  /** The engine's bodies of `placement`, each with its bounds; throws (naming the level and the placement) when the world does not build. */
  function bodiesOf(def: LevelDef, placement: Placement): Array<{ label: string; bounds: { min: { x: number; y: number }; max: { x: number; y: number } } }> {
    const M = MatterModule as unknown as WorkshopMatter;
    let world: WorkshopWorld | null = null;
    try {
      world = new WorkshopWorld(M, def, placement, { jitter: 0 });
      return M.Composite.allBodies(world.engine.world).map((b) => b as unknown as { label: string; bounds: { min: { x: number; y: number }; max: { x: number; y: number } } });
    } catch (error) {
      throw new Error(`L${String(def.id)} ${JSON.stringify(placement)}: the placement does not build: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      world?.destroy();
    }
  }

  it('[AC-19] a sleeper moved out of Play\'s way stands clear of the level\'s walls, rails and parts (the engine\'s bodies, every legitimate placement builds and is checked)', () => {
    let moved = 0;
    for (const def of Object.values(LEVELS)) {
      const { x } = sleeperPose(def);
      const box = sleeperBox(def);
      // Only a sleeper whose config spot reaches into Play's box is moved; the others keep their painted spot.
      if (levelSceneConfig(def).sleeper.x + (box.x1 - box.x0) / 2 <= PLAY_BOX.x0) continue;
      expect(x, `L${String(def.id)}`).toBeLessThan(levelSceneConfig(def).sleeper.x);
      moved++;
      for (const placement of legitimatePlacements(def)) {
        for (const { bounds, label } of bodiesOf(def, placement)) {
          if (bounds.min.y >= box.y1 - 1) continue; // the floor
          const hit = box.x0 < bounds.max.x && box.x1 > bounds.min.x && box.y0 < bounds.max.y && box.y1 > bounds.min.y;
          expect(hit, `L${String(def.id)} ${JSON.stringify(placement)}: sleeper in front of ${label} (x ${String(bounds.min.x)}-${String(bounds.max.x)})`).toBe(false);
        }
      }
    }
    expect(moved, 'the dog levels reach Play and must have moved').toBeGreaterThan(0);
  });

  it('[AC-19] the engine-body check fails (never skips) on a placement that does not build', () => {
    const def = LEVELS[4];
    // A ramp has no plank snap angle: the world throws, and the helper reports it instead of moving on.
    expect(() => bodiesOf(def, { P1: { part: 'ramp', variant: '90' } })).toThrow(/L4 .*the placement does not build/);
    expect(() => bodiesOf(def, { P1: { part: 'plank', variant: '90' } })).not.toThrow();
  });

  it('[AC-19] the sleeper fallback stays clear of the machine: a spot with no overlap when one exists, the least overlap when none', () => {
    const wall = (x0: number, x1: number) => ({ x0, y0: 0, x1, y1: 800 });
    // One wide box sits just left of the old "left of Play" spot: the sleeper (200 wide) must go left of the box, not stay beside Play.
    const boxes = [wall(500, 880), wall(100, 140)];
    const x = clearSleeperX(1000, 200, 180, boxes, 900);
    for (const b of boxes) expect(x - 100 >= b.x1 || x + 100 <= b.x0, `x ${String(x)} overlaps ${JSON.stringify(b)}`).toBe(true);
    expect(x).toBeGreaterThanOrEqual(100);
    // A gap between two boxes that is wide enough is taken (nearest to the preferred spot).
    expect(clearSleeperX(1000, 200, 180, [wall(0, 200), wall(700, 880)], 900)).toBe(596); // 700 - gap - 100: the 900 spot overlaps the right box
    expect(clearSleeperX(1000, 200, 180, [wall(0, 100), wall(300, 900)], 900)).toBeGreaterThanOrEqual(100);
    // No clear spot at all: the least-overlap candidate, not the blind spot next to Play (900 here overlaps the whole 200 px).
    const blocked = [wall(0, 1000)];
    expect(clearSleeperX(1000, 200, 180, blocked, 900)).toBeGreaterThanOrEqual(100);
    const partly = [wall(150, 400), wall(620, 1000)];
    const y = clearSleeperX(1000, 200, 180, partly, 900);
    const over = (cx: number): number => partly.reduce((n, b) => n + Math.max(0, Math.min(cx + 100, b.x1) - Math.max(cx - 100, b.x0)), 0);
    expect(over(y)).toBeLessThanOrEqual(over(900));
    expect(over(y)).toBe(0); // the gap 400..620 (220 px) fits the 200 px sleeper plus its margins
    // No clear spot, and the overlap differs between spots: the least-overlap candidate wins, not the blind spot next to Play.
    // The gaps (150 and 100 px) cannot fit the 200 px sleeper. The spot next to Play (900) overlaps 200 px; the chosen 204 overlaps 54 px.
    const narrow = [wall(0, 100), wall(250, 700), wall(800, 1000)];
    const nOver = (cx: number): number => narrow.reduce((n, b) => n + Math.max(0, Math.min(cx + 100, b.x1) - Math.max(cx - 100, b.x0)), 0);
    const z = clearSleeperX(1000, 200, 180, narrow, 900);
    expect(nOver(z)).toBeGreaterThan(0);
    expect(nOver(z)).toBeLessThan(nOver(900));
    expect(z).toBe(204);
    expect(nOver(z)).toBe(54);
    // Every shipped level has a clear spot, so a new level that leaves none (the fallback would overlap) fails here.
    for (const def of Object.values(LEVELS).filter((d) => d.placement.mode === 'sockets')) {
      const box = sleeperBox(def);
      const dh = box.y1 - box.y0;
      const inBand = machineBoxes(def).filter((b) => b.y1 > box.y1 - dh && b.y0 < box.y1);
      // The cats' art box meets the left wall's transparent margin (x 20-40) by design (#243 note); walls at x < 40 are not counted.
      const hit = inBand.filter((b) => b.x1 > 40 && box.x0 < b.x1 && box.x1 > b.x0);
      // L1 and L2: the moustache stands behind their pot (the basket at x 270-380) by design, as in the free-mode check below.
      if (def.id > 2) expect(hit, `L${String(def.id)}: the sleeper overlaps ${JSON.stringify(hit)}`).toEqual([]);
    }
  });

  it('[AC-19] free mode (AC-31 contract): the sleeper is pinned far left, clear of the machine, and a free part cannot be dropped on it', () => {
    const free = Object.values(LEVELS).filter((d) => d.placement.mode === 'free');
    expect(free.length).toBeGreaterThan(0);
    for (const def of free) {
      const box = sleeperBox(def);
      const where = `L${String(def.id)}`;
      // Pinned at x <= 200, except where that spot overlaps the machine (engine AC-38): L27-L29 stand right of the pulley post (x about 310 / 262), the post stays.
      if ([27, 28, 29].includes(def.id)) expect(sleeperPose(def).x, where).toBeGreaterThan(SLEEPER_FREE_MAX_X);
      else expect(sleeperPose(def).x, where).toBeLessThanOrEqual(SLEEPER_FREE_MAX_X);
      expect(box.x1 <= PLAY_BOX.x0, `${where}: pinned sleeper reaches Play`).toBe(true);
      expect(sleeperKeepOuts(def), where).toHaveLength(1);
      const hit = machineBoxes(def).filter((b) => b.x1 > 40 && b.y1 > box.y0 && b.y0 < box.y1 && box.x0 < b.x1 && box.x1 > b.x0);
      // L1 and L2: the moustache stands behind their pot (the basket at x 270-380): hand-painted, unchanged by this contract, and L1-L3 left free mode in PR #237.
      if (def.id > 2) expect(hit, `${where}: the pinned sleeper overlaps ${JSON.stringify(hit)}`).toEqual([]);
      // Any part (here a 150x40 plank, a 60x60 spring, the ramp's box) dropped with its centre on the sleeper is illegal; clear air next to it is not.
      const [keep] = sleeperKeepOuts(def);
      for (const [w, h] of [[150, 40], [60, 60], [200, 120]]) {
        const ctx = freeLegalityContext(def, rectShape(w, h), [], sleeperKeepOuts(def));
        expect(checkPlacement(ctx, { x: keep.at.x, y: keep.at.y }).ok, `${where}: ${String(w)}x${String(h)} on the sleeper`).toBe(false);
      }
    }
    // Sockets mode: a far-right config still goes through the Play / machine search, and nothing is added to the keep-outs.
    // Every level is free since PR #237: a sockets copy of L10 keeps the old search.
    const dog = { ...LEVELS[10], placement: { ...LEVELS[10].placement, mode: 'sockets' as const } } as LevelDef;
    expect(dog.placement.mode).toBe('sockets');
    expect(sleeperKeepOuts(dog)).toEqual([]);
    expect(sleeperPose(dog).x).toBeGreaterThan(SLEEPER_FREE_MAX_X);
    // A dog configured at x 980 in a free level is pinned to the left edge zone, never beside Play.
    const dogFree = { ...dog, placement: { ...dog.placement, mode: 'free' as const } } as LevelDef;
    expect(sleeperPose(dogFree).x).toBeLessThanOrEqual(SLEEPER_FREE_MAX_X);
  });

  it('[AC-19] the level scene draws, tweens and hands the reward from the sleeper pose (the same one that keeps out of Play), never the raw config scale', () => {
    const src = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop/WorkshopLevelScene.ts'), 'utf8');
    expect(src.match(/sleeperPose\(this\.def\)/g)?.length).toBe(3);
    expect(src).not.toMatch(/setScale\(this\.cfg\.sleeper/);
    expect(src).not.toMatch(/const s = this\.cfg\.sleeper/);
    expect(src).toMatch(/anchorOf\(manifest\[art\]\)/);
    expect(src).toMatch(/\.\.\.partViewArtIds\(this\.def\)/);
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
    for (const f of ['WorkshopLevelScene.ts']) {
      const src = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop', f), 'utf8');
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
  });
});

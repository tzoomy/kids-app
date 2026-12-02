// [AC-22] Tap Bip instead of the ear button (docs/specs/workshop-engine.md AC-22, decided by Maor 2026-12-01). Phaser cannot run in
// vitest, so the scenes are checked as source text (with mutation proofs that each scan can fail) and the pure parts directly.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hitSide, minHitWorld, robotHitSize } from '../../src/games/mysteryEgg/workshop/engine/placement/touch';
import { padsFor, pickPart, robotPressAction, robotTapYieldsToPart } from '../../src/games/mysteryEgg/workshop/freePlacement/grabPad';
import { ROBOT_TAP_LINE_ID } from '../../src/games/mysteryEgg/run';
import { l20Def } from '../../src/games/mysteryEgg/workshop/levels/l20';
import { VO_LINES } from '../../src/games/mysteryEgg/workshop/voice/voRegistry';

const SRC = path.resolve(__dirname, '../../src/games/mysteryEgg');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');
const SCENES = {
  workshop: read('workshop/WorkshopScene.ts'),
  l20: read('workshop/WorkshopL20Scene.ts'),
  l1: read('MysteryEggBuildScene.ts'),
};

/** Ear leftovers in a source text: the removed button key, icon, layout slot, constants and handler. */
const EAR_LEFTOVERS = [/\bearBtn\b/, /\bdrawEarIcon\b/, /\blayout\(\)\.ear\b|\bear:\s*(?:EAR_|ButtonSpot)/, /\bEAR_BUTTON\b/, /\bEAR_POS\b/, /(?<!voice\.)\bonEar\s*\(/, /\bEAR_LINE_ID\b/, /\{[^}]*\bear\b[^}]*\}\s*=\s*this\.layout\(\)/];
const earLeftovers = (src: string): string[] => EAR_LEFTOVERS.filter((re) => re.test(src)).map(String);

/** The text of `name(...) { ... }` (a class method), by brace matching from its first `{` after the signature. */
function methodBody(src: string, name: string): string {
  const at = src.search(new RegExp(`\\b${name}\\s*\\([^)]*\\)\\s*(?::\\s*[\\w<>\\[\\]| ]+)?\\s*\\{`));
  if (at < 0) return '';
  const open = src.indexOf('{', src.indexOf(')', at));
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  return '';
}

describe('[AC-22] no ear button is rendered', () => {
  it('[AC-22] neither the generic scene, the L20 scene, the L1 build scene, the L20 HUD layout nor the UI helpers keep an ear button', () => {
    for (const [name, src] of Object.entries(SCENES)) expect(earLeftovers(src), name).toEqual([]);
    expect(earLeftovers(read('workshop/l20Hud.ts')), 'l20Hud').toEqual([]);
    expect(earLeftovers(read('ui.ts')), 'ui').toEqual([]);
    expect(read('ui.ts')).not.toMatch(/drawEarIcon/);
    expect(earLeftovers(read('run.ts')), 'run').toEqual([]);
    expect(read('types.ts')).not.toMatch(/'earBtn'/);
    expect(read('types.ts')).toMatch(/\|\s*'robot'/);
    // The shared layout no longer has an `ear` slot.
    expect(SCENES.workshop).not.toMatch(/interface WorkshopLayout[^}]*\bear\b/);
  });

  it('[AC-22] mutation proof: the scan flags each removed piece when it comes back', () => {
    for (const bad of ["this.buttons.set('earBtn', b);", 'drawEarIcon', 'const { ear } = this.layout(); layout().ear', 'EAR_BUTTON', 'EAR_POS', 'private onEar(): void {', 'EAR_LINE_ID']) {
      expect(earLeftovers(`${SCENES.workshop}\n${bad}`), bad).not.toEqual([]);
    }
  });
});

describe('[AC-22] tapping Bip gives the goal hint', () => {
  it('[AC-22] the generic scene wires the robot view pointerdown to onRobotTap, and onRobotTap cuts the chain, bumps the epoch and plays def.vo.ear', () => {
    expect(SCENES.workshop).toMatch(/robotView\.on\('pointerdown',\s*\(pointer[^)]*\)\s*=>\s*this\.onRobotPress\(pointer\)\)/);
    expect(methodBody(SCENES.workshop, 'onRobotPress')).toContain('this.onRobotTap()');
    const body = methodBody(SCENES.workshop, 'onRobotTap');
    expect(body).toContain('this.voiceEpoch.bump()');
    expect(body).toContain('this.voice.onEar(this.def.vo.ear)');
    expect(body).toContain('this.cutIntro()');
    expect(body).toContain('this.wiggleRobot()');
    // Not a ladder step: the failed-run counter, the ladder pointer and the run token are untouched.
    for (const banned of ['failedRuns', 'hintRung', 'hintsGiven', 'runToken', 'planFailure']) expect(body, banned).not.toContain(banned);
  });

  it('[AC-22] the L1 build scene gets its robot wiring from the generic scene (P2 T6: it extends WorkshopScene, drawRobot wires pointerdown) and overrides onRobotPress / onRobotTap: it speaks ROBOT_TAP_LINE_ID (not a ladder step)', () => {
    expect(SCENES.l1).toMatch(/extends WorkshopScene</);
    expect(methodBody(SCENES.l1, 'onRobotPress')).toContain('this.onRobotTap()');
    const body = methodBody(SCENES.l1, 'onRobotTap');
    expect(body).toContain('this.speak(ROBOT_TAP_LINE_ID)');
    expect(body).toContain('this.wiggleRobot()');
    for (const banned of ['failedRuns', 'tracker', 'recordRun', 'hintActive']) expect(body, banned).not.toContain(banned);
  });

  it('[AC-22] mutation proof: the scans fail when the wiring or a body line is removed', () => {
    expect(SCENES.workshop.replace(/robotView\.on\('pointerdown'/, "robotView.on('pointerup'")).not.toMatch(/robotView\.on\('pointerdown',\s*\(pointer[^)]*\)\s*=>\s*this\.onRobotPress\(pointer\)\)/);
    expect(methodBody(SCENES.workshop, 'onRobotTap').replace('this.voiceEpoch.bump()', '')).not.toContain('this.voiceEpoch.bump()');
    expect(methodBody(`${SCENES.workshop}`.replace('protected onRobotTap', 'protected onOther'), 'onRobotTap')).toBe('');
  });

  it('[AC-22] a wiggle that is already running is not stacked (both scenes share the one guarded wiggleRobot of the generic scene; L1 inherits it)', () => {
    const body = methodBody(SCENES.workshop, 'wiggleRobot');
    expect(body).toContain('isPlaying()');
    expect(body).toMatch(/angle:\s*\{\s*from:\s*-5,\s*to:\s*5\s*\}/);
    expect(methodBody(SCENES.l1, 'wiggleRobot'), 'L1 has no second copy').toBe('');
    // Bip's placement tween uses the same guarded wiggle instead of its own tween.
    expect(methodBody(SCENES.workshop, 'bipPlace')).toContain('this.wiggleRobot()');
    expect(methodBody(SCENES.workshop, 'bipPlace')).not.toMatch(/targets:\s*this\.robotView/);
  });

  it('[AC-22] the line each level plays: L20 goal hint through def.vo.ear, L1 vo-he-robot-help-1; the hub scene is untouched', () => {
    expect(l20Def.vo.ear).toBe('l20-goal');
    expect(VO_LINES.find((e) => e.key === l20Def.vo.ear)).toMatchObject({ role: 'ear', lang: 'he', slots: { he: { assetId: 'vo-he-ws-l20-goal' } } });
    expect(ROBOT_TAP_LINE_ID).toBe('vo-he-robot-help-1');
    expect(read('MysteryEggScene.ts')).not.toMatch(/onRobotTap|ROBOT_TAP_LINE_ID/);
  });
});

describe('[AC-22] the robot tap target is at least 48 CSS px', () => {
  const ART = { w: 140, h: 180 };
  it('[AC-22] the hit size in the robot container local px grows the art to 48 CSS px at every board scale (landscape 1, portrait 0.625 / 0.576)', () => {
    for (const s of [1, 0.92, 0.625, 0.576, 0.35]) {
      const min = minHitWorld(s);
      for (const scale of [0.55, 1.2]) {
        const local = robotHitSize(ART.w, ART.h, scale, min);
        expect(Math.min(local.w, local.h) * scale * s, `scale ${scale} @${s}`).toBeGreaterThanOrEqual(48);
        // The art is never shrunk.
        expect(local.w).toBeGreaterThanOrEqual(ART.w);
        expect(local.h).toBeGreaterThanOrEqual(ART.h);
      }
    }
  });

  it('[AC-22] agrees with hitSide: a side already past the minimum is unchanged', () => {
    expect(robotHitSize(140, 180, 1.2, 40)).toEqual({ w: hitSide(140, 0, 40 / 1.2), h: hitSide(180, 0, 40 / 1.2) });
    expect(robotHitSize(140, 180, 1.2, 40)).toEqual({ w: 140, h: 180 });
    expect(Number.isFinite(robotHitSize(140, 180, 0, 78).w)).toBe(true);
  });

  it('[AC-22] refreshTouch re-fits the robot hit on every scale change', () => {
    expect(methodBody(SCENES.workshop, 'refreshTouch')).toContain('this.fitRobotHit()');
    expect(methodBody(SCENES.workshop, 'drawRobot')).toContain('this.fitRobotHit()');
    expect(SCENES.workshop).toMatch(/robotRect\(\)/);
  });
});

describe('[AC-22] a part under Bip wins the press (final review 2: a ramp dropped on Bip must stay grabbable)', () => {
  it('[AC-22] robotTapYieldsToPart: the tap yields only when a part would really be picked', () => {
    expect(robotTapYieldsToPart('ramp', true)).toBe(true);
    expect(robotTapYieldsToPart(null, true)).toBe(false);
    // Not pickable right now (intro, run, a drag already going): Bip answers as usual.
    expect(robotTapYieldsToPart('ramp', false)).toBe(false);
    expect(robotTapYieldsToPart(null, false)).toBe(false);
  });

  it('[AC-22] L1 geometry: a ramp lying inside Bip\'s rect is picked by a press on it, a press on Bip beside it picks nothing', () => {
    const BIP = { x: 1170, y: 660, w: 140 * 1.2, h: 180 * 1.2 };
    const ramp = { id: 'ramp', x: BIP.x - 30, y: BIP.y + 20, w: 240 * 0.95, h: 140 * 0.95 };
    const pads = padsFor([ramp], 0.8);
    expect(pickPart({ x: ramp.x, y: ramp.y }, pads)?.id).toBe('ramp');
    expect(pickPart({ x: BIP.x, y: BIP.y - BIP.h / 2 + 8 }, pads)).toBeNull();
  });

  it('[AC-22] robotPressAction (L1 press ownership, PR #128 review): a part under Bip in build with no drag is dragged and never hinted; every other press hints', () => {
    expect(robotPressAction({ phase: 'build', dragging: false, partUnderId: 'ramp' })).toBe('drag');
    expect(robotPressAction({ phase: 'build', dragging: false, partUnderId: null })).toBe('hint');
    // A second finger during an existing drag still gets the hint (and never lifts a second part).
    expect(robotPressAction({ phase: 'build', dragging: true, partUnderId: 'ramp' })).toBe('hint');
    // Outside the build phase nothing can be picked: Bip answers as before (intro, run, success).
    for (const phase of ['intro', 'playing', 'feedback', 'success'] as const) expect(robotPressAction({ phase, dragging: false, partUnderId: 'ramp' })).toBe('hint');
  });

  it('[AC-22] L1 scene: onRobotPress owns every press on Bip (the global pointerdown bails on any object over the press), starts the drag itself when a part is under him and never hints on that press', () => {
    const down = methodBody(SCENES.l1, 'onPointerDown');
    expect(down).toContain('over.length > 0');
    expect(down).not.toContain('this.robotView');
    expect(down).toContain('this.partUnder(pointer)');
    const press = methodBody(SCENES.l1, 'onRobotPress');
    expect(press).toContain('robotPressAction(');
    expect(press).toContain('this.partUnder(pointer)');
    expect(press).toContain('this.phase');
    expect(press).toContain('this.dragging !== null');
    expect(press).toContain('this.pointerGuard.start(pointer.id)');
    expect(press).toContain('this.startDrag(');
    // The drag branch returns before the hint: the one onRobotTap call comes after the drag's return.
    expect(press.indexOf('return;')).toBeGreaterThan(press.indexOf('this.startDrag('));
    expect(press.indexOf('this.onRobotTap()')).toBeGreaterThan(press.indexOf('return;'));
    expect(press.match(/this\.onRobotTap\(\)/g)).toHaveLength(1);
    expect(methodBody(SCENES.l1, 'partUnder')).toContain('pickPart(');
  });

  it('[AC-22] generic scene: placed parts sit at depth 14, under Bip (25), so Bip yields by picking the part itself (onPartDown) when one is under the press', () => {
    const press = methodBody(SCENES.workshop, 'onRobotPress');
    expect(press).toContain('robotTapYieldsToPart(');
    expect(press).toContain('this.partIdAt(');
    expect(press).toContain('this.onPartDown(');
    expect(press).toContain("this.phase === 'build'");
    expect(press).toContain('!this.dragging');
    expect(methodBody(SCENES.workshop, 'partIdAt')).toContain('nearestHit(');
  });

  it('[AC-22] mutation proof: each ownership scan fails when its piece is removed', () => {
    const press = methodBody(SCENES.l1, 'onRobotPress');
    const down = methodBody(SCENES.l1, 'onPointerDown');
    // Restoring the old `over.some((o) => o !== this.robotView)` early return trips the scan.
    expect(down.replace('over.length > 0', 'over.some((o) => o !== this.robotView)')).not.toContain('over.length > 0');
    expect(down.replace('over.length > 0', 'over.some((o) => o !== this.robotView)')).toContain('this.robotView');
    expect(press.replace('this.startDrag(', 'this.noDrag(')).not.toContain('this.startDrag(');
    expect(press.replace('robotPressAction(', 'noAction(')).not.toContain('robotPressAction(');
    expect(methodBody(SCENES.workshop, 'onRobotPress').replace('this.onPartDown(', 'this.noop(')).not.toContain('this.onPartDown(');
    expect(methodBody(SCENES.workshop.replace('protected onRobotPress', 'protected other'), 'onRobotPress')).toBe('');
  });
});

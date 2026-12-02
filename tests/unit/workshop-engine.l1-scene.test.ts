// [AC-28] MysteryEggBuildScene (Workshop L1) is a thin subclass of the generic WorkshopScene driven by LEVELS[1] (P2 Task 6).
// Phaser cannot run in vitest, so the scene is checked as source text (like workshop-engine.scene.test.ts / robotTap.test.ts) and the pure
// parts (the Placement the scene writes for the ramp, and that the world builds from it) directly.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { l1Placement } from '../../src/games/mysteryEgg/workshop/levels/l1';
import { RAMP_SLOT } from '../../src/games/mysteryEgg/layout';
import { simulateL1 } from './helpers/l1Sim';

const SCENE = readFileSync('src/games/mysteryEgg/MysteryEggBuildScene.ts', 'utf8');
const ROTATE = readFileSync('src/games/mysteryEgg/workshop/l1Rotate.ts', 'utf8');
const BASE = readFileSync('src/games/mysteryEgg/workshop/WorkshopScene.ts', 'utf8');

/** The text of `name(...) { ... }` (a class method), by brace matching from its first `{` after the signature. */
function methodBody(src: string, name: string): string {
  const at = src.search(new RegExp(`\\b${name}\\s*\\([^)]*\\)\\s*(?::\\s*[\\w<>\\[\\]| .{};,]+)?\\s*\\{`));
  if (at < 0) return '';
  const open = src.indexOf('{', src.indexOf(')', at));
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  return '';
}

describe('[AC-28] the L1 scene runs on the engine', () => {
  it('[AC-28] MysteryEggBuildScene extends WorkshopScene (key and class name kept) and no longer imports ./machine', () => {
    expect(SCENE).toMatch(/export class MysteryEggBuildScene extends WorkshopScene</);
    expect(SCENE).toMatch(/key:\s*'MysteryEggBuildScene'/);
    expect(SCENE).not.toMatch(/from\s+'\.\/machine'/);
    expect(SCENE).not.toMatch(/\bMachine\b/);
    expect(SCENE).toMatch(/LEVELS\[1\]/);
  });

  it('[AC-28] mutation proof: the scans flag a machine import and a Phaser.Scene base', () => {
    expect(`${SCENE}\nimport { Machine } from './machine';`).toMatch(/from\s+'\.\/machine'/);
    expect(SCENE.replace('extends WorkshopScene<', 'extends Phaser.Scene<')).not.toMatch(/extends WorkshopScene</);
  });

  it('[AC-28] the generic scene exposes the additive seams L1 needs, with L20 defaults', () => {
    expect(methodBody(BASE, 'startPhase')).toContain("return 'build'");
    expect(methodBody(BASE, 'drawsSocketMarkers')).toContain('return true');
    expect(methodBody(BASE, 'cancelVoiceOnPlay')).toContain('return true');
    expect(methodBody(BASE, 'releaseDelayMs')).toContain('return RELEASE_MS');
    expect(methodBody(BASE, 'onStep')).not.toBe('');
    expect(BASE).toMatch(/this\.phase = this\.startPhase\(\)/);
    expect(BASE).toMatch(/this\.onStep\(this\.world\)/);
    // Every member L1 overrides is protected, not private.
    for (const name of ['onFail', 'onWin', 'onRobotPress', 'onRobotTap', 'drawRobot', 'makePart', 'applyHit', 'startIntro', 'onPointerMove', 'onPointerUp', 'goBack', 'wiggleRobot', 'fitRobotHit', 'worldPoint']) {
      expect(BASE, name).not.toMatch(new RegExp(`private ${name}\\(`));
      expect(BASE, name).toMatch(new RegExp(`protected ${name}\\(`));
    }
  });

  it('[AC-28] ready means tappable again: the base marks ready through the markReady seam (immediate by default) and L1 overrides it with armReadyFlag (first update)', () => {
    expect(methodBody(BASE, 'markReady')).toMatch(/this\.ready = true;\s*window\.__GAME_READY__ = true/);
    expect(BASE).toMatch(/this\.refreshTouch\(true\);\s*this\.markReady\(\)/);
    const own = methodBody(SCENE, 'markReady');
    expect(own).toContain('armReadyFlag(this.events');
    expect(own).toContain('Phaser.Scenes.Events.UPDATE');
    expect(own).toContain('if (!this.alive) return');
    expect(SCENE).toContain('resetReadyFlag(window)');
  });

  it('[AC-28] L1 opts out of the generic 48 CSS px growth of its buttons and Bip (its sizes are unchanged); the default keeps it', () => {
    expect(methodBody(BASE, 'growsHitTargets')).toContain('return true');
    expect(methodBody(SCENE, 'growsHitTargets')).toContain('return false');
    expect(methodBody(BASE, 'fitRobotHit')).toContain('if (!this.growsHitTargets()) return');
    expect(BASE).toMatch(/if \(this\.growsHitTargets\(\)\) for \(const b of this\.buttons\.values\(\)\) b\.fitHit\(this\.touchMin\)/);
  });

  it('[AC-28] the cat wakes synchronously without the strip: wakeCat hands the awake view over through a callback, not a later assignment', () => {
    const success = readFileSync('src/games/mysteryEgg/workshop/l1Success.ts', 'utf8');
    expect(success).toMatch(/onAwake\(awake\)/);
    expect(SCENE).toMatch(/wakeCat\(this, this\.catView, \(\) => this\.alive, \(awake\) => \{\s*this\.catView = awake;/);
  });

  it('[AC-28] the failed-run reset acts only on the world and run it was scheduled for (source-level: the 350 ms callback needs Phaser timers)', () => {
    const fail = methodBody(SCENE, 'onFail');
    expect(fail).toMatch(/const token = this\.runToken;/);
    expect(fail).toMatch(/const world = this\.world;/);
    const cb = fail.slice(fail.indexOf('RESET_AFTER_FAIL_MS'));
    // A Play started inside the window (new token, new world) or a leave (alive false) makes the stale callback a no-op.
    expect(cb).toMatch(/!this\.alive \|\| token !== this\.runToken \|\| this\.world !== world \|\| this\.phase !== 'build'/);
    expect(cb).toMatch(/world\?\.destroy\(\);/);
    expect(cb).not.toMatch(/this\.world\?\.destroy\(\)/);
  });

  it('[AC-28] drops go finishDrag -> landing -> resolveL1Drop (no resolveDrop override) and every commit writes the ramp placement entry', () => {
    expect(SCENE).not.toMatch(/\bresolveDrop\b/); // the base's only caller is its own onPointerUp, which L1 replaces
    expect(methodBody(SCENE, 'landing')).toContain('resolveL1Drop(');
    expect(methodBody(SCENE, 'finishDrag')).toContain('this.landing(');
    expect(SCENE).toMatch(/l1Placement\(/);
    // The ramp's entry is deleted / emptied when the ramp is lifted (no stale pose reaches the next world).
    const lift = methodBody(SCENE, 'startDrag');
    expect(lift).toMatch(/this\.placement = /);
    expect(SCENE).not.toMatch(/\bmachine\./);
  });

  it('[AC-28] the success seam: onLevelWon runs applyL1Win with the def id and emits level-won (behaviour: workshop-engine.l1-win.test.ts; routing stays goHub through the hub scene)', () => {
    const won = methodBody(SCENE, 'onLevelWon');
    expect(won).toContain('applyL1Win(window.localStorage, this.profileId, this.def.id)');
    expect(won).toContain("this.events.emit('level-won', { level: this.def.id })");
    expect(readFileSync('src/games/mysteryEgg/workshop/l1Win.ts', 'utf8')).toMatch(/L1_MISSION_ID = '1\.1'/);
    expect(methodBody(SCENE, 'goHub')).toContain('super.goHub()');
    expect(SCENE).toMatch(/getMysteryEggInfo\(\): MysteryEggInfo/);
    expect(SCENE).toMatch(/scene: 'MysteryEggBuildScene'/);
    expect(SCENE).toMatch(/seedRampAngles\(/);
  });
});

describe('[AC-28] the ramp placement the scene writes', () => {
  it('[AC-28] l1Placement: a ramp pose and angle become the one ramp-slot entry; no ramp is an empty Placement', () => {
    expect(l1Placement(null, 0)).toEqual({});
    expect(l1Placement({ x: 440, y: 430 }, 0)).toEqual({ 'ramp-slot': { part: 'ramp', at: { x: 440, y: 430 }, angle: 0 } });
    expect(l1Placement({ x: 452.5, y: 401 }, 15)).toEqual({ 'ramp-slot': { part: 'ramp', at: { x: 452.5, y: 401 }, angle: 15 } });
  });

  it('[AC-28] the entry is a copy (a later pose change never mutates a placement a world already holds)', () => {
    const pose = { x: 440, y: 430 };
    const placement = l1Placement(pose, 0);
    pose.x = 1;
    expect(placement['ramp-slot'].at).toEqual({ x: 440, y: 430 });
  });

  it('[AC-28] a world built from the slot entry wins, from no entry fails (what Play builds)', () => {
    expect(simulateL1(l1Placement({ x: RAMP_SLOT.x, y: RAMP_SLOT.y }, 0)).result).toBe('win');
    expect(simulateL1(l1Placement(null, 0)).result).toBe('fail');
  });
});

describe('[AC-28] the ramp rotate handle (existing L1 behaviour, ported)', () => {
  it('[AC-28] the scene drives the RotateHandleView through L1Rotate every frame and reports its info', () => {
    expect(ROTATE).toContain("new RotateHandleView(h.scene, 'rotate'");
    expect(methodBody(SCENE, 'onFrame')).toContain('this.rotate.sync(');
    expect(SCENE).toMatch(/rotate: this\.rotate\.info\(\)/);
    expect(methodBody(SCENE, 'onShutdown')).toContain('this.rotate.destroy()');
    expect(methodBody(SCENE, 'resetLevelState')).toContain("registry.get('seedRampAngles')");
    expect(methodBody(SCENE, 'seedRampAngles')).toContain('this.rotate.seed(angles)');
  });

  it('[AC-28] a turn commits the model first: the angle and the ramp-slot placement entry carry the new angle', () => {
    const commit = methodBody(SCENE, 'commitAngle');
    expect(commit).toContain('this.rampAngle = angle');
    expect(commit).toMatch(/this\.placement = l1Placement\(this\.rampPose, angle\)/);
    expect(ROTATE).toContain('h.commitAngle(angle)');
    expect(methodBody(SCENE, 'commitRamp')).toMatch(/l1Placement\(pose, this\.rampAngle\)/);
  });

  it('[AC-28] a ramp returned to the tray goes back to its arrival angle (0 when it cannot turn)', () => {
    expect(methodBody(SCENE, 'slideHome')).toContain('this.rampAngle = this.rotate.arrivalAngle()');
    expect(l1Placement({ x: 440, y: 430 }, 90)['ramp-slot']?.angle).toBe(90);
  });
});

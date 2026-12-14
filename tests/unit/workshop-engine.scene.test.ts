// Workshop engine P1: the generic WorkshopScene's lifecycle hygiene (docs/specs/workshop-engine.md AC-10, the scene half).
// A static check of the SOURCE, like workshop-l20.shutdown.test.ts: the scene needs Phaser and a canvas, which unit tests do not have.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PATH = 'src/games/mysteryEgg/workshop/WorkshopScene.ts';
const source = existsSync(PATH) ? readFileSync(PATH, 'utf8') : '';

/** The text of the `{ ... }` block that opens at the first `{` at or after `from` (brace matching; the scene has no braces in strings that matter here). */
function blockAt(text: string, from: number): string {
  const open = text.indexOf('{', from);
  if (from < 0 || open < 0) return '';
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(open, i + 1);
  }
  return '';
}

/** The body of a class method declared as `<modifiers> name(...)<: type> {`. */
function methodBody(text: string, name: string): string {
  const m = new RegExp(`\\n\\s*(?:(?:private|protected|public)\\s+)?${name}\\([^)]*\\)(?::\\s*[\\w<>|. ]+)?\\s*\\{`).exec(text);
  return m ? blockAt(text, m.index) : '';
}

const count = (text: string, needle: string): number => text.split(needle).length - 1;

describe('workshop engine scene', () => {
  it('[AC-10] WorkshopScene cancels the voice player on SHUTDOWN, builds the WorkshopWorld in the Play handler and removes every input listener', () => {
    expect(source, `${PATH} exists`).not.toBe('');

    // SHUTDOWN: the handler ends the keyed voice chain through the player's cancel().
    const shutdown = blockAt(source, source.indexOf('this.events.once(Phaser.Scenes.Events.SHUTDOWN'));
    expect(shutdown).toMatch(/\bvoice\.cancel\(\)/);

    // A fresh world per Play: `new WorkshopWorld(` only in the Play handler, never in create().
    const play = methodBody(source, 'onPlay');
    const create = methodBody(source, 'create');
    expect(play).not.toBe('');
    expect(create).not.toBe('');
    expect(count(source, 'new WorkshopWorld(')).toBe(1);
    expect(count(play, 'new WorkshopWorld(')).toBe(1);
    expect(count(create, 'new WorkshopWorld(')).toBe(0);

    // Every input listener is removed: the SHUTDOWN block has one `this.input.off(<event>` per `this.input.on(<event>` / `once(<event>` in the file.
    // (The workshop-wide per-file pairing, with `scene.input` views, is in workshop-l20.shutdown.test.ts.)
    const events = (text: string, re: RegExp): string[] => [...text.matchAll(re)].map((m) => m[1]).sort();
    const on = events(source, /this\.input\.(?:on|once)\('(\w+)'/g);
    const off = events(shutdown, /this\.input\.off\('(\w+)'/g);
    expect(on).toEqual(expect.arrayContaining(['gameout', 'pointermove', 'pointerup']));
    expect(off).toEqual(on);
  });

  it('[AC-13] SHUTDOWN tears down the world, the trajectory cache and the flip handle; every place that drops a world destroys it first', () => {
    const shutdown = blockAt(source, source.indexOf('this.events.once(Phaser.Scenes.Events.SHUTDOWN'));
    expect(shutdown).toMatch(/\bclearTrajectoryCache\(\)/);
    expect(shutdown).toMatch(/\bthis\.world\?\.destroy\(\)/);
    expect(shutdown).toMatch(/\bthis\.flipHandle\?\.destroy\(\)/);
    // The world is nulled after the destroy in SHUTDOWN.
    expect(shutdown.indexOf('this.world?.destroy()')).toBeLessThan(shutdown.indexOf('this.world = null'));

    // Play: the old world goes before the new one is built.
    const play = methodBody(source, 'onPlay');
    expect(play.indexOf('this.world?.destroy()')).toBeGreaterThanOrEqual(0);
    expect(play.indexOf('this.world?.destroy()')).toBeLessThan(play.indexOf('this.world = new WorkshopWorld('));

    // create() destroys the old world too; the failure reset does it through resetToBuild (its destroy sits in its own try/catch, then the null).
    expect(methodBody(source, 'create')).toMatch(/this\.world\?\.destroy\(\);\s*this\.world = null;/);
    expect(methodBody(source, 'onFail')).toMatch(/this\.resetToBuild\(/);
    const reset = methodBody(source, 'resetToBuild');
    expect(reset).toMatch(/try \{\s*this\.world\?\.destroy\(\);\s*\} catch/);
    expect(reset).toMatch(/\}\s*this\.world = null;/);

    // No bare `this.world = null`: each one directly follows a destroy (resetToBuild's follows the destroy's try/catch).
    const nulls = [...source.matchAll(/this\.world = null;/g)];
    expect(nulls.length).toBeGreaterThanOrEqual(3);
    for (const m of nulls) {
      const before = source.slice(0, m.index).trimEnd();
      const inReset = m.index >= source.indexOf(reset) && m.index < source.indexOf(reset) + reset.length;
      if (inReset) expect(before, 'the try/catch around the destroy').toMatch(/\} catch \(\w+\) \{[^}]*\}$/);
      else expect(before, 'a destroy before `this.world = null`').toMatch(/this\.world\?\.destroy\(\);$/);
    }
  });

  it('[AC-14] update() hands an ended world to onRunEnd even when the step loop ended it, and onRunEnd never throws and always returns to a playable build phase', () => {
    const update = methodBody(source, 'update');
    expect(update).not.toBe('');
    // The early-return guard no longer drops a world that is already 'ended' (state 'running' is checked only around the step loop).
    expect(update).not.toMatch(/this\.world\.run\.state !== 'running'\) return;/);
    const afterLoop = update.slice(update.lastIndexOf('if ((this.world.run.state'));
    expect(afterLoop).toMatch(/run\.state(?: as string)?\) === 'ended'\) this\.onRunEnd\(\)/);

    const end = methodBody(source, 'onRunEnd');
    expect(end).toMatch(/try \{/);
    const recover = end.slice(end.indexOf('catch'));
    expect(recover).toMatch(/this\.recoverToBuild\(/);
  });

  it('[AC-14] a throw in the step loop or in onRunEnd is logged once and recovered through one shared reset: Play is enabled before the world is destroyed', () => {
    // The step loop (world.step, consumeEvents, syncViews) is inside a try whose catch recovers and leaves update().
    const update = methodBody(source, 'update');
    const tryAt = update.indexOf('try {');
    expect(tryAt, 'update has a try').toBeGreaterThanOrEqual(0);
    expect(tryAt).toBeLessThan(update.indexOf('this.world.step()'));
    const tryBlock = blockAt(update, tryAt);
    expect(tryBlock).toMatch(/this\.world\.step\(\)/);
    expect(tryBlock).toMatch(/this\.consumeEvents\(\)/);
    const catchBlock = update.slice(update.indexOf('catch', tryAt));
    expect(catchBlock).toMatch(/this\.recoverToBuild\('the step loop', error\);\s*return;/);

    // recoverToBuild: one console.error, the run token moves on (pending release / finale callbacks die), then the shared reset with the overlays cleared.
    const recover = methodBody(source, 'recoverToBuild');
    expect(count(recover, 'console.error(')).toBe(1);
    expect(recover).toMatch(/this\.runToken\+\+/);
    expect(recover).toMatch(/this\.resetToBuild\(true\)/);

    // resetToBuild: phase and Play first, then views and overlays, the world destroy last (a throwing destroy cannot leave Play disabled).
    const reset = methodBody(source, 'resetToBuild');
    const at = (needle: string): number => reset.indexOf(needle);
    expect(at("this.phase = 'build'")).toBeGreaterThanOrEqual(0);
    expect(at('this.playBtn.setEnabled(true)')).toBeGreaterThan(at("this.phase = 'build'"));
    expect(at('this.restViews()')).toBeGreaterThan(at('this.playBtn.setEnabled(true)'));
    expect(at('this.hideBreakPoint()')).toBeGreaterThan(at('this.playBtn.setEnabled(true)'));
    expect(at('this.hideTrajectory()')).toBeGreaterThan(at('this.playBtn.setEnabled(true)'));
    expect(at('this.world?.destroy()')).toBeGreaterThan(at('this.restViews()'));
    expect(at('this.world?.destroy()')).toBeGreaterThan(at('this.hideTrajectory()'));
    expect(reset).toMatch(/this\.ghostView\?\.setVisible\(true\)/);
    // The normal failure reset shares it without clearing the overlays (the break point stays until Play).
    expect(methodBody(source, 'onFail')).toMatch(/this\.resetToBuild\(\);/);
  });
  it('[AC-17] the scene wires the flip handle to the pointed part, tweens the flip to the board facing and lets Bip and the ghost choose the variant (the plan\'s orientation)', () => {
    // boardScaleX delegates to facingOf (one source of truth for the facing).
    expect(methodBody(source, 'boardScaleX')).toMatch(/return facingOf\(part\.def, part\.flipped\)/);
    // flipPlaced toggles, then tweens scaleX to the board facing (a fixed-facing part stays at its facing both ways).
    const flip = methodBody(source, 'flipPlaced');
    expect(flip).toMatch(/flipToggle\(part\.def, part\.flipped\)/);
    expect(flip).toMatch(/part\.flipped = next\.flipped/);
    expect(flip).toMatch(/scaleX: next\.scaleX/);
    expect(flip).not.toMatch(/part\.flipped \? -1 : 1/);
    expect(flip).not.toMatch(/scaleX: part\.flipped/);
    // The handle's owner is the part last pointed at or placed (pickFlipPart), set on pointer-down and on place().
    expect(methodBody(source, 'flipTarget')).toMatch(/pickFlipPart\(/);
    expect(methodBody(source, 'onPartDown')).toMatch(/this\.flipOwnerId = /);
    expect(methodBody(source, 'place')).toMatch(/this\.flipOwnerId = /);
    // Bip puts the part on the variant the plan asks for (down-left leaves the ramp flipped), not always unflipped.
    const bip = methodBody(source, 'bipPlace');
    expect(bip).toMatch(/part\.flipped = flippedFor\(this\.def, part\.def\.kind, next\.orientation\)/);
    expect(bip).not.toMatch(/part\.flipped = false/);
    // create() resets the flip owner next to the flip handle.
    const create = methodBody(source, 'create');
    expect(create).toMatch(/this\.flipOwnerId = null/);
    expect(create.indexOf('this.flipOwnerId = null')).toBeGreaterThan(create.indexOf('this.flipHandle = null'));
    expect(methodBody(source, 'setGhost')).toMatch(/facingOf\(def, flippedFor\(this\.def, def\.kind, next\.orientation\)\)/);
  });
  it('[AC-18] the drop path goes through the resolveDrop seam: sockets mode keeps the resolveSocketDrop call, free mode never touches it', () => {
    // One call site of the socket resolver in the whole scene, and it lives in resolveDrop; the pointer-up handler only calls the seam.
    expect(count(source, 'resolveSocketDrop(')).toBe(1);
    const up = methodBody(source, 'onPointerUp');
    expect(up).toMatch(/this\.resolveDrop\(part, \{ x: part\.container\.x, y: part\.container\.y \}, occupied\)/);
    expect(up).not.toMatch(/resolveSocketDrop|resolveFreeDropForDef/);

    const seam = methodBody(source, 'resolveDrop');
    expect(seam).not.toBe('');
    const freeIf = seam.indexOf("this.def.placement.mode === 'free'");
    expect(freeIf).toBeGreaterThanOrEqual(0);
    const freeBranch = blockAt(seam, freeIf);
    expect(freeBranch).toMatch(/resolveFreeDropForDef\(/);
    expect(freeBranch).not.toMatch(/resolveSocketDrop/);
    // The resolver is side-effect free: the free landing is kept per socket by the drop handler, next to place(); a lifted part gives it up.
    expect(seam).not.toMatch(/freeAt/);
    expect(up).toMatch(/this\.freeAt\.set\(drop\.socketId, \{ x: drop\.x, y: drop\.y \}\);\s*this\.place\(part, drop\.socketId, drop\.x, drop\.y\)/);
    // Everything after the free branch is the sockets mode: exactly today's call, same arguments.
    const rest = seam.slice(freeIf + freeBranch.length);
    expect(rest).toMatch(
      /resolveSocketDrop\(part\.def\.kind, \{ x: at\.x, y: at\.y \}, occupied, this\.def\.placement\.sockets, this\.touchMin, \{\s*magnet: this\.snapMagnet,\s*cssPerWorld: this\.touchScale,\s*\}\)/,
    );
    expect(rest).not.toMatch(/resolveFreeDropForDef/);
    expect(methodBody(source, 'release')).toMatch(/this\.freeAt\.delete\(/);
    expect(methodBody(source, 'create')).toMatch(/this\.freeAt\.clear\(\)/);
  });

  it('drawSockets and refreshMarkers respect markersVisible (the level config band and failed runs)', () => {
    expect(source).toMatch(/import \{ markersVisible \} from '\.\/freePlacement\/markers'/);
    const policy = methodBody(source, 'socketMarkersVisible');
    expect(policy).toMatch(/markersVisible\(\{/);
    expect(policy).toMatch(/band: this\.def\.markerBand/);
    expect(policy).toMatch(/failed: this\.failedRuns/);
    const draw = methodBody(source, 'drawSockets');
    expect(draw).toMatch(/marker\.setVisible\(this\.socketMarkersVisible\(\)\)/);
    const refresh = methodBody(source, 'refreshMarkers');
    expect(refresh).toMatch(/const show = this\.socketMarkersVisible\(\)/);
    expect(refresh).toMatch(/m\.marker\.setVisible\(show && !taken\.has\(id\)\)/);
    const hook = readFileSync('src/games/mysteryEgg/workshop/WorkshopLevelScene.ts', 'utf8');
    expect(hook).toMatch(/const showMarkers = this\.socketMarkersVisible\(\)/);
  });
  it('[AC-36] [AC-37] [AC-33] scene wiring: a far drop keeps its drop pose, the guide sits at the solution pose, a flip negates a turned angle, the handle intro speaks once per visit', () => {
    // AC-36: place() tries the far-drop pose first (free mode, type 'free' socket, no rotation), else the level's board pose.
    const place = methodBody(source, 'place');
    expect(place).toMatch(/this\.farDropPose\(part, socketId, \{ x, y \}\) \?\? this\.boardPose\(part\.def, socketId, \{ x, y \}\)/);
    const farAt = source.indexOf('private farDropPose(');
    const far = source.slice(farAt, source.indexOf('\n  }\n', farAt));
    expect(far).toMatch(/this\.def\.placement\.mode !== 'free' \|\| socket\?\.type !== 'free' \|\| this\.arrivalSnapAngles\(part\)\) return null/);
    expect(far).toMatch(/return \{ x: at\.x, y: at\.y, angle: decor\.angle \}/);
    expect(far).toMatch(/this\.fixedAngle\.set\(part\.def\.id, decor\.angle\)/);
    // The far drop's decor angle is written into the Placement and cleared when the part is lifted.
    expect(methodBody(source, 'placedAngle')).toMatch(/this\.fixedAngle\.get\(part\.def\.id\)/);
    expect(methodBody(source, 'release')).toMatch(/this\.fixedAngle\.delete\(part\.def\.id\)/);
    // AC-37: the ghost reads the solution pose.
    expect(methodBody(source, 'setGhost')).toMatch(/this\.guidePose\(def, socket, solutionPose\(this\.def, socket\.id\)\)/);
    expect(methodBody(source, 'guideMarker')).toMatch(/this\.def\.placement\.magnet !== false\) return null/);
    // AC-33: a flip negates a turned angle and checks the mirrored body in free mode before it flips.
    const flip = methodBody(source, 'flipPlaced');
    expect(flip).toMatch(/normaliseAngle\(-angle\)/);
    expect(flip.indexOf('legalAt(')).toBeGreaterThan(-1);
    expect(flip.indexOf('legalAt(')).toBeLessThan(flip.indexOf('part.flipped = next.flipped'));
    // AC-33: a tap on a free handle turns FREE_TAP_STEP clockwise (never nextAngle), legality kept.
    expect(methodBody(source, 'stepRotation')).toMatch(/this\.rotatesFreely\(part\) \? freeStepAngle\(current\) : nextAngle\(angles, current\)/);
    // The rotate-handle instruction: once per level visit (reset in create), non-throwing lookup, queued behind the current clip.
    expect(methodBody(source, 'create')).toMatch(/this\.rotateHinted = false/);
    expect(methodBody(source, 'syncRotateHandle')).toMatch(/if \(!wasShown && !this\.rotateHinted\)/);
    expect(methodBody(source, 'speakRotateHandleIntro')).toMatch(/lineIdOf\(ROTATE_HANDLE_INTRO_KEY\)/);
    expect(methodBody(source, 'speakRotateHandleIntro')).not.toMatch(/ownLineOf/);
    // Bug (c) guard: a press in a shown handle's hit square is forwarded to the handle before any part drag starts (rotate, then flip).
    const down = methodBody(source, 'onPartDown');
    expect(down.indexOf('this.handleAt(p)')).toBeGreaterThan(-1);
    expect(down.indexOf('this.handleAt(p)')).toBeLessThan(down.indexOf('this.dragging ='));
    expect(down).toMatch(/if \(handle\) return handle\.pressFrom\(pointer\)/);
    const at = methodBody(source, 'handleAt');
    expect(at.indexOf('this.rotateLayout')).toBeLessThan(at.indexOf('this.flipLayout'));
  });
});

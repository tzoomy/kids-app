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

    // create() and the failure reset (the delayed `this.world = null` in onFail) destroy the old world too.
    expect(methodBody(source, 'create')).toMatch(/this\.world\?\.destroy\(\);\s*this\.world = null;/);
    const fail = methodBody(source, 'onFail');
    expect(fail).toMatch(/this\.world\?\.destroy\(\);\s*this\.world = null;/);

    // No bare `this.world = null`: each one directly follows a destroy.
    const nulls = [...source.matchAll(/this\.world = null;/g)];
    expect(nulls.length).toBeGreaterThanOrEqual(3);
    for (const m of nulls) expect(source.slice(0, m.index).trimEnd(), 'a destroy before `this.world = null`').toMatch(/this\.world\?\.destroy\(\);$/);
  });

  it('[AC-14] update() hands an ended world to onRunEnd even when the step loop ended it, and onRunEnd never throws and always returns to a playable build phase', () => {
    const update = methodBody(source, 'update');
    expect(update).not.toBe('');
    // The early-return guard no longer drops a world that is already 'ended' (state 'running' is checked only around the step loop).
    expect(update).not.toMatch(/this\.world\.run\.state !== 'running'\) return;/);
    const afterLoop = update.slice(update.indexOf('this.syncViews('));
    expect(afterLoop).toMatch(/run\.state(?: as string)?\) === 'ended'\) this\.onRunEnd\(\)/);

    const end = methodBody(source, 'onRunEnd');
    expect(end).toMatch(/try \{/);
    const recover = end.slice(end.indexOf('catch'));
    expect(recover).toMatch(/console\.error\(/);
    expect(recover).toMatch(/this\.world\?\.destroy\(\);\s*this\.world = null;/);
    expect(recover).toMatch(/this\.phase = 'build'/);
    expect(recover).toMatch(/this\.playBtn\.setEnabled\(true\)/);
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
    // The free landing is kept per socket for the placement consumer; a lifted part gives it up.
    expect(freeBranch).toMatch(/this\.freeAt\.set\(/);
    // Everything after the free branch is the sockets mode: exactly today's call, same arguments.
    const rest = seam.slice(freeIf + freeBranch.length);
    expect(rest).toMatch(
      /resolveSocketDrop\(part\.def\.kind, \{ x: at\.x, y: at\.y \}, occupied, this\.def\.placement\.sockets, this\.touchMin, \{\s*magnet: this\.snapMagnet,\s*cssPerWorld: this\.touchScale,\s*\}\)/,
    );
    expect(rest).not.toMatch(/resolveFreeDropForDef/);
    expect(methodBody(source, 'release')).toMatch(/this\.freeAt\.delete\(/);
    expect(methodBody(source, 'create')).toMatch(/this\.freeAt\.clear\(\)/);
  });
});

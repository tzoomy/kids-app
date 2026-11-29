// Multi-touch guard (PR #123 review): a drag belongs to the pointer that started it; other pointers' move / up / gameout are ignored.
import { describe, expect, it } from 'vitest';
import { createPointerGuard } from '../../src/games/mysteryEgg/workshop/freePlacement/pointerGuard';

describe('pointer guard', () => {
  it('[AC-05] the pointer that starts a drag owns it; a second finger can neither move nor release it', () => {
    const g = createPointerGuard();
    expect(g.owns(1)).toBe(false); // no drag yet
    expect(g.start(1)).toBe(true);
    expect(g.owns(1)).toBe(true);
    expect(g.owns(2)).toBe(false);
    expect(g.end(2)).toBe(false); // the other finger lifting does not drop the part
    expect(g.owns(1)).toBe(true);
    expect(g.end(1)).toBe(true);
    expect(g.owns(1)).toBe(false);
  });

  it('[AC-05] a second finger cannot start a drag while one is going; after the release a new drag can start', () => {
    const g = createPointerGuard();
    expect(g.start(1)).toBe(true);
    expect(g.start(2)).toBe(false);
    expect(g.owns(2)).toBe(false);
    g.end(1);
    expect(g.start(2)).toBe(true);
    expect(g.owns(2)).toBe(true);
  });

  it('[AC-05] an id-less end (the pointer left the canvas, or a cancel) releases whoever holds the drag', () => {
    const g = createPointerGuard();
    g.start(7);
    expect(g.endAny()).toBe(true);
    expect(g.owns(7)).toBe(false);
    expect(g.endAny()).toBe(false);
  });
});

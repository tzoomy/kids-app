// @vitest-environment jsdom
// The parent button is a plain tap into the multiplication gate (docs/specs/parent-gate.md).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHomeChrome, renderMapChrome } from '../../src/ui/hud';
import { renderProfileSelect, type ProfileSelectEntry } from '../../src/ui/profileSelect';
vi.mock('../../src/pwa', () => ({ applyPwaUpdate: vi.fn(), pwaNeedsRefresh: () => false }));
import { renderParentGate } from '../../src/ui/parent';

const GATE_BTN = '[data-testid="parent-gate-btn"]';

const ENTRIES: ProfileSelectEntry[] = [
  {
    profile: { id: 'a', name: 'A', avatar: 'bunny', ageTrack: 'age2' },
    state: { activeSec: 0, balanceSec: 0, earnedTodaySec: 0, carry: 0, day: '2026-01-01', stars: 0 },
  },
];

/** Renders one of the three screens that show the parent button, with `onParent` wired. */
const SCREENS: Record<string, (root: HTMLElement, onParent: () => void) => void> = {
  'profile select': (root, onParent) => renderProfileSelect(root, ENTRIES, vi.fn(), onParent),
  'workshop home top bar': (root, onParent) => renderHomeChrome(root, { balanceSec: 0, onParent }),
  'games-room HUD': (root, onParent) => {
    const canvas = document.createElement('canvas');
    document.body.appendChild(canvas);
    renderMapChrome(root, { title: 'map', balanceSec: 0, onParent, pins: [], canvas, gameWidth: 1280, gameHeight: 800 });
  },
};

function firePointer(target: EventTarget, type: string): void {
  const base = { bubbles: true, cancelable: true, button: 0, clientX: 100, clientY: 100 };
  let event: Event;
  if (typeof PointerEvent !== 'undefined') event = new PointerEvent(type, { ...base, pointerId: 1, isPrimary: true, pointerType: 'touch' });
  else {
    event = new MouseEvent(type, base);
    Object.defineProperty(event, 'pointerId', { value: 1 });
    Object.defineProperty(event, 'isPrimary', { value: true });
  }
  target.dispatchEvent(event);
}

describe('parent button: a tap opens the gate', () => {
  let root: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    root = document.createElement('div');
    document.body.appendChild(root);
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  for (const [name, render] of Object.entries(SCREENS)) {
    it(`[AC-01] ${name}: a click calls onParent exactly once`, () => {
      const onParent = vi.fn();
      render(root, onParent);
      root.querySelector<HTMLElement>(GATE_BTN)!.click();
      expect(onParent).toHaveBeenCalledTimes(1);
    });

    it(`[AC-01] ${name}: a press held over 3 s does nothing by itself; its click calls onParent once and the button gains no child`, () => {
      const onParent = vi.fn();
      render(root, onParent);
      const btn = root.querySelector<HTMLElement>(GATE_BTN)!;
      const childCount = btn.childElementCount;
      firePointer(btn, 'pointerdown');
      vi.advanceTimersByTime(3500);
      expect(onParent).not.toHaveBeenCalled();
      expect(btn.childElementCount).toBe(childCount);
      firePointer(btn, 'pointerup');
      btn.click();
      expect(onParent).toHaveBeenCalledTimes(1);
      expect(btn.childElementCount).toBe(childCount);
    });
  }
});

describe('multiplication gate', () => {
  let root: HTMLElement;
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // a = b = 3
    root = document.createElement('div');
    document.body.appendChild(root);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  const input = () => root.querySelector<HTMLInputElement>('input[type="number"]')!;
  const buttons = () => [...root.querySelectorAll<HTMLButtonElement>('button')];

  it('[AC-02] a correct answer calls onSuccess (the settings) and not onCancel', () => {
    const onSuccess = vi.fn();
    const onCancel = vi.fn();
    renderParentGate(root, onSuccess, onCancel);
    input().value = '9';
    buttons()[0].click();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('[AC-02] a wrong answer calls onCancel and never onSuccess', () => {
    const onSuccess = vi.fn();
    const onCancel = vi.fn();
    renderParentGate(root, onSuccess, onCancel);
    input().value = '10';
    buttons()[0].click();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('[AC-02] cancel calls onCancel and never onSuccess', () => {
    const onSuccess = vi.fn();
    const onCancel = vi.fn();
    renderParentGate(root, onSuccess, onCancel);
    input().value = '9';
    buttons()[1].click();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();
  });
});

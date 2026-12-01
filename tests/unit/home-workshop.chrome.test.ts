// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHomeChrome } from '../../src/ui/hud';

const q = (root: HTMLElement, id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);

function firePointer(target: EventTarget, type: string): void {
  const base = { bubbles: true, cancelable: true, button: 0, clientX: 100, clientY: 100 };
  let event: Event;
  if (typeof PointerEvent !== 'undefined') event = new PointerEvent(type, { ...base, pointerId: 1, isPrimary: true, pointerType: 'touch' });
  else {
    event = new MouseEvent(type, base);
    Object.defineProperty(event, 'pointerId', { value: 1 });
    Object.defineProperty(event, 'isPrimary', { value: true });
    Object.defineProperty(event, 'pointerType', { value: 'touch' });
  }
  target.dispatchEvent(event);
}

describe('home chrome', () => {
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

  it('[AC-08] renders only the parent button (no profile switch, no egg button)', () => {
    renderHomeChrome(root, { balanceSec: 0, onParent: vi.fn() });
    expect(q(root, 'home-chrome')).not.toBeNull();
    expect(q(root, 'parent-gate-btn')).not.toBeNull();
    expect(q(root, 'switch-profile-btn')).toBeNull();
    expect(q(root, 'mystery-egg-btn')).toBeNull();
  });

  it('[AC-08] the bar is centred so the pill clears the RTL start-corner skip button and detective tile', () => {
    renderHomeChrome(root, { balanceSec: 0, onParent: vi.fn() });
    expect(q(root, 'home-chrome')!.classList.contains('is-centered')).toBe(true);
  });

  it('[AC-08] the balance chip shows only with showTime: true', () => {
    renderHomeChrome(root, { balanceSec: 60, showTime: true, onParent: vi.fn() });
    expect(q(root, 'leisure-balance')).not.toBeNull();
    renderHomeChrome(root, { balanceSec: 60, showTime: false, onParent: vi.fn() });
    expect(q(root, 'leisure-balance')).toBeNull();
  });

  it('[AC-08] a click calls onParent', () => {
    const onParent = vi.fn();
    renderHomeChrome(root, { balanceSec: 0, onParent });
    q(root, 'parent-gate-btn')!.click();
    expect(onParent).toHaveBeenCalledTimes(1);
  });

  it('[AC-08] a 3 s hold calls onParentLongPress and not onParent', () => {
    const onParent = vi.fn();
    const onLong = vi.fn();
    renderHomeChrome(root, { balanceSec: 0, onParent, onParentLongPress: onLong });
    const btn = q(root, 'parent-gate-btn')!;
    firePointer(btn, 'pointerdown');
    vi.advanceTimersByTime(3100);
    firePointer(btn, 'pointerup');
    btn.click();
    expect(onLong).toHaveBeenCalledTimes(1);
    expect(onParent).not.toHaveBeenCalled();
  });
});

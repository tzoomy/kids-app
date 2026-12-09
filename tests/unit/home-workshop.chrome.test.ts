// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHomeChrome } from '../../src/ui/hud';

const q = (root: HTMLElement, id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe('home chrome', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
  });
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('[AC-08] renders only the parent button (no profile switch, no egg button)', () => {
    renderHomeChrome(root, { balanceSec: 0, onParent: vi.fn() });
    expect(q(root, 'home-chrome')).not.toBeNull();
    expect(q(root, 'parent-gate-btn')).not.toBeNull();
    expect(q(root, 'switch-profile-btn')).toBeNull();
    expect(q(root, 'mystery-egg-btn')).toBeNull();
  });

  it('[AC-08] the bar sits in the top-start corner (not centred over the top-centre world tile); it is hidden during the slides, so the skip button is free', () => {
    renderHomeChrome(root, { balanceSec: 0, onParent: vi.fn() });
    const bar = q(root, 'home-chrome')!;
    expect(bar.classList.contains('shell-top-bar')).toBe(true);
    expect(bar.classList.contains('is-centered')).toBe(false);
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

});

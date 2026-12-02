// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/pwa', () => ({ applyPwaUpdate: vi.fn(), pwaNeedsRefresh: () => false }));

import { AppShell } from '../../src/ui/shell';
import { PICKER_CLOSE_TEST_ID, PICKER_GAMES, WORLD_GAMES } from '../../src/ui/picker/pickerModel';
import type { GamePickerOptions } from '../../src/ui/picker/gamePicker';

// The events Phaser listens for on window (src/ui/pressGuard.ts): the shell stops them for every picker it mounts.
const PRESS_EVENTS = ['mousedown', 'mouseup', 'touchstart', 'touchend'] as const;

function showPicker(opts: GamePickerOptions): HTMLElement {
  const root = document.createElement('div');
  document.body.appendChild(root);
  new AppShell(root).showGamePicker(opts);
  return root;
}

describe('game picker press propagation (mounted by the shell)', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.();
    document.body.innerHTML = '';
  });

  it('stops presses from bubbling to window while keeping card click working', () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    const suitcase = WORLD_GAMES.find((g) => g.gameId === 'travel-suitcase');
    expect(suitcase).toBeDefined();
    const root = showPicker({ onPick, onClose, games: [suitcase!] });

    const windowPress = vi.fn();
    for (const type of PRESS_EVENTS) {
      const listener = (event: Event) => windowPress(event.type);
      window.addEventListener(type, listener);
      cleanups.push(() => window.removeEventListener(type, listener));
    }

    const suitcaseCard = root.querySelector<HTMLButtonElement>(`[data-testid="${suitcase!.testId}"]`);
    expect(suitcaseCard).not.toBeNull();
    const closeBtn = root.querySelector<HTMLButtonElement>(`[data-testid="${PICKER_CLOSE_TEST_ID}"]`);
    expect(closeBtn).not.toBeNull();

    for (const target of [suitcaseCard!, closeBtn!]) {
      for (const type of PRESS_EVENTS) {
        target.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
      }
    }

    expect(windowPress).not.toHaveBeenCalled();

    suitcaseCard!.click();
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(suitcase);

    closeBtn!.click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // A press on a picker card that sits over a map building must not reach window (it would tap that building too). Same fix as PR #73.
  it('keeps presses on the last Language House card from reaching window listeners', () => {
    const root = showPicker({ onPick: () => {}, onClose: () => {} });
    const seen: string[] = [];
    const spy = (e: Event) => seen.push(e.type);
    for (const t of PRESS_EVENTS) window.addEventListener(t, spy);
    const last = PICKER_GAMES[PICKER_GAMES.length - 1];
    const card = root.querySelector(`[data-testid="${last.testId}"]`)!;
    for (const t of PRESS_EVENTS) card.dispatchEvent(new Event(t, { bubbles: true }));
    for (const t of PRESS_EVENTS) window.removeEventListener(t, spy);
    expect(seen).toEqual([]);
  });
});

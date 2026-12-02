// @vitest-environment jsdom
// docs/specs/parent-gate.md AC-04: presses on the DOM shell never reach Phaser's window listeners (mousedown / mouseup / touchstart /
// touchend / touchcancel), while a press that started on the canvas is still released in Phaser.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/pwa', () => ({ applyPwaUpdate: vi.fn(), pwaNeedsRefresh: () => false }));

import { keepPressesFromPhaser } from '../../src/ui/pressGuard';
import { AppShell } from '../../src/ui/shell';
import { defaultAppState } from '../../src/core/storage/schema';

const PHASER_WINDOW_EVENTS = ['mousedown', 'mouseup', 'touchstart', 'touchend', 'touchcancel'] as const;

let seen: string[];
const spy = (e: Event): void => void seen.push(e.type);
const press = (target: Element, type: string): void => void target.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));

beforeEach(() => {
  seen = [];
  for (const t of [...PHASER_WINDOW_EVENTS, 'pointerdown', 'pointerup', 'click']) window.addEventListener(t, spy);
});

afterEach(() => {
  for (const t of [...PHASER_WINDOW_EVENTS, 'pointerdown', 'pointerup', 'click']) window.removeEventListener(t, spy);
  document.body.replaceChildren();
});

describe('keepPressesFromPhaser', () => {
  function setup(): { root: HTMLElement; button: HTMLButtonElement; canvas: HTMLCanvasElement; onClick: ReturnType<typeof vi.fn> } {
    const canvas = document.createElement('canvas');
    const root = document.createElement('div');
    const button = document.createElement('button');
    const onClick = vi.fn();
    button.addEventListener('click', onClick);
    root.appendChild(button);
    document.body.append(canvas, root);
    keepPressesFromPhaser(root);
    return { root, button, canvas, onClick };
  }

  it('a press and its release on the shell never reach window; the button still gets its click', () => {
    const { button, onClick } = setup();
    for (const t of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'touchcancel']) press(button, t);
    button.click();
    expect(seen.filter((t) => (PHASER_WINDOW_EVENTS as readonly string[]).includes(t))).toEqual([]);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('leaves pointer events and click alone (Phaser does not listen for them; the app warms its audio on document pointerdown)', () => {
    const { button } = setup();
    press(button, 'pointerdown');
    press(button, 'pointerup');
    button.click();
    expect(seen).toEqual(['pointerdown', 'pointerup', 'click']);
  });

  it('a mouse press that started on the canvas and is released over the shell still reaches window (Phaser releases its pointer)', () => {
    const { button, canvas } = setup();
    press(canvas, 'mousedown');
    press(button, 'mouseup');
    expect(seen).toEqual(['mousedown', 'mouseup']);
  });

  it('after a shell press released on the canvas, the next canvas press released over the shell still reaches window', () => {
    const { button, canvas } = setup();
    press(button, 'mousedown');
    press(canvas, 'mouseup');
    press(canvas, 'mousedown');
    press(button, 'mouseup');
    expect(seen).toEqual(['mouseup', 'mousedown', 'mouseup']);
  });
});

describe('AppShell: every DOM surface over the canvas keeps its presses from Phaser', () => {
  function mountShell(): AppShell {
    const root = document.createElement('div');
    document.body.appendChild(root);
    return new AppShell(root);
  }

  function expectNoPhaserPress(target: Element | null): void {
    expect(target).not.toBeNull();
    seen = [];
    for (const t of ['mousedown', 'mouseup', 'touchstart', 'touchend']) press(target!, t);
    expect(seen).toEqual([]);
  }

  const buttonByText = (text: string): HTMLButtonElement | undefined =>
    [...document.querySelectorAll('button')].find((b) => b.textContent === text);

  it('the parent gate (its enter and cancel buttons and the card)', () => {
    mountShell().showParentGate(() => {}, () => {});
    expectNoPhaserPress(buttonByText('כניסה') ?? null);
    expectNoPhaserPress(buttonByText('ביטול') ?? null);
    expectNoPhaserPress(document.querySelector('.shell-card'));
  });

  it('the parent settings, credits and profile select', () => {
    const shell = mountShell();
    const noop = (): void => {};
    shell.showParentSettings(defaultAppState(), {
      onSave: noop,
      onProfileChange: noop,
      onExit: noop,
      onResetBalance: noop,
      onPlusFive: noop,
      onResetProgress: noop,
      onOpenCredits: noop,
    });
    expectNoPhaserPress(document.querySelector('[data-testid="parent-exit-btn"]'));
    shell.showCredits([], noop);
    expectNoPhaserPress(document.querySelector('button'));
    shell.showProfileSelect([], noop, noop);
    expectNoPhaserPress(document.querySelector('[data-testid="parent-gate-btn"]'));
  });

  it('the game picker and the top-bar chrome', () => {
    const shell = mountShell();
    shell.showGamePicker({ games: [], emptyText: 'x', onPick: () => {}, onClose: () => {} });
    expectNoPhaserPress(document.querySelector('.shell-game-picker'));
    shell.hideGamePicker();
    shell.showToast('hi');
    expectNoPhaserPress(document.querySelector('.shell-chrome > *'));
  });
});

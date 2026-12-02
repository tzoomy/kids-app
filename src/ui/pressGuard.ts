/**
 * Phaser (3.90 MouseManager / TouchManager) also listens for `mousedown` / `mouseup` / `touchstart` / `touchend` / `touchcancel` on
 * `window` and treats such an event on any DOM element outside the canvas as a press at that point of the game. So a press on a DOM
 * button that sits over a game object (a gate's `כניסה` over a map building) would tap that object too.
 *
 * `keepPressesFromPhaser(root)` stops those events at `root`, so no press on the DOM inside it reaches Phaser:
 * - presses (`mousedown`, `touchstart`) always;
 * - touch releases (`touchend`, `touchcancel`) always: a touch's events stay on the element where it started, so they belong to a press
 *   that started inside `root`;
 * - `mouseup` only when the press also started inside `root`: a mouse release lands on whatever is under the pointer, and a press that
 *   started on the canvas must still be released in Phaser.
 * Pointer events and `click` pass untouched (Phaser does not listen for them; the app warms its audio on `document` pointerdown).
 * Install it once on a long-lived root: it adds one capture listener on the root's document.
 */
export function keepPressesFromPhaser(root: HTMLElement): void {
  const stop = (event: Event): void => event.stopPropagation();
  let mousePressedInside = false;

  // Capture phase on the document runs before the root sees the press: every mouse press starts outside until the root claims it.
  root.ownerDocument.addEventListener('mousedown', () => (mousePressedInside = false), true);
  root.addEventListener('mousedown', (event) => {
    mousePressedInside = true;
    stop(event);
  });
  root.addEventListener('mouseup', (event) => {
    if (!mousePressedInside) return;
    mousePressedInside = false;
    stop(event);
  });
  for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) root.addEventListener(type, stop);
}

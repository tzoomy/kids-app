export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function clear(node: HTMLElement): void {
  node.replaceChildren();
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

/** HUD and profile icons: image-model clay WebPs at `public/art/ui/hud/<id>.webp`, 2x of the 40 CSS px they are shown at. */
export type HudIconId = 'hud-parent' | 'hud-wardrobe' | 'hud-home' | 'hud-time' | 'hud-help' | 'hud-restaurant';

export function hudIconUrl(id: HudIconId): string {
  return `${import.meta.env.BASE_URL}art/ui/hud/${id}.webp`;
}

/** Fills `node` with the icon followed by `text`; returns the text span, so a ticking value can update only the text. */
export function iconLabel(node: HTMLElement, id: HudIconId, text: string): HTMLSpanElement {
  const img = el('img', 'shell-icon');
  img.src = hudIconUrl(id);
  img.alt = '';
  img.draggable = false;
  const label = el('span', undefined, text);
  node.classList.add('shell-icon-row');
  node.replaceChildren(img, label);
  return label;
}

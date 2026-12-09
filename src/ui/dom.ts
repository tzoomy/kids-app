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
export type HudIconId = 'hud-parent' | 'hud-wardrobe' | 'hud-home' | 'hud-time' | 'hud-help' | 'hud-restaurant' | 'ui-back' | 'fx-star';

/** Icons that are not in `art/ui/hud/`: the shared back-arrow button face and the clay star used by the fx and stickers. */
const ICON_PATHS: Partial<Record<HudIconId, string>> = { 'ui-back': 'art/ui/ui-back.webp', 'fx-star': 'art/fx/star.webp' };

export function hudIconUrl(id: HudIconId): string {
  return `${import.meta.env.BASE_URL}${ICON_PATHS[id] ?? `art/ui/hud/${id}.webp`}`;
}

/** Fills `node` with the icon followed by `text`; returns the text span, so a ticking value can update only the text. */
export function iconLabel(node: HTMLElement, id: HudIconId, text: string): HTMLSpanElement {
  const img = el('img', 'shell-icon');
  img.src = hudIconUrl(id);
  img.alt = '';
  img.draggable = false;
  // The text span is always mounted (and hidden by CSS while empty) so a caller can fill it later.
  const label = el('span', undefined, text);
  node.classList.add('shell-icon-row');
  node.replaceChildren(img, label);
  return label;
}

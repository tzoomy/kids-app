import { el, formatClock, clear, iconLabel } from './dom';
import heStrings from '../content/i18n/he.json';
import { BUTTON, uiButtonUrl } from '../games/mysteryEgg/buttonArt';

/** Side of the island's home button, CSS px: the owner's 64 px minimum tap target (the same as `.shell-pill`). */
const HOME_ART_CSS = 64;

export interface MapPin {
  id: string;
  label: string;
  locked: boolean;
  comingSoon?: string;
  gameX: number;
  gameY: number;
}

export interface MapChromeOptions {
  title: string;
  balanceSec: number;
  /** False while time earning is paused: no balance chip. Defaults to true. */
  showTime?: boolean;
  /** Ignored: the parent button lives on the home screen only (docs/specs/home-workshop.md AC-08), never on the games room. */
  onParent?: () => void;
  /** Omitted in the games room: the pill is not drawn. */
  onSwitchProfile?: () => void;
  /** Opens the Wardrobe (docs/specs/wardrobe.md). The button is hidden when it is not given. */
  onWardrobe?: () => void;
  /** The games room's one way home: the round house button (the shared `BUTTON.home` art) at the start of the top bar, back to the workshop. Hidden when not given. */
  onMysteryEgg?: () => void;
  pins: MapPin[];
  canvas: HTMLCanvasElement;
  gameWidth: number;
  gameHeight: number;
}

export function renderMapChrome(root: HTMLElement, opts: MapChromeOptions): void {
  clear(root);
  const bar = el('div', 'shell-top-bar');
  if (opts.onMysteryEgg) {
    // Where the parent button used to be, at the bar's edge: the same round pink house art as the Workshop's and the end screen's home
    // button (`BUTTON.home`, art/ui/ui-home.webp), not an emoji. The test id stays `mystery-egg-btn` (a spec handle).
    const homeBtn = el('button');
    homeBtn.dataset.testid = 'mystery-egg-btn';
    homeBtn.setAttribute('aria-label', heStrings.mysteryEgg.backToWorkshop);
    Object.assign(homeBtn.style, { width: `${HOME_ART_CSS}px`, height: `${HOME_ART_CSS}px`, padding: '0', border: '0', background: 'none', cursor: 'pointer', flex: 'none' });
    const face = el('img');
    face.src = uiButtonUrl(BUTTON.home.id, import.meta.env.BASE_URL);
    face.alt = '';
    face.draggable = false;
    Object.assign(face.style, { width: '100%', height: '100%', display: 'block', pointerEvents: 'none' });
    homeBtn.appendChild(face);
    homeBtn.addEventListener('click', opts.onMysteryEgg);
    bar.appendChild(homeBtn);
  }
  bar.appendChild(el('span', 'shell-map-title', opts.title));
  const right = el('div', 'shell-row');
  right.style.gap = '1vmin';
  if (opts.onWardrobe) {
    const wardrobeBtn = el('button', 'shell-pill');
    iconLabel(wardrobeBtn, 'hud-wardrobe', heStrings.wardrobe.button);
    wardrobeBtn.dataset.testid = 'wardrobe-btn';
    wardrobeBtn.addEventListener('click', opts.onWardrobe);
    right.appendChild(wardrobeBtn);
  }
  if (opts.onSwitchProfile) {
    const homeBtn = el('button', 'shell-pill');
    iconLabel(homeBtn, 'hud-home', heStrings.home);
    homeBtn.dataset.testid = 'switch-profile-btn';
    homeBtn.addEventListener('click', opts.onSwitchProfile);
    right.appendChild(homeBtn);
  }
  const balance = el('span', 'shell-pill');
  iconLabel(balance, 'hud-time', formatClock(opts.balanceSec));
  balance.dataset.testid = 'leisure-balance';
  if (opts.showTime !== false) right.appendChild(balance);
  bar.appendChild(right);
  root.appendChild(bar);
  renderMapPins(root, opts);
}

export interface HomeChromeOptions {
  balanceSec: number;
  /** False while time earning is paused: no balance chip. Defaults to true. */
  showTime?: boolean;
  /** A tap on the parent button: opens the multiplication gate (docs/specs/parent-gate.md). */
  onParent: () => void;
}

/** The workshop (home) chrome: the parent button and the balance chip only, in the top-start corner (clear of the world tiles). */
export function renderHomeChrome(root: HTMLElement, opts: HomeChromeOptions): void {
  clear(root);
  const bar = el('div', 'shell-top-bar');
  bar.dataset.testid = 'home-chrome';
  const group = el('div', 'shell-row');
  group.style.gap = '1vmin';
  const parentBtn = el('button', 'shell-pill');
  iconLabel(parentBtn, 'hud-parent', heStrings.parentArea);
  parentBtn.dataset.testid = 'parent-gate-btn';
  parentBtn.addEventListener('click', opts.onParent);
  group.appendChild(parentBtn);
  if (opts.showTime !== false) {
    const balance = el('span', 'shell-pill');
    iconLabel(balance, 'hud-time', formatClock(opts.balanceSec));
    balance.dataset.testid = 'leisure-balance';
    group.appendChild(balance);
  }
  bar.appendChild(group);
  root.appendChild(bar);
}

export function renderMapPins(root: HTMLElement, opts: Pick<MapChromeOptions, 'pins' | 'canvas' | 'gameWidth' | 'gameHeight'>): void {
  root.querySelectorAll('.shell-map-pin').forEach((n) => n.remove());
  const canvasRect = opts.canvas.getBoundingClientRect();
  const rootRect = root.getBoundingClientRect();
  for (const pin of opts.pins) {
    const node = el('div', `shell-map-pin${pin.locked ? ' is-locked' : ''}`);
    node.dataset.worldId = pin.id;
    node.appendChild(el('span', 'shell-map-pin-label', pin.label));
    if (pin.comingSoon) node.appendChild(el('span', 'shell-map-pin-soon', pin.comingSoon));
    const left = canvasRect.left - rootRect.left + (pin.gameX / opts.gameWidth) * canvasRect.width;
    const top = canvasRect.top - rootRect.top + (pin.gameY / opts.gameHeight) * canvasRect.height;
    node.style.left = `${left}px`;
    node.style.top = `${top}px`;
    root.appendChild(node);
  }
}

export interface RestaurantChromeOptions {
  starCount: number;
  balanceSec: number;
  earnedTodaySec: number;
  dailyCapSec: number;
  /** False while time earning is paused: no balance chip and no earned-today progress. Defaults to true. */
  showTime?: boolean;
  /** False when the chrome kit draws the back button (docs/specs/home-h2.md). Defaults to true. */
  backButton?: boolean;
  /** False in a game migrated to tap-Bip help: no `hud-help` button. Defaults to true. */
  helpButton?: boolean;
  onBack: () => void;
  onHelp: () => void;
}

export type RestaurantHudValues = Pick<RestaurantChromeOptions, 'starCount' | 'balanceSec' | 'earnedTodaySec' | 'dailyCapSec'>;

/** Set text only when it changed, so the browser does not restart anything needlessly. */
function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

/** Top bar of the restaurant. Built once; update() touches only what changed. */
export class RestaurantHud {
  private readonly stars: HTMLElement;
  /** The count text inside the star chip (the icon stays put). */
  private readonly starsText: HTMLElement;
  private readonly balance: HTMLElement;
  /** The clock text inside the balance chip (the icon stays put). */
  private readonly balanceText: HTMLElement;
  private readonly fill: HTMLElement;

  constructor(root: HTMLElement, opts: RestaurantChromeOptions) {
    clear(root);
    // `shell-hud-bar` scopes the phone-portrait single-row layout (shell.css) to the game HUD, not the map or art-studio bars.
    // `is-kit`: the chrome kit's back button owns the top-left corner, so the bar starts to its right (shell.css).
    const bar = el('div', `shell-top-bar shell-hud-bar${opts.backButton === false ? ' is-kit' : ''}`);
    if (opts.backButton !== false) {
      const backBtn = el('button', 'shell-pill');
      iconLabel(backBtn, 'ui-back', '');
      backBtn.dataset.testid = 'hud-back';
      backBtn.addEventListener('click', opts.onBack);
      bar.appendChild(backBtn);
    }

    const progress = el('div', 'shell-progress');
    this.fill = el('div');
    progress.appendChild(this.fill);
    if (opts.showTime !== false) bar.appendChild(progress);

    const right = el('div', 'shell-row');
    right.style.gap = '1vmin';
    this.stars = el('span', 'shell-pill');
    this.starsText = iconLabel(this.stars, 'fx-star', '');
    this.stars.dataset.testid = 'star-count';
    right.appendChild(this.stars);
    this.balance = el('span', 'shell-pill');
    this.balanceText = iconLabel(this.balance, 'hud-time', '');
    this.balance.dataset.testid = 'leisure-balance';
    if (opts.showTime !== false) right.appendChild(this.balance);
    if (opts.helpButton !== false) {
      const helpBtn = el('button', 'shell-pill');
      iconLabel(helpBtn, 'hud-help', heStrings.restaurant.helpButton);
      helpBtn.dataset.testid = 'hud-help';
      helpBtn.addEventListener('click', opts.onHelp);
      right.appendChild(helpBtn);
    }
    bar.appendChild(right);
    root.appendChild(bar);
    this.update(opts);
  }

  update(values: Partial<RestaurantHudValues>): void {
    if (values.starCount !== undefined) setText(this.starsText, String(values.starCount));
    if (values.balanceSec !== undefined) setText(this.balanceText, formatClock(values.balanceSec));
    if (values.earnedTodaySec !== undefined && values.dailyCapSec !== undefined) {
      const width = `${Math.min(100, (values.earnedTodaySec / Math.max(1, values.dailyCapSec)) * 100)}%`;
      if (this.fill.style.width !== width) this.fill.style.width = width;
    }
  }
}

export function showToast(root: HTMLElement, text: string): void {
  const toast = el('div', 'shell-pill', text);
  toast.style.position = 'absolute';
  toast.style.top = '50%';
  toast.style.left = '50%';
  toast.style.transform = 'translate(-50%, -50%)';
  toast.style.fontSize = 'clamp(18px, 4vmin, 32px)';
  root.appendChild(toast);
  window.setTimeout(() => toast.remove(), 1400);
}

/** Optional page-CSS-pixel rectangle the help overlay must not cover (e.g. the speaker button). */
export interface HelpOverlayAvoid {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Returns `close()`: the same as a tap outside the card (removes it, then `onClose`); used by system Back. */
export function showHelpOverlay(root: HTMLElement, text: string, onClose: () => void, avoid?: HelpOverlayAvoid): () => void {
  const overlay = el('div', 'shell-help-overlay');
  // The overlay (outside the card) is the close target, so it carries the close test id.
  overlay.dataset.testid = 'help-card-close';
  if (avoid) {
    const gap = 12;
    const rootBox = root.getBoundingClientRect();
    const top = Math.max(0, avoid.y + avoid.height + gap - rootBox.top);
    overlay.style.top = `${top}px`;
  }
  const card = el('div', 'shell-card', text);
  card.dataset.testid = 'help-card';
  // The card sets its own direction from the text: French help must not inherit rtl/he from #shell-root.
  card.dir = /[\u0590-\u05ff]/.test(text) ? 'rtl' : 'ltr';
  card.lang = card.dir === 'rtl' ? 'he' : 'fr';
  // "Tap anywhere outside the card closes"; a tap on the card itself must not close it.
  card.addEventListener('click', (event) => event.stopPropagation());
  overlay.appendChild(card);
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    overlay.remove();
    onClose();
  };
  overlay.addEventListener('click', close);
  root.appendChild(overlay);
  return close;
}

export interface BubblesChromeOptions {
  balanceSec: number;
  low: boolean;
  /** False while time earning is paused: no countdown chip is shown. Defaults to true. */
  showTime?: boolean;
  onBack: () => void;
}

/** Bubbles top bar. Built once; update() changes only the countdown text and low flag. */
export class BubblesHud {
  private readonly countdown: HTMLElement;
  private readonly countdownText: HTMLElement;

  constructor(root: HTMLElement, opts: BubblesChromeOptions) {
    clear(root);
    const bar = el('div', 'shell-top-bar');
    const backBtn = el('button', 'shell-pill');
    iconLabel(backBtn, 'ui-back', '');
    backBtn.dataset.testid = 'hud-back';
    backBtn.addEventListener('click', opts.onBack);
    bar.appendChild(backBtn);
    this.countdown = el('span', 'shell-countdown');
    this.countdownText = iconLabel(this.countdown, 'hud-time', '');
    this.countdown.dataset.testid = 'bubbles-countdown';
    if (opts.showTime !== false) bar.appendChild(this.countdown);
    root.appendChild(bar);
    this.update(opts);
  }

  update(values: Pick<BubblesChromeOptions, 'balanceSec' | 'low'>): void {
    setText(this.countdownText, formatClock(values.balanceSec));
    this.countdown.classList.toggle('low', values.low);
  }
}

export function renderBubblesEndScreen(root: HTMLElement, onRestaurant: () => void, onHome: () => void): void {
  const t = heStrings.bubbles;
  const screen = el('div', 'shell-fullscreen');
  screen.appendChild(el('h1', 'shell-title', t.endTitle));
  screen.appendChild(el('p', 'shell-title', t.endMessage));
  const row = el('div', 'shell-row');
  const toRestaurant = el('button', 'shell-btn');
  iconLabel(toRestaurant, 'hud-restaurant', t.goToRestaurant);
  toRestaurant.addEventListener('click', onRestaurant);
  const toHome = el('button', 'shell-btn');
  iconLabel(toHome, 'hud-home', t.goHome);
  toHome.addEventListener('click', onHome);
  row.appendChild(toRestaurant);
  row.appendChild(toHome);
  screen.appendChild(row);
  root.appendChild(screen);
}

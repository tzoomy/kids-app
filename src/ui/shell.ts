import { el } from './dom';
import { keepPressesFromPhaser } from './pressGuard';
import { renderProfileSelect, type ProfileSelectEntry } from './profileSelect';
import { renderCredits } from './credits';
import type { CreditItem } from '../content/credits';
import { renderParentGate, renderParentSettings, type ParentSettingsCallbacks, type ParentSettingsView } from './parent';
import {
  renderMapChrome,
  renderMapPins,
  renderHomeChrome,
  type HomeChromeOptions,
  RestaurantHud,
  BubblesHud,
  showHelpOverlay,
  type HelpOverlayAvoid,
  renderBubblesEndScreen,
  showToast,
  type MapChromeOptions,
  type RestaurantChromeOptions,
  type BubblesChromeOptions,
  type RestaurantHudValues,
} from './hud';
import { ColouringHud, renderColouringEndScreen, type ColouringChromeOptions } from './colouringChrome';
import { StickerBoardHud, type StickerBoardChromeOptions } from './stickerBoardChrome';
import { renderGamePicker, type GamePickerOptions } from './picker/gamePicker';
import { WardrobeHud, showWardrobeUnlockToast, type WardrobeChromeOptions } from './wardrobeChrome';
import type { AppState } from '../core/storage/schema';
import { BackSlots, ROOT_BACK, type BackEntry } from '../game/backNav';

/**
 * Owns the Hebrew RTL DOM overlay. Phaser canvas handles game shapes/animation only;
 * every piece of Hebrew/bidi/EN/FR text lives here (Chrome Android canvas BiDi bugs).
 */
export class AppShell {
  private readonly overlayRoot: HTMLElement;
  private readonly chromeRoot: HTMLElement;
  private readonly pickerRoot: HTMLElement;
  /** Own root, so chrome repaints and scene changes never wipe the wardrobe unlock toast. */
  private readonly toastRoot: HTMLElement;
  private restaurantHud?: RestaurantHud;
  private bubblesHud?: BubblesHud;
  private colouringHud?: ColouringHud;
  private stickerBoardHud?: StickerBoardHud;
  private wardrobeHud?: WardrobeHud;
  /** System Back registry (src/game/backNav.ts): each screen registers the same callback as its visible back button. */
  readonly back = new BackSlots();

  constructor(private readonly root: HTMLElement) {
    this.overlayRoot = el('div', 'shell-overlay');
    this.chromeRoot = el('div', 'shell-chrome');
    // Own root, so map-chrome repaints (resize) never wipe an open picker.
    this.pickerRoot = el('div', 'shell-picker-root');
    this.toastRoot = el('div', 'shell-toast-root');
    this.root.replaceChildren(this.overlayRoot, this.chromeRoot, this.pickerRoot, this.toastRoot);
    // Every screen, picker, top bar and toast mounts under this root, over the canvas: none of their presses may tap the game underneath.
    keepPressesFromPhaser(this.root);
  }

  /**
   * A HUD builder wipes the chrome root (so any help card with it) and, when it draws a back button, registers that button's
   * callback for system Back. With no back button (the chrome kit draws it, and the kit scene owns the slot) only a stale
   * shell-registered entry of the previous screen is dropped; a scene-owned entry is kept, since kit scenes rebuild the HUD on refresh.
   */
  private registerHudBack(onBack: (() => void) | null): void {
    this.back.clear('help');
    if (onBack) this.back.set('scene', { id: 'hud-back', run: onBack });
    else if (this.back.get('scene')?.owner === undefined) this.back.clear('scene');
  }

  /** Wardrobe chrome (back button and item buttons). Replaces any other chrome. */
  setWardrobeChrome(opts: WardrobeChromeOptions): WardrobeHud {
    this.clearOverlay();
    this.registerHudBack(opts.onBack);
    this.restaurantHud = undefined;
    this.bubblesHud = undefined;
    this.colouringHud = undefined;
    this.stickerBoardHud = undefined;
    this.wardrobeHud = new WardrobeHud(this.chromeRoot, opts);
    return this.wardrobeHud;
  }

  /** In-place update of the item buttons' locked and worn flags. */
  updateWardrobeChrome(items: Parameters<WardrobeHud['update']>[0]): void {
    this.wardrobeHud?.update(items);
  }

  /** "You got a new item!" toast for newly unlocked wardrobe items. */
  showWardrobeUnlockToast(itemIds: readonly string[]): void {
    showWardrobeUnlockToast(this.toastRoot, itemIds);
  }

  /** Opens the Language House game picker over the map. Replaces any picker already open. */
  showGamePicker(opts: GamePickerOptions): void {
    this.pickerRoot.replaceChildren(renderGamePicker(opts));
    this.back.set('picker', { id: 'game-picker', run: opts.onClose });
  }

  hideGamePicker(): void {
    this.pickerRoot.replaceChildren();
    this.back.clear('picker');
  }

  clearOverlay(): void {
    this.overlayRoot.replaceChildren();
    this.back.clear('overlay');
  }

  /** Registers the overlay screen's back action (the same callback as its visible back / cancel button). */
  private setOverlayBack(entry: BackEntry): void {
    this.back.set('overlay', entry);
  }

  clearChrome(): void {
    this.hideGamePicker();
    this.back.clear('help');
    this.back.clear('scene');
    this.restaurantHud = undefined;
    this.bubblesHud = undefined;
    this.colouringHud = undefined;
    this.stickerBoardHud = undefined;
    this.wardrobeHud = undefined;
    this.chromeRoot.replaceChildren();
  }

  showProfileSelect(
    entries: ProfileSelectEntry[],
    onPick: (id: string) => void,
    onParent: () => void,
  ): void {
    this.clearChrome();
    renderProfileSelect(this.overlayRoot, entries, onPick, onParent);
    this.setOverlayBack(ROOT_BACK);
  }

  showParentGate(onSuccess: () => void, onCancel: () => void): void {
    this.clearChrome();
    renderParentGate(this.overlayRoot, onSuccess, onCancel);
    this.setOverlayBack({ id: 'parent-gate', run: onCancel });
  }

  showCredits(items: readonly CreditItem[], onBack: () => void): void {
    this.clearChrome();
    renderCredits(this.overlayRoot, items, onBack);
    this.setOverlayBack({ id: 'credits', run: onBack });
  }

  showParentSettings(state: AppState, callbacks: ParentSettingsCallbacks, view?: ParentSettingsView): void {
    this.clearChrome();
    // The main page registers save-and-close (owner decision Q2), a child's profile page registers its own back (to the main page).
    renderParentSettings(this.overlayRoot, state, callbacks, view, (id, run) => this.setOverlayBack({ id, run }));
  }

  setMapChrome(opts: MapChromeOptions): void {
    this.restaurantHud = undefined;
    this.bubblesHud = undefined;
    this.colouringHud = undefined;
    this.stickerBoardHud = undefined;
    this.wardrobeHud = undefined;
    this.clearOverlay();
    renderMapChrome(this.chromeRoot, opts);
    this.back.clear('help');
    // The games room's egg button (back to the workshop).
    if (opts.onMysteryEgg) this.back.set('scene', { id: 'games-room', run: opts.onMysteryEgg });
  }

  setHomeChrome(opts: HomeChromeOptions): void {
    this.restaurantHud = undefined;
    this.bubblesHud = undefined;
    this.colouringHud = undefined;
    this.stickerBoardHud = undefined;
    this.wardrobeHud = undefined;
    this.clearOverlay();
    renderHomeChrome(this.chromeRoot, opts);
    this.back.clear('help');
  }

  /**
   * Shows or hides the home top bar (parent button, balance chip) without rebuilding it, so the home's intro and entry slides are not
   * covered by it. Not `clearChrome()`: that would also drop the scene's system Back entry. Does nothing when no home bar is mounted.
   */
  setHomeChromeVisible(visible: boolean): void {
    const bar = this.chromeRoot.querySelector<HTMLElement>('[data-testid="home-chrome"]');
    if (bar) bar.style.display = visible ? '' : 'none';
  }

  /**
   * Repositions the map's world pins (they follow the canvas rect) without rebuilding the rest of the map chrome, so a resize never
   * replaces the top-bar buttons under a finger.
   */
  updateMapPins(opts: Pick<MapChromeOptions, 'pins' | 'canvas' | 'gameWidth' | 'gameHeight'>): void {
    renderMapPins(this.chromeRoot, opts);
  }

  setRestaurantChrome(opts: RestaurantChromeOptions): void {
    this.clearOverlay();
    this.bubblesHud = undefined;
    this.restaurantHud = new RestaurantHud(this.chromeRoot, opts);
    this.registerHudBack(opts.backButton === false ? null : opts.onBack);
  }

  /** In-place HUD update; only changed values touch the DOM, so the help card survives. */
  updateRestaurantChrome(values: Partial<RestaurantHudValues>): void {
    this.restaurantHud?.update(values);
  }

  /** Centre of the star pill in client coordinates, or undefined when it is not on screen. */
  starPillRect(): DOMRect | undefined {
    return this.chromeRoot.querySelector<HTMLElement>('[data-testid="star-count"]')?.getBoundingClientRect();
  }

  /** Short scale bump on the star pill after a star arrives. */
  bumpStarPill(peak: number): void {
    const pill = this.chromeRoot.querySelector<HTMLElement>('[data-testid="star-count"]');
    if (!pill || typeof pill.animate !== 'function') return;
    pill.animate([{ transform: 'scale(1)' }, { transform: `scale(${peak})` }, { transform: 'scale(1)' }], {
      duration: 420,
      easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)',
    });
  }

  showHelp(text: string, onClose: () => void, avoid?: HelpOverlayAvoid): void {
    const close = showHelpOverlay(
      this.chromeRoot,
      text,
      () => {
        this.back.clear('help');
        onClose();
      },
      avoid,
    );
    this.back.set('help', { id: 'help-card', run: close });
  }

  setBubblesChrome(opts: BubblesChromeOptions): void {
    this.clearOverlay();
    this.restaurantHud = undefined;
    this.bubblesHud = new BubblesHud(this.chromeRoot, opts);
    this.registerHudBack(opts.onBack);
  }

  updateBubblesChrome(values: Pick<BubblesChromeOptions, 'balanceSec' | 'low'>): void {
    this.bubblesHud?.update(values);
  }

  showBubblesEndScreen(onRestaurant: () => void, onHome: () => void): void {
    renderBubblesEndScreen(this.overlayRoot, onRestaurant, onHome);
    this.setOverlayBack({ id: 'end-screen', run: onHome });
  }

  /** Colouring Time chrome (top bar, tools, palette, page overlay). Replaces any other chrome. */
  setColouringChrome(opts: ColouringChromeOptions): ColouringHud {
    this.clearOverlay();
    this.restaurantHud = undefined;
    this.bubblesHud = undefined;
    this.colouringHud = new ColouringHud(this.chromeRoot, opts);
    this.registerHudBack(opts.onBack);
    return this.colouringHud;
  }

  /** Removes the colouring chrome so only the time-out screen stays interactive. */
  clearColouringChrome(): void {
    this.colouringHud?.destroy();
    this.colouringHud = undefined;
  }

  showColouringEndScreen(onHome: () => void): void {
    renderColouringEndScreen(this.overlayRoot, onHome);
    this.setOverlayBack({ id: 'end-screen', run: onHome });
  }

  /** Sticker Board chrome (top bar, board overlay, tray, backgrounds, crayons, tools, album). */
  setStickerBoardChrome(opts: StickerBoardChromeOptions): StickerBoardHud {
    this.clearOverlay();
    this.restaurantHud = undefined;
    this.bubblesHud = undefined;
    this.colouringHud = undefined;
    this.wardrobeHud = undefined;
    this.stickerBoardHud = new StickerBoardHud(this.chromeRoot, opts);
    this.registerHudBack(opts.onBack);
    return this.stickerBoardHud;
  }

  /** Removes the Sticker Board chrome. */
  clearStickerBoardChrome(): void {
    this.stickerBoardHud?.destroy();
    this.stickerBoardHud = undefined;
  }

  showToast(text: string): void {
    showToast(this.chromeRoot, text);
  }
}

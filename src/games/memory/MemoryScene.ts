// Memory Game scene (docs/specs/memory-game.md): a pair picker, then a grid of face-down cards. No timer, no fail, a gentle reward per pair.
import Phaser from 'phaser';
import type { AppContext } from '../../game/appContext';
import type { MemoryCardItem, MemoryPair } from '../../content/schema';
import { setAppScreen } from '../../pwa';
import { transitionTo } from '../../anim/transitions';
import { Juice } from '../../anim/juice';
import { createHintFloor, kitHudOptions } from '../../ui/chromeKit';
import { mountChromeKit, sceneKitPlacement, type ChromeKitHandle } from '../../ui/chromeKitOverlay';
import { makeButton, type EggButton } from '../mysteryEgg/ui';
import { gameRectToPageRect } from '../../testing/pageRect';
import {
  MemoryBoard,
  adjustSelection,
  buildDeck,
  isPairCount,
  nameLines,
  pairById,
  pairsOfKind,
  randomPairIds,
  relationLine,
  type MemoryCard,
  type MemoryMode,
  type MemoryPairCount,
} from './deck';
import { computeMemoryGrid, computePickerChrome, computePickerSlots, type MemoryGridLayout, type PickerChrome } from './layout';
import { loadMemoryProgress, saveMemoryProgress } from './progress';
import { MEMORY_CARD_BACK_KEY, deliveredMemoryArt, memoryArtUrl } from './artKeys';
import type { MemoryInfo, PageRect } from './memoryTypes';

const GAME_ID = 'memory-game';
const MISS_MS = 1000;
const FLIP_MS = 130;
const OUTLINE = 0x3b2a22;
const CREAM = 0xfff6e8;
const DEPTH = { ui: 8, cards: 10, overlay: 60 };
const TAP_SLOP = 12;

interface CardView {
  card: MemoryCard;
  container: Phaser.GameObjects.Container;
  back: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Container;
  size: number;
  x: number;
  y: number;
}

interface TextButton {
  container: Phaser.GameObjects.Container;
  gfx: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  enabled: boolean;
}

/** A replay arrow in the Workshop button style (green disc, white arrow). */
function drawReplayIcon(g: Phaser.GameObjects.Graphics, w: number, h: number): void {
  const r = Math.min(w, h) / 2;
  g.fillStyle(0x4caf50, 1);
  g.fillCircle(0, 0, r);
  g.lineStyle(6, 0x2e7d32, 1);
  g.strokeCircle(0, 0, r);
  g.lineStyle(Math.max(8, r * 0.16), 0xffffff, 1);
  g.beginPath();
  g.arc(0, 0, r * 0.45, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(230), false);
  g.strokePath();
  const a = Phaser.Math.DegToRad(-60);
  const tx = Math.cos(a) * r * 0.45;
  const ty = Math.sin(a) * r * 0.45;
  g.fillStyle(0xffffff, 1);
  g.fillTriangle(tx - r * 0.28, ty - r * 0.02, tx + r * 0.2, ty - r * 0.26, tx + r * 0.22, ty + r * 0.2);
}

const HE = {
  identical: 'זוגות זהים',
  related: 'זוגות ששייכים',
  prompt: 'כמה זוגות?',
  start: 'התחלה',
  surprise: 'הפתעה',
  choose: 'בחירה',
};

export class MemoryScene extends Phaser.Scene {
  private context!: AppContext;
  private session!: ReturnType<AppContext['createLearningSession']>;
  private visibilityHandler?: () => void;
  private kit?: ChromeKitHandle;
  private hintFloor = createHintFloor({ onDuck: () => this.context.audio.stopAll(), onResume: () => {} });
  private phase: 'picker' | 'play' = 'picker';
  private mode: MemoryMode = 'identical';
  private pairCount: MemoryPairCount = 4;
  private selected: string[] = [];
  private board: MemoryBoard | null = null;
  private layout: MemoryGridLayout | null = null;
  private views: CardView[] = [];
  private buttons: { next: EggButton | null; again: EggButton | null } = { next: null, again: null };
  private chooseBtn: TextButton | null = null;
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private pickerLayer: Phaser.GameObjects.Container | null = null;
  private scrollGrid: Phaser.GameObjects.Container | null = null;
  private scrollMaskGfx: Phaser.GameObjects.Graphics | null = null;
  private startBtn: TextButton | null = null;
  private surpriseBtn: TextButton | null = null;
  private pickerChrome: PickerChrome | null = null;
  private scrollY = 0;
  private scrollMin = 0;
  private drag: { y: number; orig: number; moved: boolean } | null = null;
  private rewards = 0;
  private generation = 0;
  private ready = false;
  private ended = false;
  private celebrating = false;
  private onPointerDown = (p: Phaser.Input.Pointer) => this.handlePointerDown(p);
  private onPointerMove = (p: Phaser.Input.Pointer) => this.handlePointerMove(p);
  private onPointerUp = (p: Phaser.Input.Pointer) => this.handlePointerUp(p);
  private onWheel = (
    pointer: Phaser.Input.Pointer,
    _currentlyOver: Phaser.GameObjects.GameObject[],
    _dx: number,
    dy: number,
  ) => this.handleWheel(pointer, dy);

  constructor() {
    super('MemoryScene');
  }

  preload(): void {
    const base = import.meta.env.BASE_URL;
    for (const id of deliveredMemoryArt()) {
      if (!this.textures.exists(id)) this.load.image(id, base + memoryArtUrl(id));
    }
  }

  create(): void {
    setAppScreen('memory-game');
    this.context = this.game.registry.get('appContext') as AppContext;
    this.resetFlags();
    this.views = [];
    this.overlay = [];
    this.buttons = { next: null, again: null };

    this.session = this.context.createLearningSession();
    this.session.start();
    this.visibilityHandler = () => {
      this.session.setHidden(document.hidden);
      if (document.hidden) this.context.audio.stopAll();
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        this.session.tick(1);
        this.context.store.persist();
        this.updateHud();
      },
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());

    this.cameras.main.setBackgroundColor('#fde9d9');
    this.buildHud();
    this.kit = mountChromeKit(this, {
      gameId: GAME_ID,
      audio: this.context.audio,
      onBack: () => this.goBack(),
      onBipTap: () => this.session.reportInteraction(),
      onHintStart: () => this.hintFloor.start(),
      onHintEnd: () => this.hintFloor.end(),
      hintAllowed: () => this.phase === 'play' && !this.ended && !this.celebrating,
    });

    this.input.on('pointerdown', this.onPointerDown);
    this.input.on('pointermove', this.onPointerMove);
    this.input.on('pointerup', this.onPointerUp);
    this.input.on('wheel', this.onWheel);

    this.restoreOrRandomize();
    this.showPicker();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    window.__GAME_READY__ = true;
  }

  private cleanup(): void {
    this.generation++;
    this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.input.off('pointerdown', this.onPointerDown);
    this.input.off('pointermove', this.onPointerMove);
    this.input.off('pointerup', this.onPointerUp);
    this.input.off('wheel', this.onWheel);
    this.clearPicker();
    this.clearPlay();
    this.kit?.destroy();
    this.kit = undefined;
    if (this.visibilityHandler) document.removeEventListener('visibilitychange', this.visibilityHandler);
    this.context.audio.stopAll();
    this.session.exit();
  }

  private resetFlags(): void {
    this.ended = false;
    this.celebrating = false;
    this.ready = false;
    this.rewards = 0;
    this.generation++;
  }

  private pairs(): MemoryPair[] {
    return this.context.content.memory.pairs;
  }

  private modePairs(): MemoryPair[] {
    return pairsOfKind(this.pairs(), this.mode);
  }

  private progress() {
    return loadMemoryProgress(window.localStorage, this.context.requireProfileId());
  }

  private persist(): void {
    saveMemoryProgress(window.localStorage, this.context.requireProfileId(), this.pairCount, this.selected, this.mode);
  }

  private restoreOrRandomize(): void {
    const saved = this.progress();
    this.mode = saved.mode;
    const ids = new Set(this.modePairs().map((p) => p.id));
    const count = isPairCount(saved.pairCount) ? saved.pairCount : 4;
    const selected = saved.selected.filter((id) => ids.has(id));
    this.pairCount = count;
    this.selected = selected.length === count ? selected : randomPairIds(this.modePairs(), count, Math.floor(Math.random() * 2 ** 31));
    this.persist();
  }

  private profileState() {
    return this.context.store.getProfileState(this.context.requireProfileId(), new Date(this.context.nowMs()));
  }

  private buildHud(): void {
    const state = this.profileState();
    const settings = this.context.store.getState().settings;
    this.context.shell.setRestaurantChrome(
      kitHudOptions({
        starCount: state.stars,
        balanceSec: state.balanceSec,
        earnedTodaySec: state.earnedTodaySec,
        dailyCapSec: settings.dailyEarnCapMinutes * 60,
        timeEarningEnabled: this.context.isTimeEarningEnabled(),
      }),
    );
  }

  private updateHud(): void {
    const state = this.profileState();
    const settings = this.context.store.getState().settings;
    this.context.shell.updateRestaurantChrome({
      balanceSec: state.balanceSec,
      earnedTodaySec: state.earnedTodaySec,
      dailyCapSec: settings.dailyEarnCapMinutes * 60,
    });
  }

  private goBack(): void {
    this.context.audio.stopAll();
    this.context.store.persist();
    if (this.phase === 'play') {
      this.showPicker();
      return;
    }
    transitionTo(this, 'MapScene', { style: 'iris' });
  }

  private onResize(): void {
    if (this.phase === 'picker') this.layoutPicker();
    else if (this.board) this.layoutCards(true);
  }

  // ------------------------------------------------------------------ picker

  private showPicker(): void {
    this.resetFlags();
    this.phase = 'picker';
    this.clearPlay();
    this.context.audio.stopAll();
    this.layoutPicker();
    this.events.once(Phaser.Scenes.Events.UPDATE, () => {
      this.ready = true;
    });
  }

  private clearPicker(): void {
    this.scrollGrid?.clearMask(true);
    this.scrollMaskGfx?.destroy();
    this.scrollMaskGfx = null;
    this.pickerLayer?.destroy(true);
    this.pickerLayer = null;
    this.scrollGrid = null;
    this.startBtn = null;
    this.surpriseBtn = null;
    this.pickerChrome = null;
    this.drag = null;
  }

  /**
   * The canvas CSS scale (computed like the kit overlay's --kit-back-reach, chromeKitOverlay syncCanvasInset) and how far the
   * DOM top bar beside the kit back button (the star pill, plus the time chips when they show) reaches right and down, in
   * game px from the canvas's top-left. `right` and `bottom` are undefined when there is no measurable DOM bar.
   */
  private measureHud(): { cssScale: number; right?: number; bottom?: number } {
    const box = this.game.canvas.getBoundingClientRect();
    const cssScale = box.width > 0 && this.scale.width > 0 ? box.width / this.scale.width : 1;
    const rects = [
      document.querySelector<HTMLElement>('.shell-top-bar.is-kit')?.getBoundingClientRect(),
      this.context.shell.starPillRect?.(),
    ].filter((r): r is DOMRect => !!r && r.width > 0 && r.height > 0);
    if (rects.length === 0) return { cssScale };
    return {
      cssScale,
      right: (Math.max(...rects.map((r) => r.right)) - box.left) / cssScale,
      bottom: (Math.max(...rects.map((r) => r.bottom)) - box.top) / cssScale,
    };
  }

  private layoutPicker(): void {
    this.clearPicker();
    const hud = this.measureHud();
    const chrome = computePickerChrome(
      this.scale.width,
      this.scale.height,
      sceneKitPlacement(this),
      this.context.isTimeEarningEnabled(),
      hud.cssScale,
      hud.right,
    );
    this.pickerChrome = chrome;
    const layer = this.add.container(0, 0).setDepth(DEPTH.ui);
    this.pickerLayer = layer;

    for (const kind of ['identical', 'related'] as const) {
      layer.add(this.makeModeCard(kind, chrome.modes[kind]));
    }

    const prompt = this.add
      .text(chrome.prompt.x, chrome.prompt.y, HE.prompt, {
        fontFamily: 'Noto Sans Hebrew, Noto Sans, sans-serif',
        fontStyle: 'bold',
        fontSize: `${chrome.prompt.font}px`,
        color: '#3b2a22',
        rtl: true,
      })
      .setOrigin(0.5);
    layer.add(prompt);

    const grid = this.add.container(chrome.scroll.x, chrome.scroll.y).setDepth(0);
    this.scrollGrid = grid;
    const pairs = this.modePairs();
    const packed = computePickerSlots(pairs.length, chrome.scroll);
    const contentH = packed.rows > 0 ? packed.slot[packed.slot.length - 1].y + packed.slot[packed.slot.length - 1].h / 2 : 0;
    this.scrollMin = Math.min(0, chrome.scroll.height - contentH);
    this.scrollY = Math.max(this.scrollMin, Math.min(0, this.scrollY));
    grid.y = chrome.scroll.y + this.scrollY;

    for (let i = 0; i < pairs.length; i++) {
      const pair = pairs[i];
      const slot = packed.slot[i];
      grid.add(this.makePairCell(pair, slot.x, slot.y, slot.w, slot.h));
    }
    layer.add(grid);

    const maskGfx = this.add.graphics().setVisible(false);
    maskGfx.fillStyle(0xffffff, 1);
    maskGfx.fillRect(chrome.scroll.x, chrome.scroll.y, chrome.scroll.width, chrome.scroll.height);
    this.scrollMaskGfx = maskGfx;
    grid.setMask(maskGfx.createGeometryMask());

    // Count chips and Start/Surprise are added after the grid so they sit above it in input order
    // (a GeometryMask clips drawing only; scrolled-off cells would otherwise swallow those taps).
    for (const c of chrome.counts) {
      const gfx = this.add.graphics();
      const on = c.count === this.pairCount;
      this.paintChip(gfx, c.size, on ? 0xffd43b : CREAM);
      const label = this.add
        .text(0, 0, String(c.count), {
          fontFamily: 'Noto Sans, sans-serif',
          fontStyle: 'bold',
          fontSize: `${Math.round(c.size * 0.46)}px`,
          color: '#3b2a22',
        })
        .setOrigin(0.5);
      const cell = this.add.container(c.x, c.y, [gfx, label]).setSize(c.size, c.size).setDepth(2).setInteractive({ useHandCursor: true });
      const count = c.count;
      cell.on('pointerup', () => {
        if (this.drag?.moved) return;
        this.setPairCount(count);
      });
      layer.add(cell);
    }

    this.surpriseBtn = this.makeTextButton(chrome.surprise.x, chrome.surprise.y, chrome.surprise.w, chrome.surprise.h, HE.surprise, 0xffc978, true, () =>
      this.surprise(),
    );
    this.startBtn = this.makeTextButton(
      chrome.start.x,
      chrome.start.y,
      chrome.start.w,
      chrome.start.h,
      HE.start,
      0x7dcc7a,
      this.selected.length === this.pairCount,
      () => this.onStart(),
    );
    this.surpriseBtn.container.setDepth(2);
    this.startBtn.container.setDepth(2);
    layer.add([this.surpriseBtn.container, this.startBtn.container]);
    layer.sort('depth');
    this.syncPickerHits();
  }

  /** GeometryMask does not clip input: cells scrolled outside the viewport must not stay interactive. */
  private syncPickerHits(): void {
    const area = this.pickerChrome?.scroll;
    const grid = this.scrollGrid;
    if (!area || !grid) return;
    for (const obj of grid.list) {
      const cell = obj as Phaser.GameObjects.Container;
      const hw = cell.width / 2;
      const hh = cell.height / 2;
      const left = grid.x + cell.x - hw;
      const right = grid.x + cell.x + hw;
      const top = grid.y + cell.y - hh;
      const bottom = grid.y + cell.y + hh;
      const visible = left < area.x + area.width && right > area.x && top < area.y + area.height && bottom > area.y;
      if (visible) {
        if (!cell.input) cell.setInteractive({ useHandCursor: true });
        else cell.input.enabled = true;
      } else if (cell.input) {
        cell.disableInteractive();
      }
    }
  }

  private paintChip(g: Phaser.GameObjects.Graphics, size: number, fill: number, glow = false): void {
    const r = size / 2;
    g.clear();
    if (glow) {
      g.fillStyle(0xffe066, 1);
      g.fillRoundedRect(-r - 5, -r - 5, size + 10, size + 10, size * 0.28);
    }
    g.fillStyle(0xb87d56, 1);
    g.fillRoundedRect(-r, -r + 4, size, size, size * 0.24);
    g.fillStyle(fill, 1);
    g.fillRoundedRect(-r, -r, size, size, size * 0.24);
    g.lineStyle(4, OUTLINE, 1);
    g.strokeRoundedRect(-r, -r, size, size, size * 0.24);
  }

  private makeModeCard(kind: MemoryMode, slot: { x: number; y: number; w: number; h: number }): Phaser.GameObjects.Container {
    const { x, y, w, h } = slot;
    const on = this.mode === kind;
    const gfx = this.add.graphics();
    const r = Math.min(w, h);
    if (on) {
      gfx.fillStyle(0xffe066, 1);
      gfx.fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, r * 0.22);
    }
    gfx.fillStyle(0xb87d56, 1);
    gfx.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, r * 0.2);
    gfx.fillStyle(on ? 0xfff1c2 : CREAM, 1);
    gfx.fillRoundedRect(-w / 2, -h / 2, w, h, r * 0.2);
    gfx.lineStyle(on ? 5 : 3, on ? 0xe6a817 : OUTLINE, 1);
    gfx.strokeRoundedRect(-w / 2, -h / 2, w, h, r * 0.2);
    const label = this.add
      .text(0, 0, HE[kind], {
        fontFamily: 'Noto Sans Hebrew, Noto Sans, sans-serif',
        fontStyle: 'bold',
        fontSize: `${Math.round(Math.min(h * 0.42, w * 0.14, 26))}px`,
        color: '#3b2a22',
        rtl: true,
      })
      .setOrigin(0.5);
    const cell = this.add.container(x, y, [gfx, label]).setSize(w, h).setDepth(2).setInteractive({ useHandCursor: true });
    cell.on('pointerup', () => {
      if (this.drag?.moved) return;
      this.setMode(kind);
    });
    return cell;
  }

  private makePairCell(pair: MemoryPair, x: number, y: number, w: number, h: number): Phaser.GameObjects.Container {
    const selected = this.selected.includes(pair.id);
    const gfx = this.add.graphics();
    const r = Math.min(w, h);
    if (selected) {
      gfx.fillStyle(0xffe066, 1);
      gfx.fillRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, r * 0.16);
    }
    gfx.fillStyle(0xb87d56, 1);
    gfx.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, r * 0.14);
    gfx.fillStyle(selected ? 0xfff1c2 : CREAM, 1);
    gfx.fillRoundedRect(-w / 2, -h / 2, w, h, r * 0.14);
    gfx.lineStyle(selected ? 5 : 3, selected ? 0xe6a817 : OUTLINE, 1);
    gfx.strokeRoundedRect(-w / 2, -h / 2, w, h, r * 0.14);

    const cell = this.add.container(x, y, [gfx]);
    const faceSize = pair.kind === 'identical' ? Math.min(w * 0.62, h * 0.72) : Math.min(w * 0.4, h * 0.7);
    if (pair.kind === 'identical') {
      cell.add(this.drawFace(0, -2, faceSize, pair.faces[0]));
    } else {
      const gap = Math.max(6, w * 0.04);
      cell.add(this.drawFace(-faceSize / 2 - gap / 2, -2, faceSize, pair.faces[0]));
      cell.add(this.drawFace(faceSize / 2 + gap / 2, -2, faceSize, pair.faces[1]));
    }
    if (selected) {
      const badgeR = Math.max(10, Math.round(Math.min(w, h) * 0.11));
      const bx = w / 2 - badgeR - 6;
      const by = -h / 2 + badgeR + 6;
      const badge = this.add.graphics();
      badge.fillStyle(0x4caf50, 1);
      badge.fillCircle(bx, by, badgeR);
      badge.lineStyle(2, OUTLINE, 1);
      badge.strokeCircle(bx, by, badgeR);
      badge.lineStyle(Math.max(3, badgeR * 0.28), 0xffffff, 1);
      badge.beginPath();
      badge.moveTo(bx - badgeR * 0.45, by);
      badge.lineTo(bx - badgeR * 0.1, by + badgeR * 0.35);
      badge.lineTo(bx + badgeR * 0.5, by - badgeR * 0.35);
      badge.strokePath();
      cell.add(badge);
    }
    cell.setSize(w, h);
    cell.setInteractive({ useHandCursor: true });
    const id = pair.id;
    cell.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.drag?.moved) return;
      if (!this.pointerInScroll(p)) return;
      this.togglePair(id, cell);
    });
    return cell;
  }

  private setMode(mode: MemoryMode): void {
    if (mode === this.mode) return;
    this.context.sfx.tap();
    this.session.reportInteraction();
    this.mode = mode;
    this.scrollY = 0;
    this.selected = adjustSelection(this.modePairs(), this.selected, this.pairCount, Math.floor(Math.random() * 2 ** 31));
    this.persist();
    this.layoutPicker();
  }

  private setPairCount(count: MemoryPairCount): void {
    if (count === this.pairCount) return;
    this.context.sfx.tap();
    this.session.reportInteraction();
    this.pairCount = count;
    this.selected = adjustSelection(this.modePairs(), this.selected, count, Math.floor(Math.random() * 2 ** 31));
    this.persist();
    this.layoutPicker();
  }

  private surprise(): void {
    this.context.sfx.tap();
    this.session.reportInteraction();
    this.selected = randomPairIds(this.modePairs(), this.pairCount, Math.floor(Math.random() * 2 ** 31));
    this.persist();
    this.layoutPicker();
  }

  private togglePair(id: string, cell?: Phaser.GameObjects.Container): void {
    if (!this.selected.includes(id) && this.selected.length >= this.pairCount) {
      this.feedbackSelectionFull(cell);
      return;
    }
    this.context.sfx.tap();
    this.session.reportInteraction();
    this.selected = this.selected.includes(id) ? this.selected.filter((x) => x !== id) : [...this.selected, id];
    this.persist();
    this.layoutPicker();
  }

  /** A gentle shake when the child taps another pair but already has N selected. */
  private feedbackSelectionFull(cell?: Phaser.GameObjects.Container): void {
    this.session.reportInteraction();
    const target = cell ?? this.startBtn?.container;
    if (!target) return;
    this.tweens.killTweensOf(target);
    const x = target.x;
    this.tweens.add({
      targets: target,
      x: x + 8,
      duration: 50,
      yoyo: true,
      repeat: 2,
      onComplete: () => target.setX(x),
    });
  }

  private onStart(): void {
    if (this.selected.length !== this.pairCount) return;
    this.context.sfx.tap();
    this.session.reportInteraction();
    this.persist();
    this.startRound();
  }

  private pointerInScroll(p: Phaser.Input.Pointer): boolean {
    const a = this.pickerChrome?.scroll;
    if (!a) return false;
    const pt = this.cameras.main.getWorldPoint(p.x, p.y);
    return pt.x >= a.x && pt.x <= a.x + a.width && pt.y >= a.y && pt.y <= a.y + a.height;
  }

  private handlePointerDown(p: Phaser.Input.Pointer): void {
    if (this.phase !== 'picker' || !this.pointerInScroll(p)) return;
    this.drag = { y: p.y, orig: this.scrollY, moved: false };
  }

  private handlePointerMove(p: Phaser.Input.Pointer): void {
    if (this.phase !== 'picker' || !this.drag || !p.isDown) return;
    const dy = p.y - this.drag.y;
    if (Math.abs(dy) > TAP_SLOP) this.drag.moved = true;
    if (this.drag.moved) this.setScroll(this.drag.orig + dy);
  }

  private handlePointerUp(_p: Phaser.Input.Pointer): void {
    if (!this.drag) return;
    const moved = this.drag.moved;
    // Keep the moved flag for the same tick so a cell's pointerup can ignore a drag.
    this.time.delayedCall(0, () => {
      if (this.drag && !this.drag.moved) this.drag = null;
    });
    if (!moved) this.drag = null;
    else this.drag = { y: 0, orig: this.scrollY, moved: true };
    this.time.delayedCall(40, () => {
      if (this.drag?.moved) this.drag = null;
    });
  }

  private handleWheel(pointer: Phaser.Input.Pointer, dy: number): void {
    if (this.phase !== 'picker' || !this.pointerInScroll(pointer)) return;
    this.setScroll(this.scrollY - dy);
  }

  private setScroll(y: number): void {
    this.scrollY = Math.max(this.scrollMin, Math.min(0, y));
    if (this.scrollGrid && this.pickerChrome) this.scrollGrid.y = this.pickerChrome.scroll.y + this.scrollY;
    this.syncPickerHits();
  }

  // ------------------------------------------------------------------ play

  private startRound(): void {
    this.resetFlags();
    this.phase = 'play';
    this.clearOverlay();
    this.clearPicker();
    this.context.audio.stopAll();
    const seed = Math.floor(Math.random() * 2 ** 31);
    this.board = new MemoryBoard(buildDeck(this.pairs(), this.selected, seed));
    this.layoutCards(false);
    this.events.once(Phaser.Scenes.Events.UPDATE, () => {
      this.ready = true;
    });
  }

  private clearPlay(): void {
    this.clearOverlay();
    for (const v of this.views) v.container.destroy();
    this.views = [];
    this.board = null;
    this.layout = null;
  }

  private layoutCards(keepState: boolean): void {
    if (!this.board) return;
    this.layout = computeMemoryGrid(
      this.board.cards.length,
      this.scale.width,
      this.scale.height,
      sceneKitPlacement(this),
      this.measureHud().bottom,
    );
    if (!keepState || this.views.length !== this.board.cards.length) {
      for (const v of this.views) v.container.destroy();
      this.views = this.board.cards.map((card, i) => this.makeCard(card, this.layout!.slots[i]));
    }
    this.views.forEach((v, i) => {
      const s = this.layout!.slots[i];
      v.x = s.x;
      v.y = s.y;
      v.size = s.size;
      v.container.setPosition(s.x, s.y);
      this.fitCard(v);
    });
    if (this.ended) this.showEndButtons();
  }

  private makeCard(card: MemoryCard, slot: { x: number; y: number; size: number }): CardView {
    const container = this.add.container(slot.x, slot.y).setDepth(DEPTH.cards);
    const back = this.add.container(0, 0);
    const face = this.add.container(0, 0);
    face.setVisible(false);
    container.add([back, face]);
    container.setSize(slot.size, slot.size);
    container.setInteractive({ useHandCursor: true });
    const view: CardView = { card, container, back, face, size: slot.size, x: slot.x, y: slot.y };
    container.on('pointerdown', () => this.onCard(card.index));
    if (this.board && this.board.status(card.index) !== 'down') {
      back.setVisible(false);
      face.setVisible(true);
    }
    return view;
  }

  /** A plain rounded card: cream (or another fill) and a dark outline — the frame drawn in code, no illustration. */
  private plainCard(size: number, fill: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    const r = size / 2;
    g.fillStyle(0xb87d56, 1);
    g.fillRoundedRect(-r, -r + size * 0.04, size, size, size * 0.18);
    g.fillStyle(fill, 1);
    g.fillRoundedRect(-r, -r, size, size, size * 0.18);
    g.lineStyle(Math.max(3, size * 0.03), OUTLINE, 1);
    g.strokeRoundedRect(-r, -r, size, size, size * 0.18);
    return g;
  }

  /** A face (or picker thumbnail): cream frame, then the subject WebP or the French name. */
  private drawFace(x: number, y: number, size: number, item: MemoryCardItem): Phaser.GameObjects.Container {
    const wrap = this.add.container(x, y, [this.plainCard(size, CREAM)]);
    if (this.textures.exists(item.art)) {
      wrap.add(this.add.image(0, -size * 0.02, item.art).setDisplaySize(size * 0.72, size * 0.72));
    } else {
      wrap.add(
        this.add
          .text(0, 0, item.fr, {
            fontFamily: 'Noto Sans, sans-serif',
            fontStyle: 'bold',
            fontSize: `${Math.max(12, Math.round(size * 0.2))}px`,
            color: '#3b2a22',
            align: 'center',
            wordWrap: { width: size * 0.86 },
          })
          .setOrigin(0.5),
      );
    }
    return wrap;
  }

  private fitCard(v: CardView): void {
    v.back.removeAll(true);
    v.face.removeAll(true);
    const size = v.size;
    if (this.textures.exists(MEMORY_CARD_BACK_KEY)) {
      v.back.add(this.add.image(0, 0, MEMORY_CARD_BACK_KEY).setDisplaySize(size, size));
    } else {
      v.back.add(this.plainCard(size, 0x9db7ff));
    }
    v.face.add(this.drawFace(0, 0, size, v.card.item));
    v.container.setSize(size, size);
    (v.container.input?.hitArea as Phaser.Geom.Rectangle | undefined)?.setSize(size, size);
  }

  private onCard(index: number): void {
    if (!this.ready || this.ended || this.celebrating || !this.board) return;
    const result = this.board.pick(index);
    if (result.kind === 'ignored') return;
    this.session.reportInteraction();
    this.context.sfx.tap();
    this.flip(index, true);
    this.speakCard(index);
    if (result.kind === 'miss') {
      const token = this.generation;
      this.time.delayedCall(MISS_MS, () => {
        if (token !== this.generation) return;
        const pair = this.board?.settle();
        if (pair) pair.forEach((i) => this.flip(i, false));
      });
    } else if (result.kind === 'match') {
      const pair = pairById(this.pairs(), this.board.cards[index].pairId);
      const relation = pair && relationLine(pair);
      // Queued after this card's FR + HE names (AC-18); the next flip's play() drops it if the child is already on.
      if (relation) void this.context.audio.play({ ...relation, afterCurrent: true });
      this.onMatch(result.a, result.b, result.complete);
    }
  }

  /** Flips a card. Kills any in-flight tween on it first so a tap mid-flip after a miss cannot race two tweens. */
  private flip(index: number, up: boolean): void {
    const v = this.views[index];
    if (!v) return;
    this.tweens.killTweensOf(v.container);
    v.container.setScale(1);
    this.tweens.add({
      targets: v.container,
      scaleX: 0,
      duration: FLIP_MS,
      onComplete: () => {
        if (!v.container.active) return;
        v.back.setVisible(!up);
        v.face.setVisible(up);
        this.tweens.add({ targets: v.container, scaleX: 1, duration: FLIP_MS });
      },
    });
  }

  private onMatch(a: number, b: number, complete: boolean): void {
    const token = this.generation;
    if (complete) this.celebrating = true;
    this.time.delayedCall(FLIP_MS * 2 + 40, () => {
      if (token !== this.generation) return;
      this.rewards++;
      this.context.sfx.pop();
      const juice = Juice.for(this);
      for (const i of [a, b]) {
        const v = this.views[i];
        this.tweens.killTweensOf(v.container);
        v.container.setScale(1);
        juice.burst('sparkle', v.x, v.y);
        this.tweens.add({ targets: v.container, scaleX: 1.12, scaleY: 1.12, duration: 160, yoyo: true });
      }
      if (complete) this.time.delayedCall(900, () => token === this.generation && this.onRoundComplete());
    });
  }

  /**
   * Says the face-up card's name, French then Hebrew (AC-14). The French play() interrupts the previous card and drops
   * its queued Hebrew name or relation sentence, so a fast second flip never stacks stale audio; the Hebrew waits its turn.
   */
  private speakCard(index: number): void {
    const card = this.board?.cards[index];
    if (!card) return;
    nameLines(card.item).forEach((line, i) => void this.context.audio.play(i === 0 ? line : { ...line, afterCurrent: true }));
  }

  private onRoundComplete(): void {
    this.ended = true;
    this.celebrating = false;
    this.context.sfx.yay();
    this.session.complete();
    this.context.recordCompletedRound('memory-world', 'memory-game');
    const state = this.profileState();
    state.stars++;
    this.context.store.persist();
    this.context.shell.updateRestaurantChrome({ starCount: state.stars });
    // The star pill may have gained a digit: re-reserve the picker row after it.
    if (this.phase === 'picker') this.layoutPicker();
    const juice = Juice.for(this);
    juice.burst('confetti', this.scale.width / 2, this.scale.height * 0.4);
    juice.burst('star', this.scale.width / 2, this.scale.height * 0.4);
    // Queued so the last names and relation sentence are not clipped.
    void this.context.audio.play({ lineId: 'memory.praise.fr', lang: 'fr', text: 'Bravo !', afterCurrent: true });
    for (const v of this.views) v.container.setAlpha(0.35);
    this.showEndButtons();
  }

  private clearOverlay(): void {
    this.buttons.next?.container.destroy();
    this.buttons.again?.container.destroy();
    this.chooseBtn?.container.destroy();
    this.buttons = { next: null, again: null };
    this.chooseBtn = null;
    this.overlay.forEach((o) => o.destroy());
    this.overlay = [];
  }

  private showEndButtons(): void {
    this.clearOverlay();
    if (!this.layout) return;
    const kit = sceneKitPlacement(this);
    const size = Math.max(150, kit.back.size);
    const cx = this.scale.width / 2;
    const cy = this.layout.area.y + this.layout.area.height / 2;
    const gap = size * 0.3;
    this.buttons.again = makeButton(this, cx - (size + gap) / 2, cy, size, size, drawReplayIcon, () => this.startRound(), 0);
    this.buttons.again.container.setDepth(DEPTH.overlay);
    const bw = Math.max(160, size);
    const bh = Math.max(72, size * 0.45);
    this.chooseBtn = this.makeTextButton(cx + (size + gap) / 2, cy, bw, bh, HE.choose, 0x9db7ff, true, () => this.showPicker());
    this.chooseBtn.container.setDepth(DEPTH.overlay);
  }

  private makeTextButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fill: number,
    enabled: boolean,
    onClick: () => void,
  ): TextButton {
    const gfx = this.add.graphics();
    this.paintTextButton(gfx, w, h, fill, enabled);
    const text = this.add
      .text(0, 0, label, {
        fontFamily: 'Noto Sans Hebrew, Noto Sans, sans-serif',
        fontStyle: 'bold',
        fontSize: `${Math.round(h * 0.38)}px`,
        color: enabled ? '#3b2a22' : '#7a6a60',
        rtl: true,
      })
      .setOrigin(0.5)
      .setAlpha(enabled ? 1 : 0.55);
    const container = this.add.container(x, y, [gfx, text]).setSize(w, h);
    if (enabled) container.setInteractive({ useHandCursor: true });
    container.on('pointerup', () => {
      if (!enabled || this.drag?.moved) return;
      onClick();
    });
    return { container, gfx, label: text, x, y, w, h, enabled };
  }

  private paintTextButton(g: Phaser.GameObjects.Graphics, w: number, h: number, fill: number, enabled: boolean): void {
    const r = Math.min(w, h) * 0.22;
    g.clear();
    g.fillStyle(0xb87d56, 1);
    g.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, r);
    g.fillStyle(enabled ? fill : 0xd9cfc2, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
    g.lineStyle(4, OUTLINE, enabled ? 1 : 0.45);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, r);
  }

  // ------------------------------------------------------------------ e2e read hook

  private page(x: number, y: number, w: number, h: number): PageRect {
    const box = this.game.canvas.getBoundingClientRect();
    return gameRectToPageRect({ x, y, width: w, height: h }, box, { width: this.scale.width, height: this.scale.height });
  }

  getMemoryInfo(): MemoryInfo {
    const state = this.profileState();
    const btn = (b: EggButton | null): PageRect | null =>
      b && b.ready ? this.page(b.container.x - b.hitWidth / 2, b.container.y - b.hitHeight / 2, b.hitWidth, b.hitHeight) : null;
    const textBtn = (b: TextButton | null): PageRect | null =>
      b ? this.page(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h) : null;
    return {
      ready: this.ready && (this.phase === 'picker' || (!!this.board && this.views.length === this.board.cards.length)),
      phase: this.phase,
      mode: this.mode,
      pairCount: this.pairCount,
      selected: [...this.selected],
      cards: this.views.map((v) => ({
        index: v.card.index,
        pairId: v.card.pairId,
        itemId: v.card.item.id,
        status: this.board ? this.board.status(v.card.index) : 'down',
        rect: this.page(v.x - v.size / 2, v.y - v.size / 2, v.size, v.size),
      })),
      matchedPairs: this.board?.matchedPairs ?? 0,
      totalPairs: this.board?.totalPairs ?? 0,
      rewards: this.rewards,
      settling: this.board?.settling ?? false,
      celebrating: this.celebrating,
      complete: this.ended,
      stars: state.stars,
      balanceSec: state.balanceSec,
      buttons: { start: textBtn(this.startBtn), surprise: textBtn(this.surpriseBtn), next: textBtn(this.chooseBtn), again: btn(this.buttons.again) },
      modeCards: {
        identical: this.phase === 'picker' && this.pickerChrome ? this.page(this.pickerChrome.modes.identical.x - this.pickerChrome.modes.identical.w / 2, this.pickerChrome.modes.identical.y - this.pickerChrome.modes.identical.h / 2, this.pickerChrome.modes.identical.w, this.pickerChrome.modes.identical.h) : null,
        related: this.phase === 'picker' && this.pickerChrome ? this.page(this.pickerChrome.modes.related.x - this.pickerChrome.modes.related.w / 2, this.pickerChrome.modes.related.y - this.pickerChrome.modes.related.h / 2, this.pickerChrome.modes.related.w, this.pickerChrome.modes.related.h) : null,
      },
      kit: this.kit?.info() ?? null,
    };
  }
}

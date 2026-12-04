// Memory Game scene (docs/specs/memory-game.md): a grid of face-down cards, no timer, no fail, a gentle reward per pair.
import Phaser from 'phaser';
import type { AppContext } from '../../game/appContext';
import { setAppScreen } from '../../pwa';
import { transitionTo } from '../../anim/transitions';
import { Juice } from '../../anim/juice';
import { createHintFloor, kitHudOptions } from '../../ui/chromeKit';
import { mountChromeKit, sceneKitPlacement, type ChromeKitHandle } from '../../ui/chromeKitOverlay';
import { makeButton, drawPlayIcon, type EggButton } from '../mysteryEgg/ui';
import { gameRectToPageRect } from '../../testing/pageRect';
import { heLine } from '../../content/voiceLines';
import { MemoryBoard, buildDeck, maxLevel, nameLines, type MemoryCard } from './deck';
import { computeMemoryGrid, type MemoryGridLayout } from './layout';
import { loadMemoryProgress, recordLevelCleared, resumeLevel, unlockedLevel } from './progress';
import { MEMORY_CARD_BACK_KEY, deliveredMemoryArt, isMemoryArt, memoryArtUrl } from './artKeys';
import type { MemoryInfo, MemoryStripInfo, PageRect } from './memoryTypes';

const GAME_ID = 'memory-game';
const MISS_MS = 1000;
const FLIP_MS = 130;
/** Delivered card art is a whole card: it is displayed at the grid cell size. */
const ART_FACTOR = 1;
const OUTLINE = 0x3b2a22;
const DEPTH = { cards: 10, strip: 20, overlay: 60 };

interface CardView {
  card: MemoryCard;
  container: Phaser.GameObjects.Container;
  back: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Container;
  size: number;
  x: number;
  y: number;
}

interface StripView {
  level: number;
  container: Phaser.GameObjects.Container;
  gfx: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  size: number;
  x: number;
  y: number;
}

const PLACEHOLDER_COLOURS = [0xffe3a3, 0xcfe8ff, 0xd7f2cf, 0xffd3df, 0xe6dbff, 0xffd9b8, 0xc9f0ec];
function placeholderColour(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PLACEHOLDER_COLOURS[h % PLACEHOLDER_COLOURS.length];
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

export class MemoryScene extends Phaser.Scene {
  private context!: AppContext;
  private session!: ReturnType<AppContext['createLearningSession']>;
  private visibilityHandler?: () => void;
  private kit?: ChromeKitHandle;
  private hintFloor = createHintFloor({ onDuck: () => this.context.audio.stopAll(), onResume: () => {} });
  private level = 1;
  private board!: MemoryBoard;
  private layout!: MemoryGridLayout;
  private views: CardView[] = [];
  private strip: StripView[] = [];
  private buttons: { next: EggButton | null; again: EggButton | null } = { next: null, again: null };
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private rewards = 0;
  private generation = 0;
  private ready = false;
  private ended = false;
  private nameChain: Promise<void> = Promise.resolve();

  constructor() {
    super('MemoryScene');
  }

  preload(): void {
    // Only delivered WebP slots are requested; every other card draws a plain placeholder (no 404 noise).
    const base = import.meta.env.BASE_URL;
    for (const id of deliveredMemoryArt()) {
      if (!this.textures.exists(id)) this.load.image(id, base + memoryArtUrl(id));
    }
  }

  create(): void {
    setAppScreen('memory-game');
    this.context = this.game.registry.get('appContext') as AppContext;
    this.ended = false;
    this.ready = false;
    this.generation++;
    this.views = [];
    this.strip = [];
    this.overlay = [];
    this.buttons = { next: null, again: null };
    this.nameChain = Promise.resolve();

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
      hintAllowed: () => !this.ended,
    });

    this.level = resumeLevel(this.progress(), this.levelCount());
    this.startLevel(this.level);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    window.__GAME_READY__ = true;
  }

  private cleanup(): void {
    this.generation++;
    this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.kit?.destroy();
    this.kit = undefined;
    if (this.visibilityHandler) document.removeEventListener('visibilitychange', this.visibilityHandler);
    this.context.audio.stopAll();
    this.session.exit();
  }

  // ------------------------------------------------------------------ state helpers

  private levelCount(): number {
    return maxLevel(this.context.content.memory);
  }

  private progress() {
    return loadMemoryProgress(window.localStorage, this.context.requireProfileId(), this.levelCount());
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
    transitionTo(this, 'MapScene', { style: 'iris' });
  }

  private onResize(): void {
    if (!this.board) return;
    // A rotation changes the game size: lay the same deck out again, keeping what is face up and kept.
    this.layoutCards(true);
    this.layoutStrip();
  }

  // ------------------------------------------------------------------ level

  private startLevel(level: number): void {
    this.generation++;
    this.level = level;
    this.ended = false;
    this.ready = false;
    this.rewards = 0;
    this.context.audio.stopAll();
    this.nameChain = Promise.resolve();
    this.clearOverlay();
    for (const v of this.views) v.container.destroy();
    this.views = [];
    const seed = Math.floor(Math.random() * 2 ** 31);
    this.board = new MemoryBoard(buildDeck(this.context.content.memory, level, seed));
    this.layoutCards(false);
    this.layoutStrip();
    // The first frame must pass before Phaser lists the new interactive cards for hit tests.
    this.events.once(Phaser.Scenes.Events.UPDATE, () => {
      this.ready = true;
    });
  }

  private computeLayout(): MemoryGridLayout {
    return computeMemoryGrid(this.board.cards.length, this.scale.width, this.scale.height, sceneKitPlacement(this));
  }

  private layoutCards(keepState: boolean): void {
    this.layout = this.computeLayout();
    if (!keepState || this.views.length !== this.board.cards.length) {
      for (const v of this.views) v.container.destroy();
      this.views = this.board.cards.map((card, i) => this.makeCard(card, this.layout.slots[i]));
    }
    this.views.forEach((v, i) => {
      const s = this.layout.slots[i];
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
    if (this.board.status(card.index) !== 'down') {
      back.setVisible(false);
      face.setVisible(true);
    }
    return view;
  }

  /** A plain rounded card: no drawing, just a colour and the dark outline (the placeholder of every missing art slot). */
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

  /** (Re)builds the back and face of a card for its current size: delivered WebP when there is one, else a plain card. */
  private fitCard(v: CardView): void {
    v.back.removeAll(true);
    v.face.removeAll(true);
    const size = v.size;
    if (this.textures.exists(MEMORY_CARD_BACK_KEY)) {
      v.back.add(this.add.image(0, 0, MEMORY_CARD_BACK_KEY).setDisplaySize(size * ART_FACTOR, size * ART_FACTOR));
    } else {
      v.back.add(this.plainCard(size, 0x9db7ff));
    }
    const key = v.card.item.art;
    const registered = !isMemoryArt(key) && this.textures.exists(key);
    if (isMemoryArt(key) && this.textures.exists(key)) {
      v.face.add(this.add.image(0, 0, key).setDisplaySize(size * ART_FACTOR, size * ART_FACTOR));
    } else if (registered) {
      v.face.add(this.plainCard(size, 0xfff6e8));
      v.face.add(this.add.image(0, -size * 0.02, key).setDisplaySize(size * 0.66, size * 0.66));
    } else {
      v.face.add(this.plainCard(size, placeholderColour(v.card.item.id)));
      v.face.add(
        this.add
          .text(0, 0, v.card.item.he, {
            fontFamily: 'Noto Sans Hebrew, Noto Sans, sans-serif',
            fontStyle: 'bold',
            fontSize: `${Math.max(14, Math.round(size * 0.22))}px`,
            color: '#3b2a22',
            align: 'center',
            wordWrap: { width: size * 0.86 },
          })
          .setOrigin(0.5),
      );
    }
    v.container.setSize(size, size);
    (v.container.input?.hitArea as Phaser.Geom.Rectangle | undefined)?.setSize(size, size);
  }

  // ------------------------------------------------------------------ play

  private onCard(index: number): void {
    if (!this.ready || this.ended) return;
    const result = this.board.pick(index);
    if (result.kind === 'ignored') return;
    this.session.reportInteraction();
    this.context.sfx.tap();
    this.flip(index, true);
    if (result.kind === 'miss') {
      const token = this.generation;
      this.time.delayedCall(MISS_MS, () => {
        if (token !== this.generation) return;
        const pair = this.board.settle();
        if (pair) pair.forEach((i) => this.flip(i, false));
      });
    } else if (result.kind === 'match') {
      this.onMatch(result.a, result.b, result.complete);
    }
  }

  private flip(index: number, up: boolean): void {
    const v = this.views[index];
    if (!v) return;
    this.tweens.add({
      targets: v.container,
      scaleX: 0,
      duration: FLIP_MS,
      onComplete: () => {
        v.back.setVisible(!up);
        v.face.setVisible(up);
        this.tweens.add({ targets: v.container, scaleX: 1, duration: FLIP_MS });
      },
    });
  }

  private onMatch(a: number, b: number, complete: boolean): void {
    const token = this.generation;
    this.time.delayedCall(FLIP_MS * 2 + 40, () => {
      if (token !== this.generation) return;
      this.rewards++;
      this.context.sfx.pop();
      const juice = Juice.for(this);
      for (const i of [a, b]) {
        const v = this.views[i];
        juice.burst('sparkle', v.x, v.y);
        this.tweens.add({ targets: v.container, scaleX: 1.12, scaleY: 1.12, duration: 160, yoyo: true });
      }
      this.speakNames(a, b);
      if (complete) this.time.delayedCall(900, () => token === this.generation && this.onLevelComplete());
    });
  }

  private speakNames(a: number, b: number): void {
    const items = [this.views[a].card.item];
    const other = this.views[b].card.item;
    if (other.id !== items[0].id) items.push(other);
    const lang = this.context.languageSetting();
    const token = this.generation;
    this.context.audio.stopAll();
    this.nameChain = Promise.resolve();
    for (const item of items) {
      for (const line of nameLines(item, lang)) {
        this.nameChain = this.nameChain.then(() => (token === this.generation ? this.context.audio.play(line).then(() => undefined) : undefined));
      }
    }
  }

  private onLevelComplete(): void {
    this.ended = true;
    this.context.sfx.yay();
    this.session.complete();
    this.context.recordCompletedRound('memory-world', 'memory-game');
    const state = this.profileState();
    state.stars++;
    this.context.store.persist();
    this.context.shell.updateRestaurantChrome({ starCount: state.stars });
    recordLevelCleared(window.localStorage, this.context.requireProfileId(), this.level, this.levelCount());
    const juice = Juice.for(this);
    juice.burst('confetti', this.scale.width / 2, this.scale.height * 0.4);
    juice.burst('star', this.scale.width / 2, this.scale.height * 0.4);
    void this.context.audio.play(heLine('praise.0'));
    this.layoutStrip();
    for (const v of this.views) v.container.setAlpha(0.35);
    this.showEndButtons();
  }

  private clearOverlay(): void {
    this.buttons.next?.container.destroy();
    this.buttons.again?.container.destroy();
    this.buttons = { next: null, again: null };
    this.overlay.forEach((o) => o.destroy());
    this.overlay = [];
  }

  private showEndButtons(): void {
    this.clearOverlay();
    const kit = sceneKitPlacement(this);
    const size = Math.max(150, kit.back.size);
    const cx = this.scale.width / 2;
    const cy = this.layout.area.y + this.layout.area.height / 2;
    const hasNext = this.level < this.levelCount();
    const gap = size * 0.3;
    const xs = hasNext ? [cx - (size + gap) / 2, cx + (size + gap) / 2] : [cx];
    let k = 0;
    this.buttons.again = makeButton(this, xs[k++], cy, size, size, drawReplayIcon, () => this.startLevel(this.level), 0);
    this.buttons.again.container.setDepth(DEPTH.overlay);
    if (hasNext) {
      this.buttons.next = makeButton(this, xs[k++], cy, size, size, drawPlayIcon, () => this.startLevel(this.level + 1), 0);
      this.buttons.next.container.setDepth(DEPTH.overlay);
    }
  }

  // ------------------------------------------------------------------ level strip

  private stripState(level: number): MemoryStripInfo['state'] {
    const progress = this.progress();
    if (level > unlockedLevel(progress, this.levelCount())) return 'locked';
    if (level === this.level) return 'current';
    return level <= progress.cleared ? 'cleared' : 'open';
  }

  private layoutStrip(): void {
    const n = this.levelCount();
    const w = this.scale.width;
    const item = Math.min(64, (w - 48) / (n * 1.18));
    const gap = item * 0.18;
    const total = n * item + (n - 1) * gap;
    const x0 = (w - total) / 2 + item / 2;
    const y = this.layout.stripY;
    if (this.strip.length !== n) {
      for (const s of this.strip) s.container.destroy();
      this.strip = [];
      for (let i = 0; i < n; i++) {
        const gfx = this.add.graphics();
        const label = this.add
          .text(0, 0, String(i + 1), { fontFamily: 'Noto Sans, sans-serif', fontStyle: 'bold', fontSize: '30px', color: '#3b2a22' })
          .setOrigin(0.5);
        const container = this.add.container(0, 0, [gfx, label]).setDepth(DEPTH.strip);
        container.setSize(item, item);
        container.setInteractive({ useHandCursor: true });
        const level = i + 1;
        container.on('pointerdown', () => this.onStrip(level));
        this.strip.push({ level, container, gfx, label, size: item, x: 0, y: 0 });
      }
    }
    this.strip.forEach((s, i) => {
      s.size = item;
      s.x = x0 + i * (item + gap);
      s.y = y;
      s.container.setPosition(s.x, s.y);
      s.container.setSize(item, item);
      (s.container.input?.hitArea as Phaser.Geom.Rectangle | undefined)?.setSize(item, item);
      this.paintStrip(s);
    });
  }

  private paintStrip(s: StripView): void {
    const state = this.stripState(s.level);
    const fill = { locked: 0xd9cfc2, open: 0xfff6e8, current: 0xffd43b, cleared: 0xbfe8b0 }[state];
    const r = s.size / 2;
    s.gfx.clear();
    s.gfx.fillStyle(0xb87d56, 1);
    s.gfx.fillRoundedRect(-r, -r + 4, s.size, s.size, s.size * 0.24);
    s.gfx.fillStyle(fill, 1);
    s.gfx.fillRoundedRect(-r, -r, s.size, s.size, s.size * 0.24);
    s.gfx.lineStyle(4, OUTLINE, 1);
    s.gfx.strokeRoundedRect(-r, -r, s.size, s.size, s.size * 0.24);
    s.label.setFontSize(Math.round(s.size * 0.5));
    s.label.setAlpha(state === 'locked' ? 0.4 : 1);
    s.container.setAlpha(state === 'locked' ? 0.7 : 1);
    if (state === 'locked') {
      s.gfx.fillStyle(OUTLINE, 0.5);
      s.gfx.fillRoundedRect(-r * 0.35, -r * 0.05, r * 0.7, r * 0.5, 4);
    }
    if (state === 'cleared') {
      s.gfx.fillStyle(0xffd43b, 1);
      s.gfx.fillCircle(r * 0.62, -r * 0.62, r * 0.26);
      s.gfx.lineStyle(3, OUTLINE, 1);
      s.gfx.strokeCircle(r * 0.62, -r * 0.62, r * 0.26);
    }
  }

  private onStrip(level: number): void {
    if (level > unlockedLevel(this.progress(), this.levelCount())) return;
    this.context.sfx.tap();
    if (level === this.level && !this.ended) return;
    this.startLevel(level);
  }

  // ------------------------------------------------------------------ e2e read hook

  private page(x: number, y: number, w: number, h: number): PageRect {
    const box = this.game.canvas.getBoundingClientRect();
    return gameRectToPageRect({ x, y, width: w, height: h }, box, { width: this.scale.width, height: this.scale.height });
  }

  getMemoryInfo(): MemoryInfo {
    const progress = this.progress();
    const state = this.profileState();
    const btn = (b: EggButton | null): PageRect | null =>
      b && b.ready ? this.page(b.container.x - b.hitWidth / 2, b.container.y - b.hitHeight / 2, b.hitWidth, b.hitHeight) : null;
    return {
      ready: this.ready && this.views.length === this.board.cards.length,
      level: this.level,
      levelCount: this.levelCount(),
      unlocked: unlockedLevel(progress, this.levelCount()),
      cleared: progress.cleared,
      cards: this.views.map((v) => ({
        index: v.card.index,
        pairId: v.card.pairId,
        itemId: v.card.item.id,
        status: this.board.status(v.card.index),
        rect: this.page(v.x - v.size / 2, v.y - v.size / 2, v.size, v.size),
      })),
      strip: this.strip.map((s) => ({ level: s.level, state: this.stripState(s.level), rect: this.page(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size) })),
      matchedPairs: this.board.matchedPairs,
      totalPairs: this.board.totalPairs,
      rewards: this.rewards,
      settling: this.board.settling,
      complete: this.ended,
      stars: state.stars,
      balanceSec: state.balanceSec,
      buttons: { next: btn(this.buttons.next), again: btn(this.buttons.again) },
      kit: this.kit?.info() ?? null,
    };
  }
}

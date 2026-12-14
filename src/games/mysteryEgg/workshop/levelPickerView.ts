// The wordless Workshop level picker, Phaser overlay (model: levelPicker.ts; spec: docs/specs/home-workshop.md AC-25..AC-28). It sits over
// the Workshop hub map and over the end screen, in the scene that opens it (no scene of its own). Cards = the art bot's frame holding the
// level's key part and sleeper; previous / next arrows and the home disc are the Workshop button kit (`makeButton`, `BUTTON`,
// `hudHomePlacement`). Nothing is drawn in code except positioning: a texture that did not load is skipped, never replaced by a drawing.
import Phaser from 'phaser';
import { displaySize } from '../assets';
import { eggArt } from '../art';
import { boardRectToPage } from '../boardView';
import { loadEggAssets } from '../eggAssetLoader';
import { BOARD } from '../layout';
import type { EggPageRect, EggTarget, PickerInfo } from '../types';
import { BUTTON, makeButton, type EggButton } from '../ui';
import { LEVELS } from './levels';
import {
  cardPictureBoxes,
  fitInBox,
  pickerArtIds,
  pickerCards,
  pickerFaceArt,
  pickerLayout,
  pickerPageCount,
  pickerSleeperArt,
  pickerStartPage,
  type PickerCardModel,
  type Rect,
} from './levelPicker';

const DEPTH = 3000;
/** The Workshop sky, back and mid layers behind the cards (the same full-board layers as the end screen). */
const BACKGROUND = ['bg-moustache-sky', 'bg-moustache-back', 'bg-moustache-mid'] as const;

export interface LevelPickerOptions {
  /** The levels to show (1..resume, or every level once finished). */
  levels: readonly number[];
  /** The level to play next (glowing frame, asleep sleeper); null once every level is won. */
  resume: number | null;
  /** A card was tapped. */
  onPick: (level: number) => void;
  /** The home disc was tapped. */
  onClose: () => void;
  /** The tap sound (the app's shared tap sfx). */
  tap: () => void;
}

/** Art the picker needs for these levels: loaded on demand (the map and the end screen never need it otherwise). */
export function loadLevelPickerArt(scene: Phaser.Scene, levels: readonly number[], done: () => void): void {
  loadEggAssets(scene, import.meta.env.BASE_URL, done, [...BACKGROUND, ...pickerArtIds(levels.map((l) => LEVELS[l]).filter(Boolean))]);
}

export class WorkshopLevelPicker {
  private readonly layer: Phaser.GameObjects.Container;
  private cards: Phaser.GameObjects.Container[] = [];
  private cardZones: Array<{ level: number; body: Rect }> = [];
  private readonly prevBtn: EggButton;
  private readonly nextBtn: EggButton;
  private readonly homeBtn: EggButton;
  private page: number;
  private readonly pages: number;
  /** Phaser lists a new interactive object only at the next update: a card is reported (and tapped) from then on. */
  private cardsReady = false;
  private closed = false;
  private picked = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly opts: LevelPickerOptions,
  ) {
    this.pages = pickerPageCount(opts.levels);
    this.page = Math.min(pickerStartPage(opts.resume), this.pages - 1);
    this.layer = scene.add.container(0, 0).setDepth(DEPTH);
    BACKGROUND.forEach((id) => this.layer.add(eggArt(scene, id, BOARD.width / 2, BOARD.height / 2)));
    // Swallows every tap on the board: whatever is under the picker (the map's tiles, the end screen's buttons) stays untouched.
    const block = scene.add.zone(BOARD.width / 2, BOARD.height / 2, BOARD.width + 1200, BOARD.height + 1200).setInteractive();
    this.layer.add(block);
    this.prevBtn = makeButton(scene, 0, 0, 1, 1, BUTTON.back, () => this.turn(-1), 0);
    this.nextBtn = makeButton(scene, 0, 0, 1, 1, BUTTON.go, () => this.turn(1), 0);
    this.homeBtn = makeButton(scene, 0, 0, 1, 1, BUTTON.home, () => this.close(), 0);
    this.layer.add([this.prevBtn.container, this.nextBtn.container, this.homeBtn.container]);
    this.showPage();
    this.relayout();
  }

  get info(): PickerInfo {
    return { levels: [...this.opts.levels], resume: this.opts.resume, page: this.page + 1, pages: this.pages };
  }

  /** Page rectangles (CSS px) of every tappable target that is on screen and ready for a tap (e2e read hook). */
  rects(): Partial<Record<EggTarget, EggPageRect>> {
    const out: Partial<Record<EggTarget, EggPageRect>> = {};
    if (this.closed) return out;
    if (this.cardsReady) {
      for (const c of this.cardZones) out[`pickerLevel-${c.level}`] = boardRectToPage(this.scene, c.body.x, c.body.y, c.body.w, c.body.h);
    }
    const hit = (b: EggButton): EggPageRect => boardRectToPage(this.scene, b.container.x + b.hitOffsetX, b.container.y + b.hitOffsetY, b.hitWidth, b.hitHeight);
    if (this.homeBtn.ready) out.pickerHome = hit(this.homeBtn);
    if (this.page > 0 && this.prevBtn.ready) out.pickerPrev = hit(this.prevBtn);
    if (this.page < this.pages - 1 && this.nextBtn.ready) out.pickerNext = hit(this.nextBtn);
    return out;
  }

  /** Re-places the arrows and the home disc for the live board scale (the cards are fixed in board px). Call on every resize. */
  relayout(): void {
    if (this.closed) return;
    const s = boardRectToPage(this.scene, 0, 0, 1, 1).width;
    const layout = pickerLayout(s);
    const place = (b: EggButton, r: Rect): void => {
      b.setArtSize(r.w, r.h);
      b.fitHit(r.w);
      b.container.setPosition(r.x, r.y);
    };
    place(this.prevBtn, layout.prev);
    place(this.nextBtn, layout.next);
    place(this.homeBtn, layout.home);
    this.prevBtn.container.setVisible(this.page > 0);
    this.nextBtn.container.setVisible(this.page < this.pages - 1);
  }

  /** Removes the overlay (a close, a pick, or the scene shutting down). It calls no option. */
  destroy(): void {
    if (this.closed) return;
    this.closed = true;
    for (const c of this.cards) c.destroy();
    this.cards = [];
    if (this.layer.scene) this.layer.destroy();
  }

  private close(): void {
    if (this.closed || this.picked) return;
    this.opts.tap();
    this.opts.onClose();
  }

  private turn(delta: -1 | 1): void {
    const next = this.page + delta;
    if (this.closed || this.picked || next < 0 || next >= this.pages) return;
    this.opts.tap();
    this.page = next;
    this.showPage();
    this.relayout();
  }

  private pick(level: number): void {
    if (this.closed || this.picked) return;
    this.picked = true;
    this.opts.onPick(level);
  }

  private showPage(): void {
    for (const c of this.cards) c.destroy();
    this.cards = [];
    this.cardsReady = false;
    const models = pickerCards(this.opts.levels, this.page, this.opts.resume);
    this.cardZones = models.map((m) => ({ level: m.level, body: m.body }));
    // Layer order: backgrounds, the tap blocker, the cards, then the buttons (added in the constructor).
    models.forEach((m, i) => {
      const card = this.buildCard(m);
      this.layer.addAt(card, BACKGROUND.length + 1 + i);
      this.cards.push(card);
    });
    const shown = this.page;
    this.scene.events.once(Phaser.Scenes.Events.UPDATE, () => {
      if (!this.closed && this.page === shown) this.cardsReady = true;
    });
  }

  private image(key: string, x: number, y: number, w: number, h: number): Phaser.GameObjects.Image | null {
    return this.scene.textures.exists(key) ? this.scene.add.image(x, y, key).setDisplaySize(w, h) : null;
  }

  /** One card, centred on its body: frame, key part, sleeper, and a tap zone exactly the size of the body. */
  private buildCard(m: PickerCardModel): Phaser.GameObjects.Container {
    const def = LEVELS[m.level];
    const card = this.scene.add.container(m.body.x, m.body.y);
    const parts: Phaser.GameObjects.GameObject[] = [];
    const frame = this.image(m.frameArt, m.frame.x - m.body.x, m.frame.y - m.body.y, m.frame.w, m.frame.h);
    if (frame) parts.push(frame);
    if (def) {
      const boxes = cardPictureBoxes(m.body);
      const draw = (art: string, box: Rect): void => {
        const { w, h } = displaySize(art);
        const fit = fitInBox(w, h, box);
        const img = this.image(art, box.x - m.body.x, box.y - m.body.y, fit.w, fit.h);
        if (img) parts.push(img);
      };
      draw(pickerFaceArt(def), boxes.part);
      draw(pickerSleeperArt(def, m.next), boxes.sleeper);
    }
    const zone = this.scene.add.zone(0, 0, m.body.w, m.body.h).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => {
      if (this.closed || this.picked) return;
      this.scene.tweens.add({ targets: card, scaleX: 0.94, scaleY: 0.94, duration: 70, yoyo: true });
      this.pick(m.level);
    });
    card.add([...parts, zone]);
    return card;
  }
}

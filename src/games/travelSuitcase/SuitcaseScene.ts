// Travel Suitcase (docs/specs/travel-suitcase.md), Pass 1: French packing game in Language House,
// with age-5 quantity requests (piles of copies) and a data-driven shelf zone (./suitcaseLayout.ts).
// Pure rules live in ./suitcaseMachine.ts (state machine) and ./suitcaseRound.ts (levels, selection, trials, lines).
// Test handles: `getSuitcaseInfo()` / `seedSuitcaseLevel(level)` under ?e2e=1 (src/game/createGame.ts),
// and the shared HUD test ids (hud-back, hud-help, help-card, star-count, leisure-balance).
import Phaser from 'phaser';
import type { AppContext } from '../../game/appContext';
import { buildMeta, type SkillSession } from '../../core/adaptive';
import type { LearningSession } from '../../core/leisure';
import type { AgeTrackConfig, TravelSuitcaseContent } from '../../content/schema';
import { loadTravelSuitcase } from '../../content/loadContent';
import { Juice, addFxImage } from '../../anim/juice';
import { isReducedMotion } from '../../anim/motion';
import { packAndBounce } from '../../anim/sortPackMotion';
import { transitionTo } from '../../anim/transitions';
import { bounce, flyArc, hintPulse, killTweensOfProps, popIn, popOut, squashStretch, tweenAsync, wait, wobble } from '../../anim/tweens';
import { setAppScreen } from '../../pwa';
import { gameRectToPageRect, type Rect } from '../../testing/pageRect';
import { lineSettled } from '../../core/audio/manager';
import type { SpeechRequest } from '../../core/audio/types';
import type { Lang } from '../templates/choiceServe';
import { nextRoundLanguage } from '../restaurant/trialTracker';
import {
  baseChoiceId,
  COPY_SEP,
  createCase,
  nextRequest,
  remainingTargets,
  pick,
  type SuitcaseChoice,
  type SuitcaseEvent,
  type SuitcaseState,
} from './suitcaseMachine';
import {
  artKeyForChoice,
  buildRequest,
  closedLine,
  enoughLine,
  introLine,
  otherLine,
  packedLines,
  planForLevel,
  requestLine,
  trialForRequest,
  type BuiltRequestSpec,
  type SuitcasePlan,
} from './suitcaseRound';
import type { SuitcaseInfo } from './suitcaseTypes';
import { computeSuitcaseLayout, pileOffsets, stackOffset, type SuitcaseLayout } from './suitcaseLayout';
import { homeGameHintRequest } from '../homeGameHint';
import { FRENCH_ONLY, fr } from '../languageHouse/frenchLines';

let cachedContent: TravelSuitcaseContent | null = null;
function content(): TravelSuitcaseContent {
  cachedContent ??= loadTravelSuitcase();
  return cachedContent;
}

const DEPTH = {
  background: -10,
  case: 15,
  floorChoices: 30,
  dragging: 100,
  flying: 300,
} as const;

const CASE_ART_W = 640;
const CASE_ART_H = 440;
const OBJECT_SIZE = 150;
const PACKED_WORLD_SCALE = 0.6;
const OUTLINE_COLOR = 0x3b2a22;
const LINE_MAX_MS = 2400;
/** Left edge of the potted plant in the landscape Language House art, as a fraction of the art width (x≈1445 of 1600). */
const BG_PLANT_LEFT = 1445 / 1600;
/** Game px the plant's left edge is pushed past the right screen edge. */
const BG_PLANT_CLEARANCE = 16;
const REQUEST_PAUSE_MS = 380;
const CASE_CLOSE_HOLD_MS = 420;

interface Point {
  x: number;
  y: number;
}

/** Open-tray interior slots in unscaled 640x440 suitcase coordinates (centre = 0,0). */
const PACK_SLOTS: readonly Point[] = [
  { x: -130, y: 42 },
  { x: -44, y: 58 },
  { x: 44, y: 42 },
  { x: 130, y: 58 },
  // 3-item requests x 2 per case = 6 packed items: two more spots. Copies of one item stack in its slot.
  { x: -87, y: -6 },
  { x: 87, y: -6 },
];
/** Bottom-row slots (counted piles go here first, so a stack of 5 stays inside the case). */
const BOTTOM_SLOTS = 4;

interface ChoiceView {
  id: string;
  itemId: string;
  color: string | null;
  rest: Point;
  container: Phaser.GameObjects.Container;
  dragStarted: boolean;
  startPos: Point;
  packed: boolean;
  slotIndex: number | null;
  /** Pile key (the item id) when this view is one copy of a counted pile. */
  pile: string | null;
  /** Shelf cell centre: a pile's copies share it (and its 150 px hit area). */
  cell: Point;
  /** The drawn art (or fallback) inside the container; offset inside the cell for a pile copy. */
  art: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  /** Copy index inside its packed slot (0 = first copy). */
  stack: number;
}

type Layout = SuitcaseLayout;

function computeLayout(w: number, h: number, cellCount: number): Layout {
  return computeSuitcaseLayout(w, h, cellCount);
}

/** Groups choices into shelf cells: every copy of one pile (`<item>~k`) shares a cell. */
function shelfCells(choices: readonly SuitcaseChoice[]): SuitcaseChoice[][] {
  const cells: SuitcaseChoice[][] = [];
  const byPile = new Map<string, SuitcaseChoice[]>();
  for (const c of choices) {
    if (!c.id.includes(COPY_SEP)) {
      cells.push([c]);
      continue;
    }
    const key = baseChoiceId(c.id);
    let cell = byPile.get(key);
    if (!cell) {
      cell = [];
      byPile.set(key, cell);
      cells.push(cell);
    }
    cell.push(c);
  }
  return cells;
}

export class SuitcaseScene extends Phaser.Scene {
  private context!: AppContext;
  private session!: LearningSession;
  private skills!: SkillSession;
  private ageConfig!: AgeTrackConfig;
  private plan!: SuitcasePlan;
  private state!: SuitcaseState;
  private layout!: Layout;
  private levelNo = 1;
  private roundLang: Lang | null = null;
  private currentReqSpec!: BuiltRequestSpec;
  private previousKey: string | null = null;

  private caseContainer?: Phaser.GameObjects.Container;
  private packedLayer?: Phaser.GameObjects.Container;
  private floorViews: ChoiceView[] = [];
  private packedViews: ChoiceView[] = [];
  private activeTransients = new Set<Phaser.GameObjects.GameObject>();

  private ready = false;
  private stepHinted = false;
  private hintTimer?: Phaser.Time.TimerEvent;
  private helpOpen = false;
  private introPending = true;
  private lastEvent: SuitcaseEvent['kind'] | null = null;
  private visitToken = 0;
  private speakSeq = 0;
  private speechBatch = 0;
  private visibilityHandler?: () => void;

  constructor() {
    super('SuitcaseScene');
  }

  create(): void {
    setAppScreen('travel-suitcase');
    this.context = this.game.registry.get('appContext') as AppContext;
    const c = content();
    this.ageConfig = c.ageTracks[this.context.currentAgeTrack()];
    this.skills = this.context.createSkillSession(
      c.world,
      c.id,
      buildMeta({ levelCount: c.adaptive.levels.length, tracks: c.adaptive.tracks, rules: c.adaptive.rules }),
    );

    this.ready = false;
    this.stepHinted = false;
    this.helpOpen = false;
    this.introPending = true;
    this.lastEvent = null;
    this.roundLang = null;
    this.previousKey = null;
    this.caseContainer = undefined;
    this.packedLayer = undefined;
    this.floorViews = [];
    this.packedViews = [];
    this.activeTransients = new Set();
    this.hintTimer = undefined;
    this.input.dragDistanceThreshold = 10;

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

    this.paintBackground();
    this.buildHud();
    this.buildSuitcase();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.startCase(++this.visitToken, true);

    window.__GAME_READY__ = true;
  }

  private destroyObject(obj: Phaser.GameObjects.GameObject | undefined): void {
    if (!obj) return;
    this.activeTransients.delete(obj);
    this.tweens.killTweensOf(obj);
    if (obj.scene) obj.destroy();
  }

  private cleanup(): void {
    this.visitToken++;
    this.speechBatch++;
    this.hintTimer?.remove();
    if (this.visibilityHandler) document.removeEventListener('visibilitychange', this.visibilityHandler);
    for (const obj of [...this.activeTransients]) this.destroyObject(obj);
    this.clearFloorViews();
    this.clearPackedViews();
    if (this.caseContainer) {
      this.tweens.killTweensOf(this.caseContainer);
      if (this.caseContainer.scene) this.caseContainer.destroy(true);
      this.caseContainer = undefined;
      this.packedLayer = undefined;
    }
    this.context.audio.stopAll();
    this.session.reportListening(false);
    this.session.reportCelebrating(false);
    this.session.exit();
    this.skills.endVisit();
  }

  // ---------------------------------------------------------------- scene art

  private paintBackground(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const bgKey = w >= h ? 'language-house-bg-landscape' : 'language-house-bg-portrait';
    if (this.textures.exists(bgKey)) {
      if (w >= h) {
        // Landscape: frame the art from its bottom-left corner, zoomed just enough that the potted plant at the right
        // edge of the WebP sits off-screen, so the right-hand column of the 6- and 8-item grids never lands on it.
        const img = this.add.image(0, h, bgKey).setOrigin(0, 1).setDepth(DEPTH.background);
        const cover = Math.max(w / img.width, h / img.height);
        img.setScale(Math.max(cover, (w + BG_PLANT_CLEARANCE) / (BG_PLANT_LEFT * img.width)));
        return;
      }
      const img = this.add.image(w / 2, h / 2, bgKey).setDepth(DEPTH.background);
      img.setScale(Math.max(w / img.width, h / img.height));
      return;
    }

    // Procedural Language House room fallback
    this.cameras.main.setBackgroundColor('#fde9d9');
    const floorTop = w >= h ? h * 0.56 : h * 0.44;
    this.add.rectangle(w / 2, floorTop + (h - floorTop) / 2, w, h - floorTop, 0xf0dec2).setDepth(DEPTH.background);
    this.add.rectangle(w / 2, floorTop, w, 10, 0xd9be9a).setDepth(DEPTH.background);
  }

  private createCaseBack(): Phaser.GameObjects.GameObject {
    if (this.textures.exists('suitcase-back')) {
      return this.add.image(0, 0, 'suitcase-back').setDisplaySize(CASE_ART_W, CASE_ART_H);
    }
    const g = this.add.graphics();
    g.fillStyle(0xd4622a, 1);
    g.fillRoundedRect(-236, -194, 472, 190, 26);
    g.fillStyle(0xf7dec0, 1);
    g.fillRoundedRect(-214, -176, 428, 154, 18);
    g.fillStyle(0xd4622a, 1);
    g.fillRoundedRect(-272, -10, 544, 190, 28);
    g.fillStyle(0xfff2d6, 1);
    g.fillRoundedRect(-236, 12, 472, 136, 16);
    g.lineStyle(6, OUTLINE_COLOR, 1);
    g.strokeRoundedRect(-236, -194, 472, 190, 26);
    g.strokeRoundedRect(-272, -10, 544, 190, 28);
    return g;
  }

  private createCaseFront(): Phaser.GameObjects.GameObject {
    if (this.textures.exists('suitcase-front')) {
      return this.add.image(0, 0, 'suitcase-front').setDisplaySize(CASE_ART_W, CASE_ART_H);
    }
    const g = this.add.graphics();
    g.fillStyle(0xd4622a, 1);
    g.fillRoundedRect(-272, 86, 544, 94, 24);
    g.fillStyle(0xb04816, 1);
    g.fillRoundedRect(-270, 148, 540, 32, 14);
    g.fillStyle(0xc08552, 1);
    g.fillRoundedRect(-172, 82, 38, 32, 8);
    g.fillRoundedRect(134, 82, 38, 32, 8);
    g.lineStyle(6, OUTLINE_COLOR, 1);
    g.strokeRoundedRect(-272, 86, 544, 94, 24);
    return g;
  }

  private buildSuitcase(): void {
    const initialLayout = computeLayout(this.scale.width, this.scale.height, 2);
    this.layout = initialLayout;
    const container = this.add
      .container(initialLayout.caseCenter.x, initialLayout.caseCenter.y)
      .setDepth(DEPTH.case)
      .setScale(initialLayout.caseScale);

    container.add(this.createCaseBack());
    const packedLayer = this.add.container(0, 0);
    container.add(packedLayer);
    container.add(this.createCaseFront());

    this.caseContainer = container;
    this.packedLayer = packedLayer;
  }

  private drawFallbackItem(color: string | null, radius: number): Phaser.GameObjects.Graphics {
    const fillByColor: Record<string, number> = {
      red: 0xf24c4c,
      yellow: 0xffd43b,
      blue: 0x4d96ff,
    };
    const g = this.add.graphics();
    g.fillStyle(color ? (fillByColor[color] ?? 0xffb74d) : 0xffb74d, 1);
    g.fillCircle(0, 0, radius);
    g.lineStyle(5, OUTLINE_COLOR, 1);
    g.strokeCircle(0, 0, radius);
    return g;
  }

  /**
   * One floor choice. A pile copy is drawn smaller at `offset` inside its cell, but its container
   * sits on the cell centre with the full 150 px hit area: the copies overlap, so a tap or drag
   * anywhere on the cell takes the top (last added, unpacked) copy.
   */
  private createChoiceView(
    choice: SuitcaseChoice,
    spot: Point,
    index: number,
    pile: { key: string; offset: Point; size: number } | null = null,
  ): { view: ChoiceView; pop: Promise<void> } {
    const c = content();
    const artKey = artKeyForChoice(c, choice.id);
    const container = this.add.container(spot.x, spot.y).setDepth(DEPTH.floorChoices);
    const size = pile?.size ?? OBJECT_SIZE;
    const ox = pile?.offset.x ?? 0;
    const oy = pile?.offset.y ?? 0;
    const art = this.textures.exists(artKey)
      ? this.add.image(ox, oy, artKey).setDisplaySize(size, size)
      : this.drawFallbackItem(choice.color, size * 0.36).setPosition(ox, oy);
    container.add(art);
    container.setSize(OBJECT_SIZE, OBJECT_SIZE);

    const view: ChoiceView = {
      id: choice.id,
      itemId: choice.itemId,
      color: choice.color,
      rest: { ...spot },
      container,
      dragStarted: false,
      startPos: { ...spot },
      packed: false,
      slotIndex: null,
      pile: pile?.key ?? null,
      cell: { ...spot },
      art,
      stack: 0,
    };

    const allowDrag = this.context.currentAgeTrack() === 'age5';
    if (allowDrag) {
      container.setInteractive({ useHandCursor: true, draggable: true });
      this.input.setDraggable(container);

      container.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        view.dragStarted = false;
        view.startPos = { x: pointer.x, y: pointer.y };
      });

      container.on('dragstart', () => {
        if (!this.isRoundLive() || view.packed) return;
        view.dragStarted = true;
        container.setDepth(DEPTH.dragging);
        this.session.reportInteraction();
      });

      container.on('drag', (_pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
        if (!this.isRoundLive() || view.packed) return;
        const half = OBJECT_SIZE / 2;
        container.setPosition(
          Phaser.Math.Clamp(dragX, half, this.scale.width - half),
          Phaser.Math.Clamp(dragY, half, this.scale.height - half),
        );
      });

      container.on('dragend', (pointer: Phaser.Input.Pointer) => {
        if (view.packed) return;
        container.setDepth(DEPTH.floorChoices);
        const moved = Phaser.Math.Distance.Between(view.startPos.x, view.startPos.y, pointer.x, pointer.y);
        if (moved < 14) {
          container.setPosition(view.rest.x, view.rest.y);
          if (this.isRoundLive()) void this.handlePick(view.id);
          return;
        }
        if (!this.isRoundLive()) {
          this.slideBack(container, view.rest);
          return;
        }
        if (this.isOverCase(container.x, container.y)) {
          void this.handlePick(view.id);
        } else {
          this.slideBack(container, view.rest);
        }
      });

      container.on('pointerup', () => {
        if (view.dragStarted || view.packed || !this.isRoundLive()) return;
        void this.handlePick(view.id);
      });
    } else {
      container.setInteractive({ useHandCursor: true });
      container.on('pointerup', () => {
        if (view.packed || !this.isRoundLive()) return;
        void this.handlePick(view.id);
      });
    }

    const pop = popIn(this, container, 50 + index * 55);
    return { view, pop };
  }

  /** A pile copy leaves its cell: move its offset art to the container origin at full item size. */
  private detachPileCopy(view: ChoiceView): void {
    if (!view.pile) return;
    const scale = view.container.scale;
    view.container.setPosition(view.container.x + view.art.x * scale, view.container.y + view.art.y * scale);
    view.art.setPosition(0, 0);
    const copySize = pileOffsets(this.pileSize(view.pile)).size;
    if (view.art instanceof Phaser.GameObjects.Image) view.art.setDisplaySize(OBJECT_SIZE, OBJECT_SIZE);
    else view.art.setScale(OBJECT_SIZE / copySize);
    view.container.setScale((copySize / OBJECT_SIZE) * scale);
  }

  private pileSize(key: string): number {
    return this.floorViews.filter((v) => v.pile === key).length + this.packedViews.filter((v) => v.pile === key).length;
  }

  /** Pack slot for the next packed view: copies of one item stack in the same slot. */
  private allocatePackSlot(itemId: string, counted: boolean): { slotIndex: number; stack: number } {
    const same = this.packedViews.filter((v) => v.itemId === itemId && v.slotIndex !== null);
    if (same.length > 0) return { slotIndex: same[0].slotIndex!, stack: same.length };
    const used = new Set(this.packedViews.map((v) => v.slotIndex));
    const free = PACK_SLOTS.map((_, i) => i).filter((i) => !used.has(i));
    const preferred = counted ? free.find((i) => i < BOTTOM_SLOTS) : undefined;
    const slotIndex = preferred ?? free[0] ?? this.packedViews.length % PACK_SLOTS.length;
    return { slotIndex, stack: 0 };
  }

  private packedLocal(slotIndex: number, stack: number): Point {
    const slot = PACK_SLOTS[slotIndex % PACK_SLOTS.length];
    const off = stackOffset(stack);
    return { x: slot.x + off.x, y: slot.y + off.y };
  }

  private slideBack(container: Phaser.GameObjects.Container, rest: Point): void {
    killTweensOfProps(this, container, ['x', 'y', 'scale', 'scaleX', 'scaleY']);
    void tweenAsync(this, {
      targets: container,
      x: rest.x,
      y: rest.y,
      scale: 1,
      duration: isReducedMotion() ? 100 : 220,
      ease: 'Back.easeOut',
    });
  }

  private caseWorldRect(): Rect {
    const cx = this.caseContainer?.x ?? this.layout.caseCenter.x;
    const cy = this.caseContainer?.y ?? this.layout.caseCenter.y;
    const s = this.layout.caseScale;
    const w = CASE_ART_W * s;
    const h = CASE_ART_H * s;
    return { x: cx - w / 2, y: cy - h / 2, width: w, height: h };
  }

  private isOverCase(x: number, y: number): boolean {
    const r = this.caseWorldRect();
    const pad = 32;
    return x >= r.x - pad && x <= r.x + r.width + pad && y >= r.y - pad && y <= r.y + r.height + pad;
  }

  // ---------------------------------------------------------------- HUD

  private profileState() {
    return this.context.store.getProfileState(this.context.requireProfileId(), new Date(this.context.nowMs()));
  }

  private buildHud(): void {
    const state = this.profileState();
    const settings = this.context.store.getState().settings;
    this.context.shell.setRestaurantChrome({
      starCount: state.stars,
      balanceSec: state.balanceSec,
      earnedTodaySec: state.earnedTodaySec,
      dailyCapSec: settings.dailyEarnCapMinutes * 60,
      showTime: this.context.isTimeEarningEnabled(),
      onBack: () => this.goBack(),
      onHelp: () => this.showHelp(),
    });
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

  private showHelp(): void {
    this.session.reportInteraction();
    this.helpOpen = true;
    this.hintTimer?.remove();
    this.speechBatch++;
    void this.speak(homeGameHintRequest('travel-suitcase', FRENCH_ONLY, fr('suitcase.help')));
    this.context.shell.showHelp(fr('suitcase.help').text, () => {
      this.helpOpen = false;
      this.session.reportInteraction();
      this.context.audio.stopAll();
      this.scheduleHint();
    });
  }

  private speak(request: SpeechRequest, maxMs = LINE_MAX_MS): Promise<void> {
    const seq = ++this.speakSeq;
    this.session.reportListening(true);
    const played = this.context.audio.play(request);
    const done = () => {
      if (seq === this.speakSeq) this.session.reportListening(false);
    };
    void played.finally(done);
    return lineSettled(this.context.audio, request, played, () => wait(this, maxMs)).then(done);
  }

  private async speakSequence(
    requests: readonly SpeechRequest[],
    token: number,
    allowInactiveFirst = false,
  ): Promise<void> {
    const batch = ++this.speechBatch;
    let first = allowInactiveFirst;
    for (const req of requests) {
      if (token !== this.visitToken || batch !== this.speechBatch || (!first && !this.sys.isActive())) return;
      first = false;
      await this.speak(req);
    }
  }

  // ---------------------------------------------------------------- round & gameplay

  private isRoundLive(): boolean {
    return this.ready && !this.helpOpen && this.state?.phase === 'asking';
  }

  private clearFloorViews(): void {
    for (const entry of this.floorViews) {
      this.tweens.killTweensOf(entry.container);
      if (entry.container.scene) entry.container.destroy(true);
    }
    this.floorViews = [];
  }

  private clearPackedViews(): void {
    for (const entry of this.packedViews) {
      this.tweens.killTweensOf(entry.container);
      if (entry.container.scene) entry.container.destroy(true);
    }
    this.packedViews = [];
  }

  private refreshLanguageAndPlan(atBoundary: boolean): Lang {
    const c = content();
    const lang = nextRoundLanguage(this.roundLang, atBoundary, FRENCH_ONLY);
    this.roundLang = lang;
    if (atBoundary) {
      this.levelNo = this.skills.level(lang);
      this.plan = planForLevel(c.adaptive.levels[this.levelNo - 1]);
    }
    return lang;
  }

  private startCase(token: number, fromCreate = false): void {
    // During create() the scene status is CREATING, so isActive() is still false.
    if (token !== this.visitToken || (!fromCreate && !this.sys.isActive())) return;
    const c = content();
    const lang = this.refreshLanguageAndPlan(true);

    this.clearFloorViews();
    this.clearPackedViews();

    this.ready = false;
    this.stepHinted = false;
    this.lastEvent = null;

    const built = buildRequest(c, this.plan, this.previousKey, Math.random, [], lang);
    this.previousKey = built.request.key;
    this.currentReqSpec = built.request;

    this.state = createCase({
      choices: built.choices,
      request: {
        kind: built.request.kind,
        targets: built.request.targets,
        needed: built.request.needed,
        groups: built.request.groups,
        counts: built.request.counts,
      },
      requestsPerCase: this.plan.requestsPerCase,
    });

    this.layout = computeLayout(this.scale.width, this.scale.height, shelfCells(built.choices).length);
    if (this.caseContainer) {
      this.caseContainer.setPosition(this.layout.caseCenter.x, this.layout.caseCenter.y);
      this.caseContainer.setScale(this.layout.caseScale);
    }

    const popPromises = this.spawnFloorChoices(built.choices);

    const lines: SpeechRequest[] = [];
    if (this.introPending) {
      this.introPending = false;
      lines.push(introLine(c));
    }
    lines.push(requestLine(c, built.request, lang));
    void this.speakSequence(lines, token, fromCreate);

    void Promise.all(popPromises).then(() => {
      if (token !== this.visitToken || !this.sys.isActive()) return;
      this.ready = true;
      this.scheduleHint();
    });
  }

  private spawnFloorChoices(choices: readonly SuitcaseChoice[]): Promise<void>[] {
    const pops: Promise<void>[] = [];
    let idx = 0;
    shelfCells(choices).forEach((cell, cellIdx) => {
      const spot = this.layout.choiceSpots[cellIdx];
      const isPile = cell[0].id.includes(COPY_SEP);
      const { offsets, size } = pileOffsets(cell.length);
      cell.forEach((choice, k) => {
        const pile = isPile ? { key: baseChoiceId(choice.id), offset: offsets[k], size } : null;
        const { view, pop } = this.createChoiceView(choice, spot, idx++, pile);
        this.floorViews.push(view);
        pops.push(pop);
      });
    });
    return pops;
  }

  private async advanceRequest(token: number): Promise<void> {
    if (token !== this.visitToken || !this.sys.isActive()) return;
    const c = content();
    const lang = this.refreshLanguageAndPlan(false);

    // Pop out remaining unpacked floor items before laying out the fresh choice set.
    const remaining = this.floorViews.filter((v) => !v.packed);
    await Promise.all(
      remaining.map((v, i) => {
        v.container.disableInteractive();
        return popOut(this, v.container, i * 25);
      }),
    );
    if (token !== this.visitToken || !this.sys.isActive()) return;
    this.clearFloorViews();

    const packedItemIds = [...new Set(this.packedViews.map((v) => v.itemId))];
    const built = buildRequest(c, this.plan, this.previousKey, Math.random, packedItemIds, lang);
    this.previousKey = built.request.key;
    this.currentReqSpec = built.request;

    this.state = nextRequest(this.state, {
      choices: built.choices,
      request: {
        kind: built.request.kind,
        targets: built.request.targets,
        needed: built.request.needed,
        groups: built.request.groups,
        counts: built.request.counts,
      },
    });

    this.stepHinted = false;
    this.layout = computeLayout(this.scale.width, this.scale.height, shelfCells(built.choices).length);
    const popPromises = this.spawnFloorChoices(built.choices);

    void this.speakSequence([requestLine(c, built.request, lang)], token);

    await Promise.all(popPromises);
    if (token !== this.visitToken || !this.sys.isActive()) return;
    this.ready = true;
    this.scheduleHint();
  }

  private scheduleHint(): void {
    this.hintTimer?.remove();
    this.hintTimer = this.time.delayedCall(this.ageConfig.hintDelayMs, () => this.giveHint());
  }

  private giveHint(): void {
    if (!this.ready || this.helpOpen || this.state.phase !== 'asking') return;
    this.stepHinted = true;
    this.context.sfx.hint();
    const c = content();
    const lang = this.roundLang ?? FRENCH_ONLY;

    if (this.plan.hintPulse) {
      const remaining = remainingTargets(this.state);
      const rightId = remaining[0];
      const firstView = rightId ? this.floorViews.find((v) => v.id === rightId && !v.packed) : undefined;
      const targetView =
        firstView?.pile != null ? this.topCopy(firstView.pile) : firstView;
      if (targetView) void hintPulse(this, targetView.container);
    }
    void this.speakSequence([requestLine(c, this.currentReqSpec, lang)], this.visitToken);
  }

  /** The copy a tap on a pile takes: the last-added unpacked one (drawn on top). */
  private topCopy(pileKey: string): ChoiceView | undefined {
    const copies = this.floorViews.filter((v) => v.pile === pileKey && !v.packed);
    return copies[copies.length - 1];
  }

  private async handlePick(choiceId: string): Promise<void> {
    if (!this.isRoundLive()) return;
    const token = this.visitToken;
    const alive = () => token === this.visitToken && this.sys.isActive();
    const c = content();
    const lang = this.roundLang ?? FRENCH_ONLY;

    const { state, event } = pick(this.state, choiceId);
    this.lastEvent = event.kind;
    if (event.kind === 'busy') return;

    this.state = state;
    this.hintTimer?.remove();
    this.session.reportInteraction();

    const entry = this.floorViews.find((v) => v.id === choiceId && !v.packed);
    const juice = Juice.for(this);

    if (event.kind === 'other') {
      this.context.sfx.tap();
      if (entry) {
        this.slideBack(entry.container, entry.rest);
        void wobble(this, entry.container);
        juice.burst('sparkle', entry.rest.x, entry.rest.y, 5);
      }
      void this.speakSequence([otherLine(c, choiceId, lang), requestLine(c, this.currentReqSpec, lang)], token);
      this.scheduleHint();
      return;
    }

    if (event.kind === 'enough') {
      // A full pile was tapped again: the copy hops back, "Ça suffit !", then the request again.
      this.context.sfx.tap();
      if (entry) {
        this.slideBack(entry.container, entry.rest);
        void wobble(this, entry.container);
      }
      void this.speakSequence([enoughLine(c), requestLine(c, this.currentReqSpec, lang)], token);
      this.scheduleHint();
      return;
    }

    if (event.kind !== 'packed') return;

    if (event.requestDone) {
      this.ready = false;
      this.skills.record(lang, trialForRequest(this.state.tries, this.stepHinted, this.currentReqSpec.itemId));
      this.stepHinted = false;
    }

    const counted = (this.currentReqSpec.counts?.[event.groupIndex] ?? 1) > 1;
    const { slotIndex, stack } = this.allocatePackSlot(baseChoiceId(choiceId), counted);
    const slotLocal = this.packedLocal(slotIndex, stack);
    const targetWorldX = (this.caseContainer?.x ?? this.layout.caseCenter.x) + slotLocal.x * this.layout.caseScale;
    const targetWorldY = (this.caseContainer?.y ?? this.layout.caseCenter.y) + slotLocal.y * this.layout.caseScale;

    if (entry) {
      this.detachPileCopy(entry);
      entry.packed = true;
      entry.slotIndex = slotIndex;
      entry.stack = stack;
      this.floorViews = this.floorViews.filter((v) => v !== entry);
      this.packedViews.push(entry);
      this.tweens.killTweensOf(entry.container);
      entry.container.disableInteractive();
      entry.container.setDepth(DEPTH.flying);

      await packAndBounce(this, entry.container, targetWorldX, targetWorldY);
      if (!alive()) return;

      await tweenAsync(this, {
        targets: entry.container,
        scale: PACKED_WORLD_SCALE,
        duration: isReducedMotion() ? 60 : 120,
        ease: 'Quad.easeOut',
      });
      if (!alive()) return;

      if (this.packedLayer) {
        entry.container.setPosition(slotLocal.x, slotLocal.y);
        entry.container.setScale(PACKED_WORLD_SCALE / this.layout.caseScale);
        this.packedLayer.add(entry.container);
      }
    }

    juice.burst('sparkle', targetWorldX, targetWorldY, 8);
    this.context.sfx.tap();

    const said = packedLines(c, this.currentReqSpec, event, lang);
    if (!event.requestDone) {
      void this.speakSequence(said, token);
      if (this.ready) this.scheduleHint();
      return;
    }

    if (!event.caseDone) {
      await this.speakSequence(said, token);
      if (!alive()) return;
      await wait(this, isReducedMotion() ? 100 : REQUEST_PAUSE_MS);
      if (!alive()) return;
      await this.advanceRequest(token);
      return;
    }

    // Full case! Celebrate, award star, hop suitcase, clear packed items, start next case.
    const remaining = this.floorViews.filter((v) => !v.packed);
    await Promise.all(
      remaining.map((v, i) => {
        v.container.disableInteractive();
        return popOut(this, v.container, i * 25);
      }),
    );
    if (!alive()) return;
    this.clearFloorViews();

    const caseX = this.caseContainer?.x ?? this.layout.caseCenter.x;
    const caseY = this.caseContainer?.y ?? this.layout.caseCenter.y;
    this.context.sfx.yay();
    this.awardStar(caseX, caseY - 40);

    const hopPromise = this.caseContainer
      ? (async () => {
          await squashStretch(this, this.caseContainer!, this.layout.caseScale, this.layout.caseScale);
          if (!alive() || !this.caseContainer) return;
          await bounce(this, this.caseContainer, 30);
        })()
      : Promise.resolve();

    await Promise.all([
      hopPromise,
      this.speakSequence([...said, closedLine(c), fr('lh.praise.0')], token),
    ]);
    if (!alive()) return;

    await wait(this, isReducedMotion() ? 120 : CASE_CLOSE_HOLD_MS);
    if (!alive()) return;

    await Promise.all(this.packedViews.map((v, i) => popOut(this, v.container, i * 30)));
    if (!alive()) return;

    this.session.reportCelebrating(false);
    this.startCase(token);
  }

  private awardStar(fxX: number, fxY: number): void {
    this.session.complete();
    this.context.recordCompletedRound('language-house', 'travel-suitcase');
    const state = this.profileState();
    state.stars++;
    this.context.store.persist();
    const juice = Juice.for(this);
    juice.burst('confetti', fxX, fxY);
    juice.burst('star', fxX, fxY);
    this.flyStarToCounter(fxX, fxY);
  }

  private trackTransient<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.activeTransients.add(obj);
    return obj;
  }

  private flyStarToCounter(fromX: number, fromY: number): void {
    const finish = () => {
      if (!this.sys.isActive()) return;
      this.context.shell.updateRestaurantChrome({ starCount: this.profileState().stars });
      this.context.shell.bumpStarPill(isReducedMotion() ? 1.08 : 1.35);
    };
    const target = this.starPillGamePoint();
    if (!target) {
      finish();
      return;
    }
    const star = this.trackTransient(
      addFxImage(this, fromX, fromY, 'star', 0.9).setDepth(DEPTH.flying),
    );
    void flyArc(this, star, target.x, target.y, { duration: 650, height: 120, endScale: 0.55, spin: 180 }).then(() => {
      this.destroyObject(star);
      finish();
    });
  }

  private starPillGamePoint(): Point | undefined {
    const r = this.context.shell.starPillRect();
    const canvas = this.game.canvas;
    if (!r || !canvas) return undefined;
    const c = canvas.getBoundingClientRect();
    if (c.width === 0 || c.height === 0) return undefined;
    return {
      x: ((r.left + r.width / 2 - c.left) / c.width) * this.scale.width,
      y: ((r.top + r.height / 2 - c.top) / c.height) * this.scale.height,
    };
  }

  // ---------------------------------------------------------------- e2e (read only)

  getSuitcaseInfo(): SuitcaseInfo | null {
    if (!this.state || !this.layout || !this.roundLang) return null;
    const box = this.game.canvas.getBoundingClientRect();
    const canvasRect = { x: box.left, y: box.top, width: box.width, height: box.height };
    const size = { width: this.scale.width, height: this.scale.height };
    const toPage = (r: Rect): Rect => gameRectToPageRect(r, canvasRect, size);

    const floorInfos = this.floorViews.map((v) => ({
      id: v.id,
      itemId: v.itemId,
      color: v.color,
      packed: false,
      ...(v.pile ? { pile: v.pile } : {}),
      rect: toPage({
        x: v.cell.x - OBJECT_SIZE / 2,
        y: v.cell.y - OBJECT_SIZE / 2,
        width: OBJECT_SIZE,
        height: OBJECT_SIZE,
      }),
    }));

    const packedSide = OBJECT_SIZE * PACKED_WORLD_SCALE;
    const packedInfos = this.packedViews.map((v) => {
      const slot = this.packedLocal(v.slotIndex ?? 0, v.stack);
      const cx = (this.caseContainer?.x ?? this.layout.caseCenter.x) + slot.x * this.layout.caseScale;
      const cy = (this.caseContainer?.y ?? this.layout.caseCenter.y) + slot.y * this.layout.caseScale;
      return {
        id: v.id,
        itemId: v.itemId,
        color: v.color,
        packed: true,
        ...(v.pile ? { pile: v.pile } : {}),
        rect: toPage({
          x: cx - packedSide / 2,
          y: cy - packedSide / 2,
          width: packedSide,
          height: packedSide,
        }),
      };
    });

    const rightIds =
      this.state.phase === 'asking'
        ? remainingTargets(this.state)
        : [];

    return {
      phase: this.state.phase,
      request: this.state.request.kind,
      level: this.levelNo,
      skillKey: this.skills.key(this.roundLang),
      language: this.roundLang,
      stars: this.profileState().stars,
      ready: this.ready && !this.helpOpen,
      hinted: this.stepHinted,
      lastEvent: this.lastEvent,
      rightIds,
      packedCount: this.state.packed.length,
      requestIndex: this.state.requestIndex,
      requestsPerCase: this.state.requestsPerCase,
      choices: [...packedInfos, ...floorInfos],
      caseRect: toPage(this.caseWorldRect()),
    };
  }
}

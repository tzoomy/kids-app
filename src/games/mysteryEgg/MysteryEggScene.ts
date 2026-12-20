// Mystery Egg game shell: the interactive world map (docs/specs/game-shell.md). The nest and egg are HOME in the centre,
// five worlds sit around it joined by cobblestone paths. Tapping the open world makes the friends walk along its path,
// then the world's entry slides (first arrival) and its game start; tapping a closed world only wiggles it (no voice).
// A first-visit intro (4 slides) tells the story. Entry: the big egg button on the map HUD (`mystery-egg-btn`);
// exit: the home button. All media is optional: missing art is drawn, missing sounds are synthesized.
import Phaser from 'phaser';
import type { AppContext } from '../../game/appContext';
import { setAppScreen } from '../../pwa';
import { transitionTo } from '../../anim/transitions';
import { floatIdle } from '../../anim/tweens';
import { ensureSpriteAnim, eggArt } from './art';
import { displaySize } from './assets';
import { FRIEND_SPRITES, displayedVisibleWidth, friendArtY, friendBoxScale } from './friendSprites';
import { boardRectToPage, fitBoard } from './boardView';
import { loadEggAssets, mapArtIds } from './eggAssetLoader';
import { DOOR_OPEN_HOLD_MS, HOME_DOOR, HOME_DOOR_ART_IDS, HomeDoorState, doorHitRect, doorRect, doorTapAllowed } from './homeDoor';
import { GAMES_ROOM_SCENE } from '../../game/homeRoutes';
import { WiggleGuard, mapTapAllowed } from './mapRules';
import { followOrientation } from './orientation';
import { playEggSfx } from './eggSound';
import { heartSlotCentres, type Point2 } from './layout';
import {
  HEART_SLOT_COUNT,
  earnedPieces,
  eggLevel,
  gearFill,
  litHearts,
  loadProgress,
  markEntrySeen,
  markIntroSeen,
  newPieces,
  readyToHatch,
  saveProgress,
  type MysteryEggProgress,
} from './progress';
import { recordWorkshopEntry } from './entryTrace';
import { availableWorkshopLevels, resumeLevel, workshopEntry, workshopPickerLevels, workshopSceneFor } from './workshopLevels';
import { WorkshopLevelPicker, loadLevelPickerArt } from './workshop/levelPickerView';
import { SlideOverlay, type SlideEnd } from './slideView';
import { ENTRY_SLIDES, INTRO_SLIDES, entrySlides } from './slides';
import { drawPieceShape } from './shellArt';
import type { EggPageRect, EggPhase, MysteryEggInfo, WorldInfo } from './types';
import { MIN_TAP } from './ui';
import { bindSceneBack } from '../../game/backNav';
import { WALK_OPTIONS, facingFor, planWalk, walkDurationMs, walkFrame } from './walk';
import {
  FRIEND_HOMES,
  MAP_FRIENDS,
  NEST,
  NEST_GLOW,
  PIECE_ART,
  PIECE_NEST_SPOTS,
  WORLDS,
  worldArtId,
  type FriendId,
  type WorldDef,
  type WorldId,
} from './worlds';

/** The robot's heart panel (bottom centre, 1x scale); socket positions follow Gemini's geometry (layout.ts). */
const PANEL = { x: 640, y: 755, scale: 1 } as const;
const FLIGHT_MS = 1100;

const shownPiecesKey = (profileId: string): string => `mystery-egg-shown-pieces:${profileId}`;

interface Friend {
  id: FriendId;
  /** Positioned by the walk; its child `body` keeps the idle bob, the wiggle and the left/right flip. */
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Container;
  /** `map-<friend>-idle` (drawn placeholder when the file is missing). */
  idle: Phaser.GameObjects.Container;
  /** `map-<friend>-walk` strip (4 frames, 8 fps), null while the strip is missing: the idle art walks instead. */
  walkSprite: Phaser.GameObjects.Sprite | null;
  walking: boolean;
  /** 1 = default side (the art faces right), -1 = flipped while walking left. */
  facing: 1 | -1;
}

interface WorldView {
  def: WorldDef;
  art: Phaser.GameObjects.Container;
}

export class MysteryEggScene extends Phaser.Scene {
  private context!: AppContext;
  private profileId = '';
  private progress!: MysteryEggProgress;
  private ready = false;
  private alive = false;
  private phase: EggPhase = 'hub';
  private overlay: SlideOverlay | null = null;
  /** The home's intro or entry slides are showing (or about to): the top bar (parent button) stays hidden meanwhile. */
  private slidesActive = false;
  /** The Workshop level picker: open (or loading its art) over the map. The parent button stays hidden meanwhile. */
  private picker: WorkshopLevelPicker | null = null;
  private pickerActive = false;
  /** A card was tapped: the level's scene is on its way, so Back must not close the picker any more. */
  private picking = false;
  private readonly worldViews = new Map<WorldId, WorldView>();
  private readonly friends = new Map<FriendId, Friend>();
  private nest: Phaser.GameObjects.Container | null = null;
  private glow: Phaser.GameObjects.Container | null = null;
  private eggShownLevel = 0;
  private readonly piecesInNest = new Set<string>();
  private walk: { world: WorldDef; ids: FriendId[]; routes: Point2[][]; elapsed: number } | null = null;
  private walkingTo: WorldId | null = null;
  private lockedTaps = 0;
  private friendTaps = 0;
  private nestTaps = 0;
  private pieceFlights: string[] = [];
  private doorState = new HomeDoorState();
  private doorArt: Phaser.GameObjects.Container | null = null;
  private doorZone: Phaser.GameObjects.Zone | null = null;
  private doorOpening = false;
  /** One wiggle per target: a new tap stops the running one and restores the rest angle (no stacking). */
  private readonly wiggles = new WiggleGuard<Phaser.GameObjects.Container>((t) => t.setAngle(0));

  constructor() {
    super('MysteryEggScene');
  }

  create(): void {
    setAppScreen('mystery-egg');
    this.context = this.game.registry.get('appContext') as AppContext;
    this.profileId = this.context.requireProfileId();
    this.progress = loadProgress(window.localStorage, this.profileId);
    this.ready = false;
    this.alive = true;
    // `hub`: not interactive yet (assets loading, or a nest piece flying in); `map` only once the child can tap a world.
    this.phase = 'hub';
    this.overlay = null;
    this.slidesActive = false;
    this.picker = null;
    this.pickerActive = false;
    this.picking = false;
    this.worldViews.clear();
    this.friends.clear();
    this.nest = null;
    this.glow = null;
    this.piecesInNest.clear();
    this.walk = null;
    this.walkingTo = null;
    this.lockedTaps = 0;
    this.friendTaps = 0;
    this.nestTaps = 0;
    this.pieceFlights = [];
    this.doorState = new HomeDoorState();
    this.doorArt = null;
    this.doorZone = null;
    this.doorOpening = false;
    this.wiggles.clear();
    // The previous scene's DOM chrome must not stay on top while the art loads; the home chrome (parent button, balance chip)
    // mounts only once the art is decoded and the map is built (`mountHomeChrome`), so a decode stall cannot swallow a press.
    this.context.shell.clearChrome();
    // System Back (docs/specs/home-workshop.md AC-21): during the intro / entry slides it is the skip button; otherwise the home
    // button's `goBack` (profile select in phase `map`, nothing during the walk or a piece flight).
    bindSceneBack(this, this.context.shell.back, 'workshop-home', () => {
      if (this.overlay) this.overlay.skip();
      else if (this.pickerActive) this.onPickerBack();
      else this.goBack();
    });
    followOrientation(this);
    fitBoard(this, '#fdeee0');
    this.scale.on('resize', this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.onResize, this);
      this.alive = false;
      this.context.shell.clearChrome();
      this.overlay?.destroy();
      this.overlay = null;
      this.picker?.destroy();
      this.picker = null;
      this.context.audio.stopAll();
    });
    loadEggAssets(
      this,
      import.meta.env.BASE_URL,
      () => {
        if (!this.alive) return;
        this.build();
        this.ready = true;
        window.__GAME_READY__ = true;
        this.mountHomeChrome();
      },
      [...mapArtIds(), ...HOME_DOOR_ART_IDS],
    );
  }

  /** The workshop's top bar: the parent button (a tap opens the multiplication gate) and the balance chip while time earning is on. */
  private mountHomeChrome(): void {
    const context = this.context;
    context.shell.setHomeChrome({
      balanceSec: context.store.getProfileState(this.profileId, new Date(context.nowMs())).balanceSec,
      showTime: context.isTimeEarningEnabled(),
      onParent: () => context.onRequestParent?.(),
    });
    // The first-visit intro starts before this runs (build() comes first): its slides must not be covered by the top bar.
    if (this.slidesActive || this.pickerActive) context.shell.setHomeChromeVisible(false);
  }

  // ---------------------------------------------------------------- building the map

  private build(): void {
    const registry = this.game.registry;
    const key = shownPiecesKey(this.profileId);
    // A piece earned since the map last showed it flies in now; on the first map of a session everything earned is "shown".
    const shown = (registry.get(key) as string[] | undefined) ?? earnedPieces(this.progress);
    const arriving = newPieces(this.progress, shown);
    registry.set(key, earnedPieces(this.progress));

    // Layers (Gemini's contract): map-bg at (0,0), a procedural path glow, the centre, the tiles, then the characters.
    eggArt(this, 'map-bg', 640, 400).setDepth(0);
    this.drawPathGlow();
    this.addNest(arriving);
    for (const def of WORLDS) this.addWorld(def);
    this.addHeartPanel();
    this.addFriends();
    this.addDoor();

    // No home button on the home screen (Maor, 2026-12-09): the only way back to the profile select is system Back (`goBack`).

    if (!this.progress.introSeen) this.startSlides('intro', null, INTRO_SLIDES, () => {
      this.progress = markIntroSeen(this.progress);
      saveProgress(window.localStorage, this.profileId, this.progress);
      this.afterIntro(arriving);
    });
    else this.afterIntro(arriving);
  }

  /** The door to the games room: drawn at its doorstep, with a clipped tap zone (homeDoor.ts) above everything. */
  private addDoor(): void {
    this.drawDoor();
    const hit = doorHitRect();
    const zone = this.add.zone(hit.x, hit.y, hit.w, hit.h).setDepth(30).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.onDoorTap());
    this.doorZone = zone;
  }

  /**
   * ?e2e=1 only: emits the door zone's `pointerdown` past input hit-testing (the intro overlay covers the zone), so the real
   * tap guard in `onDoorTap` is what is exercised. It never navigates: in phase `map` (where a tap would open the door) it
   * does nothing and returns false, as it does when the zone does not exist yet (docs/PROCESS.md section 4).
   */
  emitDoorPointerDown(): boolean {
    if (!this.doorZone || this.phase === 'map') return false;
    this.doorZone.emit('pointerdown');
    return true;
  }

  private drawDoor(): void {
    this.doorArt?.destroy();
    const d = doorRect();
    this.doorArt = eggArt(this, this.doorState.texture(), d.x, d.y).setScale(HOME_DOOR.scale).setDepth(6);
  }

  private onDoorTap(): void {
    if (!doorTapAllowed({ alive: this.alive, ready: this.ready, phase: this.phase, opening: this.doorOpening })) return;
    if (!this.doorState.open()) return;
    this.doorOpening = true;
    this.context.shell.clearChrome(); // no parent press during the door hold/fade
    this.phase = 'hub'; // non-interactive until the games room opens
    this.drawDoor();
    this.context.sfx.tap();
    this.time.delayedCall(DOOR_OPEN_HOLD_MS, () => {
      if (!this.alive) return;
      this.context.audio.stopAll();
      transitionTo(this, GAMES_ROOM_SCENE, { style: 'fade' });
    });
  }

  private onResize(): void {
    if (!this.alive || !this.ready) return;
    fitBoard(this, '#fdeee0');
    this.picker?.relayout();
  }

  /** The one guard of every map tap (a world, a friend, the nest): only on a live, loaded map in phase `map`. */
  private mapTapOk(): boolean {
    return mapTapAllowed({ alive: this.alive, ready: this.ready, phase: this.phase });
  }

  private afterIntro(arriving: string[]): void {
    if (arriving.length > 0) void this.flyPieces(arriving);
    else this.phase = 'map';
  }

  /** A soft glow drawn in code along each path (the cobblestones are baked into `map-bg`); the open world's path pulses. */
  private drawPathGlow(): void {
    for (const def of WORLDS) {
      const g = this.add.graphics().setDepth(1);
      g.lineStyle(64, 0xffd45e, def.open ? 0.4 : 0.08);
      g.beginPath();
      def.path.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
      g.strokePath();
      if (def.open) this.tweens.add({ targets: g, alpha: { from: 1, to: 0.35 }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  private addWorld(def: WorldDef): void {
    const art = eggArt(this, worldArtId(def), def.x, def.y).setDepth(8);
    if (def.open) {
      const glow = this.add.ellipse(def.x, def.y + 30, def.artW * 0.9, def.artH * 0.7, 0xffe9a8, 0.35).setDepth(7);
      this.tweens.add({ targets: glow, alpha: 0.12, scale: 1.08, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      floatIdle(this, art, 4, 1800 + Math.random() * 400);
    }
    this.worldViews.set(def.id, { def, art });
    // The tap area is a fixed rectangle (the visible art, >= 96 px), above everything, so a wiggling art never moves it.
    const zone = this.add.zone(def.hit.x, def.hit.y, def.hit.w, def.hit.h).setDepth(30).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.onWorldTap(def));
  }

  /** The centrepiece: `map-nest-home`, a procedural glow that grows with the egg level, and the earned piece placeholders. */
  private addNest(arriving: string[]): void {
    const nest = eggArt(this, 'map-nest-home', NEST.x, NEST.y).setDepth(3);
    nest.setInteractive({ useHandCursor: true });
    nest.on('pointerdown', () => {
      if (!this.mapTapOk()) return;
      this.nestTaps++;
      playEggSfx('sfx-robot-beep-2');
      this.wiggle(nest, 6 + this.eggShownLevel * 2);
    });
    this.tweens.add({ targets: nest, angle: 1.2, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.nest = nest;
    this.setGlow(eggLevel(this.progress) - arriving.length);
    for (const piece of earnedPieces(this.progress)) if (!arriving.includes(piece)) this.restPiece(piece);
  }

  /** The egg-progress glow around the nest (level 0..5): more and bigger soft rings as the level rises. */
  private setGlow(level: number, pop = false): void {
    this.glow?.destroy();
    const g = this.add.graphics();
    for (let i = 0; i < level + 1 && level > 0; i++) {
      g.fillStyle(0xfff2a8, 0.1 + level * 0.025);
      g.fillCircle(0, NEST_GLOW.dy, NEST_GLOW.baseRadius + level * NEST_GLOW.perLevel + i * NEST_GLOW.ring);
    }
    const glow = this.add.container(NEST.x, NEST.y, [g]).setDepth(2);
    if (level > 0) this.tweens.add({ targets: glow, alpha: { from: 1, to: 0.6 }, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (pop) this.tweens.add({ targets: this.nest, scale: { from: 1.15, to: 1 }, duration: 420, ease: 'Back.easeOut' });
    this.glow = glow;
    this.eggShownLevel = level;
  }

  /** A nest piece: its art, or the drawn shape while the file is missing. */
  private pieceView(piece: string, x: number, y: number): Phaser.GameObjects.Container {
    const art = PIECE_ART[piece];
    if (art) {
      const view = eggArt(this, art, x, y);
      if (!view.getData('placeholder')) return view;
      view.destroy();
    }
    const g = this.add.graphics();
    drawPieceShape(g, piece, 120);
    return this.add.container(x, y, [g]);
  }

  private restPiece(piece: string): void {
    const spot = PIECE_NEST_SPOTS[piece] ?? { x: NEST.x, y: NEST.y + 40, angle: 0 };
    this.pieceView(piece, spot.x, spot.y).setDepth(4).setAngle(spot.angle).setScale(0.7);
    this.piecesInNest.add(piece);
  }

  /** The robot's heart panel: a lit slot per world that has a success, each with a placeholder gear-fill arc. */
  private addHeartPanel(): void {
    const lit = new Set(litHearts(this.progress));
    eggArt(this, 'heart-panel', PANEL.x, PANEL.y).setDepth(5).setScale(PANEL.scale);
    const sockets = heartSlotCentres(PANEL.x, PANEL.y, displaySize('heart-panel'), PANEL.scale);
    for (let i = 0; i < HEART_SLOT_COUNT; i++) {
      const filled = lit.has(i);
      const slot = eggArt(this, filled ? 'slot-filled' : 'slot-empty', sockets[i].x, sockets[i].y).setDepth(6).setScale(PANEL.scale);
      if (filled) this.tweens.add({ targets: slot, scale: PANEL.scale * 1.12, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const world = WORLDS.find((w) => w.heartSlot === i);
      const fill = world ? gearFill(this.progress, world.id) : 0;
      const ring = this.add.graphics().setDepth(7);
      ring.lineStyle(5, 0x8a8fa8, 0.35);
      ring.strokeCircle(sockets[i].x, sockets[i].y, 31);
      if (fill > 0) {
        ring.lineStyle(6, 0xf2b632, 1);
        ring.beginPath();
        ring.arc(sockets[i].x, sockets[i].y, 31, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fill, false);
        ring.strokePath();
      }
    }
  }

  /**
   * The friends stand by the nest: idle art at rest, the 4-frame walk strip while walking. Scales come from friendSprites.ts: one per
   * friend, plus its own walk scale where the strip's frames are smaller (the frog), so the visible friend keeps its height
   * across the swap and both states stand on the same feet line.
   */
  private addFriends(): void {
    for (const id of MAP_FRIENDS) {
      const home = FRIEND_HOMES[id];
      const root = this.add.container(home.x, home.y).setDepth(14);
      const idle = eggArt(this, `map-${id}-idle`, 0, friendArtY(id, 'idle')).setScale(friendBoxScale(id, 'idle'));
      const walkId = `map-${id}-walk`;
      const spec = ensureSpriteAnim(this, walkId, -1);
      const walkSprite = spec
        ? this.add
            .sprite(0, friendArtY(id, 'walk'), walkId, '0')
            .setDisplaySize(spec.w * friendBoxScale(id, 'walk'), spec.h * friendBoxScale(id, 'walk'))
            .setVisible(false)
        : null;
      const body = this.add.container(0, 0, walkSprite ? [idle, walkSprite] : [idle]);
      body.setSize(Math.max(MIN_TAP, displayedVisibleWidth(id)), FRIEND_SPRITES[id].height);
      root.add(body);
      floatIdle(this, body, 6, 1500 + Math.random() * 500);
      body.setInteractive({ useHandCursor: true });
      body.on('pointerdown', () => {
        if (!this.mapTapOk()) return;
        this.friendTaps++;
        if (id === 'robot') playEggSfx('sfx-robot-beep-1');
        this.wiggle(body, 5);
      });
      this.friends.set(id, { id, root, body, idle, walkSprite, walking: false, facing: 1 });
    }
  }

  /** Swaps a friend between its idle art and its walk strip (the idle art keeps going while the strip is missing). */
  private setWalking(f: Friend, on: boolean): void {
    if (f.walking === on) return;
    f.walking = on;
    if (!f.walkSprite) return;
    f.idle.setVisible(!on);
    f.walkSprite.setVisible(on);
    if (on) f.walkSprite.play(`map-${f.id}-walk`);
    else f.walkSprite.stop().setFrame('0');
  }

  /** Face the walking direction (the art faces right); back to the default side whenever the friend is idle. */
  private setFacing(f: Friend, facing: 1 | -1): void {
    f.facing = facing;
    f.body.setScale(facing, 1);
  }

  /** A short wiggle (angle) of the whole image, then back to rest. */
  private wiggle(target: Phaser.GameObjects.Container, deg: number): void {
    this.wiggles.start(target, () =>
      this.tweens.add({
        targets: target,
        angle: { from: -deg, to: deg },
        duration: 90,
        yoyo: true,
        repeat: 2,
        onComplete: () => {
          target.setAngle(0);
          this.wiggles.finish(target);
        },
      }),
    );
  }

  // ---------------------------------------------------------------- slides

  private startSlides(kind: 'intro' | 'entry', world: WorldId | null, slides: typeof INTRO_SLIDES, done: (end: SlideEnd) => void): void {
    // The parent button (home top bar) is hidden for as long as the slides show; hiding it, not clearChrome(), keeps system Back bound.
    this.slidesActive = true;
    this.context.shell.setHomeChromeVisible(false);
    // The phase flips to `intro` / `entry` only once the overlay exists, so it always comes with a slide in the read hook.
    // The slide images are loaded on demand (the map itself never needs them).
    loadEggAssets(
      this,
      import.meta.env.BASE_URL,
      () => {
        if (!this.alive) return;
        this.phase = kind === 'intro' ? 'intro' : 'entry';
        this.overlay = new SlideOverlay(this, this.context, {
          kind,
          world,
          slides,
          onDone: (end) => {
            this.overlay = null;
            this.slidesActive = false;
            this.context.shell.setHomeChromeVisible(true);
            done(end);
          },
        });
      },
      slides.map((s) => s.image),
    );
  }

  // ---------------------------------------------------------------- tapping a world

  private onWorldTap(def: WorldDef): void {
    if (!this.mapTapOk()) return;
    if (def.open) this.startWalk(def);
    else this.lockedFeedback(def);
  }

  /** A closed world: a cute wiggle, floating z's and a soft pop. No voice line; the child stays on the map. */
  private lockedFeedback(def: WorldDef): void {
    this.lockedTaps++;
    const view = this.worldViews.get(def.id);
    if (view) this.wiggle(view.art, 4);
    this.floatZs(def);
    playEggSfx('sfx-pop');
  }

  private floatZs(def: WorldDef): void {
    for (let i = 0; i < 3; i++) {
      const g = this.add.graphics().setDepth(35);
      g.lineStyle(5, 0x6b5b95, 1);
      const s = 8 + i * 4;
      g.beginPath();
      g.moveTo(-s, -s);
      g.lineTo(s, -s);
      g.lineTo(-s, s);
      g.lineTo(s, s);
      g.strokePath();
      g.setPosition(def.x + 20 + i * 22, def.y - def.artH * 0.25);
      g.setAlpha(0);
      this.tweens.add({ targets: g, alpha: { from: 1, to: 0 }, y: g.y - 70 - i * 14, duration: 1100, delay: i * 220, ease: 'Sine.easeOut', onComplete: () => g.destroy() });
    }
  }

  // ---------------------------------------------------------------- the walk

  private startWalk(def: WorldDef): void {
    this.phase = 'walking';
    this.walkingTo = def.id;
    // The picker's art loads on demand: start it now, so the walk to the door (seconds) hides the download and the picker opens on arrival.
    if (def.id === 'workshop' && workshopEntry(this.progress).kind === 'picker') {
      loadLevelPickerArt(this, workshopPickerLevels(this.progress, availableWorkshopLevels()), () => undefined);
    }
    // The friend with the shortest route leads; the others follow in a line and queue up behind it at the door.
    const plan = planWalk(FRIEND_HOMES, MAP_FRIENDS, def);
    this.walk = { world: def, ids: plan.ids, routes: plan.routes, elapsed: 0 };
  }

  update(_time: number, delta: number): void {
    const walk = this.walk;
    if (!walk || !this.alive) return;
    walk.elapsed += Math.min(delta, 120);
    const frame = walkFrame(walk.routes, walk.elapsed, WALK_OPTIONS);
    walk.ids.forEach((id, i) => {
      const f = this.friends.get(id);
      if (!f) return;
      const w = frame.friends[i];
      f.root.setPosition(w.x, w.y + w.bob);
      // Whoever stands lower on the map is in front, so friends that overlap a little look like a group.
      f.root.setDepth(14 + w.y / 1000);
      this.setWalking(f, w.moving);
      this.setFacing(f, facingFor({ moving: w.moving, angle: w.angle, current: f.facing }));
    });
    if (frame.done || walk.elapsed > walkDurationMs(walk.routes, WALK_OPTIONS) + 400) {
      this.walk = null;
      for (const f of this.friends.values()) {
        this.setWalking(f, false);
        this.setFacing(f, 1);
      }
      this.arrive(walk.world);
    }
  }

  /** Re-read this profile's save (the parent's progress reset). */
  reloadProgressFromStorage(): void {
    if (!this.profileId) return;
    this.progress = loadProgress(window.localStorage, this.profileId);
  }

  private arrive(def: WorldDef): void {
    const slides = entrySlides(def.id);
    if (slides.length > 0 && !this.progress.entrySeen.includes(def.id)) {
      this.startSlides('entry', def.id, ENTRY_SLIDES[def.id] ?? slides, () => {
        this.progress = markEntrySeen(this.progress, def.id);
        saveProgress(window.localStorage, this.profileId, this.progress);
        this.enterGame(def);
      });
    } else {
      this.enterGame(def);
    }
  }

  private enterGame(def: WorldDef): void {
    if (!this.alive || !def.gameScene) {
      this.phase = 'map';
      this.walkingTo = null;
      return;
    }
    this.context.audio.stopAll();
    if (def.id === 'workshop') {
      // Resume level 1 -> that level directly; every level won -> the end screen; otherwise the wordless picker (AC-25).
      const entry = workshopEntry(this.progress);
      if (entry.kind === 'picker') this.openPicker();
      else this.enterWorkshopScene(entry.scene);
      return;
    }
    transitionTo(this, def.gameScene, { style: 'fade' });
  }

  private enterWorkshopScene(scene: string): void {
    recordWorkshopEntry({ scene, resume: resumeLevel(this.progress) });
    transitionTo(this, scene, { style: 'fade', data: { fromHub: true } });
  }

  // ---------------------------------------------------------------- the Workshop level picker

  /** Opens the picker over the map (levels 1..resume). The friends stand at the Workshop door under it until it closes. */
  private openPicker(): void {
    this.pickerActive = true;
    this.picking = false;
    this.context.shell.setHomeChromeVisible(false);
    const available = availableWorkshopLevels();
    const levels = workshopPickerLevels(this.progress, available);
    const resume = resumeLevel(this.progress, available);
    loadLevelPickerArt(this, levels, () => {
      if (!this.alive || !this.pickerActive) return;
      this.picker = new WorkshopLevelPicker(this, {
        levels,
        resume,
        tap: () => this.context.sfx.tap(),
        onPick: (level) => this.pickLevel(level),
        onClose: () => this.closePicker(),
      });
      this.phase = 'picker';
    });
  }

  /** System Back while the picker shows or its art is still loading: close it (not while a card's level is already opening). */
  private onPickerBack(): void {
    if (!this.picking) this.closePicker();
  }

  /** The home disc / system Back: back to the map, the parent button shown again, the friends home, taps live again. */
  private closePicker(): void {
    if (!this.alive || this.picking) return;
    this.picker?.destroy();
    this.picker = null;
    this.pickerActive = false;
    this.walk = null;
    this.walkingTo = null;
    for (const [id, f] of this.friends) {
      const home = FRIEND_HOMES[id];
      f.root.setPosition(home.x, home.y).setDepth(14);
      this.setWalking(f, false);
      this.setFacing(f, 1);
    }
    this.context.shell.setHomeChromeVisible(true);
    this.phase = 'map';
  }

  /**
   * A card tap: stop the audio and open that level as from the hub (fromHub: a win of the resume level advances, a replay of an
   * earlier level changes nothing). The phase stays 'picker' (never 'map'), so a system Back during the fade cannot leave to the
   * profile select (onPickerBack ignores it too).
   */
  private pickLevel(level: number): void {
    if (!this.alive || this.picking) return;
    this.picking = true;
    this.phase = 'picker';
    this.context.sfx.tap();
    this.context.audio.stopAll();
    this.enterWorkshopScene(workshopSceneFor(level));
  }

  // ---------------------------------------------------------------- a piece flies into the nest

  /** Back from a game: each newly earned piece flies from its world's door into the nest and the nest glow grows. */
  private async flyPieces(pieces: string[]): Promise<void> {
    this.phase = 'hub';
    for (const piece of pieces) {
      if (!this.alive) return;
      const world = WORLDS.find((w) => w.piece === piece);
      const from = world?.door ?? { x: NEST.x, y: NEST.y - 200 };
      const spot = PIECE_NEST_SPOTS[piece] ?? { x: NEST.x, y: NEST.y + 40, angle: 0 };
      const flyer = this.pieceView(piece, from.x, from.y).setDepth(50).setScale(1);
      await new Promise<void>((resolve) => {
        this.tweens.add({
          targets: flyer,
          x: spot.x,
          y: spot.y,
          angle: 720 + spot.angle,
          scale: 0.7,
          delay: 400,
          duration: FLIGHT_MS,
          ease: 'Sine.easeInOut',
          onComplete: () => resolve(),
        });
      });
      if (!this.alive) return;
      flyer.destroy();
      this.restPiece(piece);
      this.setGlow(this.eggShownLevel + 1, true);
      playEggSfx('sfx-robot-beep-3');
      this.pieceFlights.push(piece);
      await new Promise<void>((resolve) => this.time.delayedCall(450, () => resolve()));
    }
    // Only the flight's own 'hub' phase becomes 'map': never over a picker or a walk.
    if (this.alive && this.phase === 'hub') this.phase = 'map';
  }

  private goBack(): void {
    if (this.phase !== 'map') return;
    this.context.sfx.tap();
    this.context.onExitToProfileSelect?.();
  }

  // ---------------------------------------------------------------- e2e read hook

  /** ?e2e=1 read hook. */
  getMysteryEggInfo(): MysteryEggInfo {
    const rects: MysteryEggInfo['rects'] = {};
    if (this.ready) {
      const hit = doorHitRect();
      rects.gamesDoor = boardRectToPage(this, hit.x, hit.y, hit.w, hit.h);
    }
    Object.assign(rects, this.picker?.rects() ?? {});
    for (const def of WORLDS) rects[`world-${def.id}`] = boardRectToPage(this, def.hit.x, def.hit.y, def.hit.w, def.hit.h);
    const slideRects: { skipBtn?: EggPageRect; slideTap?: EggPageRect } = this.overlay?.rects() ?? {};
    if (this.overlay && slideRects.skipBtn && slideRects.slideTap) {
      rects.skipBtn = slideRects.skipBtn;
      rects.slideTap = slideRects.slideTap;
    }
    const worlds = {} as Record<WorldId, WorldInfo>;
    for (const def of WORLDS) {
      const w = this.progress.worlds[def.id];
      worlds[def.id] = { open: def.open, level: w.level, completed: [...w.completed], fill: gearFill(this.progress, def.id) };
    }
    const worldAngles = {} as Record<WorldId, number>;
    for (const def of WORLDS) worldAngles[def.id] = Math.round((this.worldViews.get(def.id)?.art.angle ?? 0) * 100) / 100;
    const friendFacing: Partial<Record<FriendId, 1 | -1>> = {};
    for (const [id, f] of this.friends) friendFacing[id] = f.facing;
    const friendPositions: Partial<Record<FriendId, { x: number; y: number }>> = {};
    for (const [id, f] of this.friends) friendPositions[id] = { x: Math.round(f.root.x), y: Math.round(f.root.y) };
    return {
      scene: 'MysteryEggScene',
      phase: this.phase,
      ready: this.ready,
      heartsLit: litHearts(this.progress),
      eggLevel: this.eggShownLevel,
      featherInNest: this.piecesInNest.has('feather'),
      failedRuns: 0,
      hintsGiven: 0,
      speaking: null,
      hintVisible: false,
      slotFilled: false,
      ballAtStart: true,
      partsInTray: [],
      rects,
      map: {
        workshopLevel: resumeLevel(this.progress),
        door: this.doorState.state,
        heartFill: Array.from({ length: HEART_SLOT_COUNT }, (_, i) => {
          const world = WORLDS.find((w) => w.heartSlot === i);
          return world ? gearFill(this.progress, world.id) : 0;
        }),
        pieces: [...this.piecesInNest],
        readyToHatch: readyToHatch(this.progress),
        friends: [...this.friends.keys()],
        friendPositions,
        friendFacing,
        worlds,
        worldAngles,
        wiggling: this.wiggles.size,
        slide: this.overlay ? this.overlay.info : null,
        introSeen: this.progress.introSeen,
        introSeenVersion: this.progress.introSeenVersion,
        entrySeen: [...this.progress.entrySeen],
        walkingTo: this.walkingTo,
        lockedTaps: this.lockedTaps,
        pieceFlights: [...this.pieceFlights],
        friendTaps: this.friendTaps,
        nestTaps: this.nestTaps,
        ...(this.picker ? { picker: this.picker.info } : {}),
      },
    };
  }
}

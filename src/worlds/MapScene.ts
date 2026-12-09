import Phaser from 'phaser';
import type { AppContext } from '../game/appContext';
import { drawWorldBuilding, paintMapBackdrop } from '../assets/vectorArt';
import type { MapPin } from '../ui/hud';
import { heLine } from '../content/voiceLines';
import { transitionTo } from '../anim/transitions';
import { popIn, floatIdle, pressSquash } from '../anim/tweens';
import { setAppScreen } from '../pwa';
import { Character } from '../anim/Character';
import { loadOutfitArt } from '../core/wardrobe/outfitArt';
import { currentOutfitItems, dressCharacter } from '../core/wardrobe/dress';
import { computeMapBearPlacement } from './mapBear';
import { LEISURE_PICKER_GAMES } from '../ui/picker/pickerModel';
import { worldEntry, type WorldEntry } from '../ui/picker/trailModel';
import { stationsForActiveProfile, worldPickerOptions } from './worldTrail';
import { HOME_SCENE } from '../game/homeRoutes';
import { coverRect, GAMES_ROOM_BG, gamesRoomBgUrl } from './gamesRoomBackdrop';
import { loadWardrobeState } from '../core/wardrobe/store';
import { BLOOM_SIZE, bloomCount, bloomPlacements, ISLAND_BG } from './islandBlooms';
import { LEISURE_PENDING_RETURN, pendingReturnForLaunch, setPendingWorldReturn, takePendingWorldReturn } from './pendingWorldReturn';

type WorldDef = AppContext['content']['worlds']['worlds'][number];

/** Module scope = once per page load / app session. */
let mapGuidancePlayed = false;

export class MapScene extends Phaser.Scene {
  /** Building objects by world id (read-only access for the e2e hit-rectangle hook). */
  private readonly buildings = new Map<string, Phaser.GameObjects.Container>();

  constructor() {
    super('MapScene');
  }

  /** Current tap rectangle of a world's building in game coordinates (follows the idle float), or null. */
  getBuildingRect(worldId: string): { x: number; y: number; width: number; height: number } | null {
    const b = this.buildings.get(worldId);
    if (!b || !b.scene) return null;
    const width = b.width * Math.abs(b.scaleX);
    const height = b.height * Math.abs(b.scaleY);
    return { x: b.x - width / 2, y: b.y - height / 2, width, height };
  }

  preload(): void {
    // Backdrop fallback (AC-24): the island (queued at boot from ART_MANIFEST), else the old wooden room,
    // else create() draws the vector backdrop.
    if (!this.textures.exists(ISLAND_BG.key) && !this.textures.exists(GAMES_ROOM_BG.id)) {
      this.load.image(GAMES_ROOM_BG.id, gamesRoomBgUrl());
    }
  }

  create(): void {
    setAppScreen('map');
    const context = this.game.registry.get('appContext') as AppContext;
    const { worlds } = context.content.worlds;
    const bgKey = this.textures.exists(ISLAND_BG.key) ? ISLAND_BG.key : GAMES_ROOM_BG.id;
    if (this.textures.exists(bgKey)) {
      const r = coverRect(this.scale.width, this.scale.height);
      this.add.image(r.x, r.y, bgKey).setOrigin(0, 0).setScale(r.scale).setDepth(-20);
    } else {
      paintMapBackdrop(this);
    }
    // Simple island (AC-24): one static flower sticker per distinct learning game played; read-only, no minutes.
    const blooms = bloomCount(loadWardrobeState(window.localStorage, context.requireProfileId()));
    for (const b of bloomPlacements(this.scale.width, this.scale.height, blooms)) {
      if (this.textures.exists(b.key)) this.add.image(b.x, b.y, b.key).setDisplaySize(BLOOM_SIZE, BLOOM_SIZE).setDepth(-10);
    }

    const cx = this.scale.width / 2;
    const cy = this.scale.height * 0.55;
    const portrait = this.scale.height > this.scale.width;
    // 7 or more worlds: four columns in landscape (two rows); portrait keeps three columns (three rows).
    const cols = Math.min(!portrait && worlds.length > 6 ? 4 : 3, worlds.length);
    // Keep the grid's right edge (building half-width 90) clear of the DOM egg button (.shell-egg-btn: right max(2.5vmin),
    // width max(96 CSS px, 15vmin)): its left edge in game px, with 10 px to spare. Near-square screens reach furthest in.
    // 10 (not more) keeps the bloom pair at x 625/655 between columns 1 and 2 of row two.
    const vmin = Math.min(this.scale.width, this.scale.height);
    const eggLeft = this.scale.width - 0.025 * vmin - Math.max(96 * (this.scale.displayScale?.x || 1), 0.15 * vmin);
    const spacingEgg = cols > 1 ? (2 * (eggLeft - 10 - 90 - cx)) / (cols - 1) : Infinity;
    const spacingX = Math.min(portrait ? 210 : 280, this.scale.width / (cols + (portrait ? 0.85 : 0.4)), portrait ? Infinity : spacingEgg);
    const spacingY = Math.min(portrait ? 230 : 250, this.scale.height * (portrait ? 0.3 : 0.36));
    const rows = Math.ceil(worlds.length / cols);
    const startX = cx - ((cols - 1) * spacingX) / 2;
    const startY = cy - ((rows - 1) * spacingY) / 2 + (portrait ? this.scale.height * 0.04 : 0);

    this.buildings.clear();
    const pins: MapPin[] = [];
    // Set once the child has tapped anything, so the "where to go" line never talks over a tap.
    let touched = false;

    worlds.forEach((world, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * spacingX;
      const y = startY + row * spacingY;
      const locked = world.status === 'locked';
      const building = drawWorldBuilding(this, world.id, locked, 180);
      building.setPosition(x, y);
      this.buildings.set(world.id, building);
      building.setAlpha(locked ? 0.72 : 1);

      // Staggered pop-in, then a gentle idle float.
      void popIn(this, building, 80 + i * 70).then(() => {
        if (building.scene) floatIdle(this, building, 8, 1800 + i * 140);
      });

      building.setInteractive({ useHandCursor: true });
      building.on('pointerdown', () => {
        context.sfx.tap();
        touched = true;
        context.audio.stopAll();
        void pressSquash(this, building);
        if (world.status === 'locked') {
          context.shell.showToast(`${context.content.he.worldMap.comingSoon} 🌱`);
          void context.audio.play(heLine('map.comingSoon'));
          return;
        }
        if (world.status === 'leisure') {
          this.openLeisurePicker(context, world.id);
          return;
        }
        // Registry-driven entry for every open learning world (docs/specs/station-trail.md): 2+ games open the
        // station trail picker, exactly one game is entered directly, and a world with no game yet opens the empty
        // coming-soon picker. No station is ever locked.
        const entry = worldEntry(stationsForActiveProfile(context, world.id));
        if (this.openWorldPicker(context, world, entry)) {
          if (entry.kind === 'none') void context.audio.play(heLine('map.comingSoon'));
          return;
        }
        // A direct single-game world leaves no pending return: its back shows the bare map.
        if (entry.kind === 'direct') transitionTo(this, entry.game.sceneKey, { style: 'iris', ...this.buildingOrigin(world.id) });
      });

      const labels: Record<string, string> = {
        'language-house': context.content.he.worldMap.languageHouse,
        'number-garden': context.content.he.worldMap.numberGarden,
        'nature-lab': context.content.he.worldMap.natureLab,
        'science-world': context.content.he.worldMap.scienceWorld,
        'art-studio': context.content.he.worldMap.artStudio,
        'memory-world': context.content.he.worldMap.memoryWorld,
        'leisure-corner': context.content.he.worldMap.leisureCorner,
      };

      pins.push({
        id: world.id,
        label: labels[world.id] ?? world.id,
        locked,
        comingSoon: locked ? context.content.he.worldMap.comingSoon : undefined,
        gameX: x,
        gameY: y + 88,
      });
    });

    this.spawnMascot(
      context,
      worlds.map((_, i) => ({ x: startX + (i % cols) * spacingX, y: startY + Math.floor(i / cols) * spacingY })),
    );

    const paintChrome = () => {
      const profileState = context.store.getProfileState(context.requireProfileId(), new Date(context.nowMs()));
      context.shell.setMapChrome({
        title: context.content.he.worldMap.title,
        balanceSec: profileState.balanceSec,
        showTime: context.isTimeEarningEnabled(),
        onParent: () => context.onRequestParent?.(),
        onWardrobe: () => {
          context.sfx.tap();
          context.audio.stopAll();
          context.shell.hideGamePicker();
          transitionTo(this, 'WardrobeScene', { style: 'fade' });
        },
        onMysteryEgg: () => {
          context.sfx.tap();
          context.audio.stopAll();
          context.shell.hideGamePicker();
          transitionTo(this, HOME_SCENE, { style: 'fade' });
        },
        pins,
        canvas: this.game.canvas,
        gameWidth: this.scale.width,
        gameHeight: this.scale.height,
      });
    };
    paintChrome();
    // A resize only moves the pins (they follow the canvas): there is no need to rebuild (and replace) the whole top bar.
    const repositionPins = () =>
      context.shell.updateMapPins({ pins, canvas: this.game.canvas, gameWidth: this.scale.width, gameHeight: this.scale.height });
    this.scale.on('resize', repositionPins);
    window.addEventListener('resize', repositionPins);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', repositionPins);
      window.removeEventListener('resize', repositionPins);
    });

    // One gentle "where shall we go" line per app session (not every visit), after a short pause.
    if (!mapGuidancePlayed) {
      this.time.delayedCall(1200, () => {
        if (touched) return;
        mapGuidancePlayed = true;
        void context.audio.play(heLine('map.choose'));
      });
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      context.audio.stopAll();
      context.shell.hideGamePicker();
    });

    // Back from a game launched from a house trail or the leisure picker reopens that overlay (one-shot).
    if (this.reopenPendingReturn(context)) touched = true;

    window.__GAME_READY__ = true;
  }

  /** Centre of a world's building (the iris origin of a launch), following its idle float; the map centre if it is missing. */
  private buildingOrigin(worldId: string): { originX: number; originY: number } {
    const r = this.getBuildingRect(worldId);
    if (!r) return { originX: this.scale.width / 2, originY: this.scale.height / 2 };
    return { originX: r.x + r.width / 2, originY: r.y + r.height / 2 };
  }

  /**
   * Opens the Leisure Corner picker, or shows the 0:00 toast when time earning is on and the balance is empty.
   * A pick leaves the leisure picker pending, so the game's back reopens it. Returns whether the picker opened.
   */
  private openLeisurePicker(context: AppContext, worldId: string): boolean {
    const profileState = context.store.getProfileState(context.requireProfileId(), new Date(context.nowMs()));
    if (context.isTimeEarningEnabled() && profileState.balanceSec <= 0) {
      context.shell.showToast(`⏳ 0:00`);
      return false;
    }
    context.shell.showGamePicker({
      games: LEISURE_PICKER_GAMES,
      title: context.content.he.gamePicker.leisureTitle,
      onPick: (game) => {
        context.shell.hideGamePicker();
        context.sfx.tap();
        setPendingWorldReturn(pendingReturnForLaunch('leisure'));
        transitionTo(this, game.sceneKey, { style: 'iris', ...this.buildingOrigin(worldId) });
      },
      onClose: () => {
        context.shell.hideGamePicker();
        context.sfx.tap();
      },
    });
    return true;
  }

  /**
   * Opens a learning world's picker for `entry`: the station trail (2+ games) or the empty coming-soon picker (no
   * game). Returns false for a direct single-game world (no picker). A station pick leaves that world's trail
   * pending, so the game's back reopens it; closing the picker leaves nothing pending.
   */
  private openWorldPicker(context: AppContext, world: WorldDef, entry: WorldEntry): boolean {
    const t = context.content.he.gamePicker;
    const options = worldPickerOptions(entry, {
      title: world.id === 'science-world' ? t.scienceWorldTitle : world.nameHe,
      // Science World has its own gentle text; a future empty world falls back to the generic "coming soon".
      emptyText: world.id === 'science-world' ? t.scienceWorldEmpty : context.content.he.worldMap.comingSoon,
    });
    if (!options) return false;
    // The child picks a station (or closes the picker and stays on the map).
    context.shell.showGamePicker({
      ...options,
      onPick: (game) => {
        context.shell.hideGamePicker();
        context.sfx.tap();
        setPendingWorldReturn(pendingReturnForLaunch('trail', world.id));
        transitionTo(this, game.sceneKey, { style: 'iris', ...this.buildingOrigin(world.id) });
      },
      onClose: () => {
        context.shell.hideGamePicker();
        context.sfx.tap();
      },
    });
    return true;
  }

  /**
   * Takes the pending return (docs/specs/station-trail.md "Leaving") and reopens it: the leisure picker (same
   * balance guard as a building tap) or the world's station trail, rebuilt from the current profile state. A locked
   * or missing world, or one that is no longer a trail, leaves the bare map. Returns whether a picker opened.
   */
  private reopenPendingReturn(context: AppContext): boolean {
    const target = takePendingWorldReturn();
    if (target === null) return false;
    const { worlds } = context.content.worlds;
    if (target === LEISURE_PENDING_RETURN) {
      const leisure = worlds.find((w) => w.status === 'leisure');
      return leisure ? this.openLeisurePicker(context, leisure.id) : false;
    }
    const world = worlds.find((w) => w.id === target);
    if (!world || world.status === 'locked' || world.status === 'leisure') return false;
    const entry = worldEntry(stationsForActiveProfile(context, world.id));
    if (entry.kind !== 'picker') return false;
    return this.openWorldPicker(context, world, entry);
  }

  /**
   * Decorative bear in a free margin (src/worlds/mapBear.ts). It wears the current profile's outfit, read afresh every
   * time the map is created, so a profile switch or a change made in the Wardrobe shows on return (AC-15, AC-16).
   * It is never interactive: the HUD wardrobe button is the only way into the Wardrobe.
   */
  private spawnMascot(context: AppContext, buildings: ReadonlyArray<{ x: number; y: number }>): void {
    const spot = computeMapBearPlacement({ width: this.scale.width, height: this.scale.height, buildings, buildingSize: 180 });
    const character = new Character(this, { kind: 'bear', x: spot.x, y: spot.y, displayHeight: spot.displayHeight });
    const items = currentOutfitItems(window.localStorage, context.requireProfileId(), context.currentAgeTrack());
    dressCharacter(this, character, 'bear', items);
    loadOutfitArt(this, 'bear', items, () => {
      dressCharacter(this, character, 'bear', items);
    });
  }
}

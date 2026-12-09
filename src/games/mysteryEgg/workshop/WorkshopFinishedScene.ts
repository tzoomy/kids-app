// The Workshop "you finished" end screen (Maor's 30-level plan): the hub opens it instead of replaying the last level once every
// level config is won (workshopLevels.ts `workshopHubScene`). Wordless like the levels: the workshop background, both sleepers awake,
// Bip cheering with his bravo line, and one home button back to the Workshop hub. Art = the existing image-model library only.
import Phaser from 'phaser';
import type { AppContext } from '../../../game/appContext';
import { setAppScreen } from '../../../pwa';
import { transitionTo } from '../../../anim/transitions';
import { createRobot, eggArt, type RobotView } from '../art';
import { boardRectToPage, fitBoard } from '../boardView';
import { loadEggAssets } from '../eggAssetLoader';
import { playEggSfx } from '../eggSound';
import { followOrientation } from '../orientation';
import { eggSpeechRequest } from '../speech';
import type { WorkshopFinishedInfo } from '../types';
import { BUTTON, makeButton, type EggButton } from '../ui';
import { availableWorkshopLevels, workshopLevelScenes } from '../workshopLevels';
import { hudHomePlacement, playButtonPlacement } from './hud';
import { VO_REGISTRY } from './voice/voRegistry';
import { bindSceneBack } from '../../../game/backNav';

export const FINISHED_SCENE_KEY = 'WorkshopFinishedScene';
const ART = ['bg-moustache-sky', 'bg-moustache-back', 'bg-moustache-mid', 'bg-moustache-fg', 'char-moustache-awake', 'char-bruno-awake', 'robot', 'robot-blink'];
const BRAVO = 'win-bravo';

export class WorkshopFinishedScene extends Phaser.Scene {
  private context!: AppContext;
  private alive = false;
  private ready = false;
  private robot: RobotView | null = null;
  private homeBtn: EggButton | null = null;
  private playBtn: EggButton | null = null;

  constructor() {
    super(FINISHED_SCENE_KEY);
  }

  create(): void {
    setAppScreen('mystery-egg-build');
    this.context = this.game.registry.get('appContext') as AppContext;
    this.alive = true;
    this.ready = false;
    this.robot = null;
    this.homeBtn = null;
    this.playBtn = null;
    this.context.shell.clearChrome();
    // System Back = the home button (back to the hub).
    bindSceneBack(this, this.context.shell.back, 'finished-home', () => this.goHub());
    followOrientation(this);
    fitBoard(this, '#f1dcc2');
    const refit = (): void => {
      if (!this.alive) return;
      fitBoard(this, '#f1dcc2');
      this.fitButtons();
    };
    this.scale.on('resize', refit);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', refit);
      this.alive = false;
      this.context.audio.stopAll();
    });
    loadEggAssets(this, import.meta.env.BASE_URL, () => {
      if (this.alive) this.build();
    }, ART);
  }

  private build(): void {
    ['bg-moustache-sky', 'bg-moustache-back', 'bg-moustache-mid'].forEach((id, i) => eggArt(this, id, 640, 400).setDepth(i * 0.1));
    const moustache = eggArt(this, 'char-moustache-awake', 300, 600).setDepth(9).setScale(0.6);
    const bruno = eggArt(this, 'char-bruno-awake', 980, 610).setDepth(9).setScale(0.5);
    for (const [view, delay] of [[moustache, 0], [bruno, 250]] as const) {
      this.tweens.add({ targets: view, y: view.y - 24, duration: 420, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    eggArt(this, 'bg-moustache-fg', 640, 400).setDepth(12.5);
    this.robot = createRobot(this, 640, 520);
    this.robot.container.setDepth(25).setScale(0.8);
    this.robot.cheer(4000);
    playEggSfx('sfx-success');
    this.sayBravo();
    // Same sizes as the in-level HUD (58 CSS px home in the top-right corner, a Play pill of at least 60 CSS px at the bottom), at the live board scale.
    this.homeBtn = makeButton(this, 0, 0, 1, 1, BUTTON.home, () => this.goHub(), 0);
    this.playBtn = makeButton(this, 0, 0, 1, 1, BUTTON.play, () => this.replay(), 0);
    this.homeBtn.container.setDepth(1000);
    this.playBtn.container.setDepth(1000);
    this.fitButtons();
    this.time.addEvent({ delay: 500, loop: true, callback: () => this.fitButtons() });
    this.ready = true;
    window.__GAME_READY__ = true;
  }

  private sayBravo(): void {
    const line = VO_REGISTRY.lines.get(BRAVO);
    const own = line?.slots[line.lang];
    const request = own && 'assetId' in own ? eggSpeechRequest(own.assetId, 'game') : null;
    if (request) void this.context.audio.play(request).catch(() => false);
  }

  /** CSS px per board px right now (the board is letterboxed; in portrait one board px is fewer CSS px). */
  private boardScale(): number {
    return boardRectToPage(this, 0, 0, 1, 1).width;
  }

  private fitButtons(): void {
    const s = this.boardScale();
    if (!this.alive || !this.homeBtn || !this.playBtn || !Number.isFinite(s) || s <= 0) return;
    const home = hudHomePlacement(s);
    this.homeBtn.setArtSize(home.disc, home.disc);
    this.homeBtn.fitHit(home.hit);
    this.homeBtn.container.setPosition(home.x, home.y);
    const play = playButtonPlacement(s);
    this.playBtn.setArtSize(play.w, play.h);
    this.playBtn.container.setPosition(640, play.y);
  }

  /**
   * Play again: the level just finished (the last one), not level 1. The resume point stays past the last level (finished: a replay
   * changes nothing, `advanceAfterWin`), and the replayed level's Continue goes to the home hub, like every level's Continue.
   */
  private replay(): void {
    const available = availableWorkshopLevels();
    const last = available[available.length - 1];
    const scene = last === undefined ? undefined : workshopLevelScenes()[last];
    if (!scene) return;
    this.context.sfx.tap();
    this.context.audio.stopAll();
    transitionTo(this, scene, { style: 'fade', data: { fromHub: true } });
  }

  private goHub(): void {
    this.context.sfx.tap();
    transitionTo(this, 'MysteryEggScene', { style: 'fade' });
  }

  /** ?e2e=1 read hook: readiness and the page rect of the home button. Reads only. */
  getWorkshopFinishedInfo(): WorkshopFinishedInfo {
    const rects: WorkshopFinishedInfo['rects'] = {};
    const b = this.homeBtn;
    if (b && b.container.visible) rects.homeBtn = boardRectToPage(this, b.container.x + b.hitOffsetX, b.container.y + b.hitOffsetY, b.hitWidth, b.hitHeight);
    const p = this.playBtn;
    if (p && p.container.visible) rects.playBtn = boardRectToPage(this, p.container.x + p.hitOffsetX, p.container.y + p.hitOffsetY, p.hitWidth, p.hitHeight);
    return { scene: FINISHED_SCENE_KEY, ready: this.ready, rects };
  }
}

import Phaser from 'phaser';
import type { AppContext } from '../../game/appContext';
import type { LearningSession } from '../../core/leisure';
import { buildMeta, type SkillSession, type TrialResult } from '../../core/adaptive';
import type { AgeTrackConfig, OrchestraInstrumentId, OrchestraSupport, KitchenOrchestraContent } from '../../content/schema';
import { Character } from '../../anim/Character';
import { Juice } from '../../anim/juice';
import { transitionTo } from '../../anim/transitions';
import { popIn, wait } from '../../anim/tweens';
import { glowInstrument, pulseInstrumentGlow, tapInstrument } from '../../anim/worldMotion';
import { instrumentArtKey, fxArtKey, sceneArtKey, keyForUrl } from '../../anim/artRegistry';
import { setAppScreen } from '../../pwa';
import type { Lang } from '../templates/choiceServe';
import { nextRoundLanguage } from '../restaurant/trialTracker';
import {
  buildTrial,
  checkEchoTap,
  orchestraLevers,
  keepsGlowLit,
  noteGapMs,
  noteHoldMs,
  replaySpeed,
  showsVisualSupport,
  type OrchestraTrial,
} from './orchestraGame';
import { computeOrchestraLayout, computeReverseBadge, type OrchestraLayout } from './orchestraLayout';
import { OrchestraSounds } from './orchestraSounds';
import { homeGameHintLang, homeGameHintRequest } from '../homeGameHint';
import { createReplayButton, type ReplayButtonHandle } from '../../ui/gameReplayButton';
import { canReplay, replaySpot } from '../../ui/gameReplayStyle';

export interface OrchestraRoundInfo {
  /** The pattern the chef plays. */
  sequence: OrchestraInstrumentId[];
  /** The taps the child must make, in order (`sequence` reversed on a reverse level). */
  answer: OrchestraInstrumentId[];
  /** Age-5 reverse echo level: play it backwards. */
  reverse: boolean;
  /** Reverse levels: dots of the reverse badge that are still lit (one per note not yet echoed). */
  litDots: number;
  expectedIndex: number;
  instrumentCenters: Array<{ x: number; y: number; id: OrchestraInstrumentId }>;
  level: number;
  support: OrchestraSupport;
  language: string;
  ready: boolean;
  phase: 'listen' | 'echo' | 'celebrate';
}

class EchoTracker {
  private hinted = false;
  private recorded = false;
  constructor(
    readonly itemId: string,
    readonly language: Lang,
  ) {}
  onHint(): void {
    if (!this.recorded) this.hinted = true;
  }
  record(correct: boolean): TrialResult | null {
    if (this.recorded) return null;
    this.recorded = true;
    return { itemId: this.itemId, firstTryCorrect: correct, hinted: this.hinted };
  }
}

interface InstrumentView {
  id: OrchestraInstrumentId;
  root: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  pulse?: Phaser.Tweens.Tween;
}

const THANKS_MAX_WAIT_MS = 2600;

export class OrchestraScene extends Phaser.Scene {
  private context!: AppContext;
  private content!: KitchenOrchestraContent;
  private session!: LearningSession;
  private skills!: SkillSession;
  private ageConfig!: AgeTrackConfig;
  private sounds = new OrchestraSounds();
  private layout!: OrchestraLayout;
  private chef?: Character;
  private views: InstrumentView[] = [];
  private bg?: Phaser.GameObjects.Image;
  private trial: OrchestraTrial | null = null;
  private tracker: EchoTracker | null = null;
  private echoIndex = 0;
  private phase: 'listen' | 'echo' | 'celebrate' = 'listen';
  private ready = false;
  private roundLang: Lang | null = null;
  private speakSeq = 0;
  private trialToken = 0;
  private hintTimer?: Phaser.Time.TimerEvent;
  private visibilityHandler?: () => void;
  /** The Hebrew reverse-rule line plays before the first reverse pattern of a visit. */
  private reverseIntroPending = true;
  /** Reverse levels: the "backwards" badge and its note dots. */
  private reverseBadge?: Phaser.GameObjects.Container;
  private reverseDots: Phaser.GameObjects.Arc[] = [];
  private litDots = 0;
  private replayButton?: ReplayButtonHandle;
  private helpOpen = false;

  constructor() {
    super('OrchestraScene');
  }

  create(): void {
    setAppScreen('orchestra');
    this.context = this.game.registry.get('appContext') as AppContext;
    this.content = this.context.content.orchestra;
    const profile = this.context.store.getState().profiles.find((p) => p.id === this.context.requireProfileId());
    const track = profile?.ageTrack ?? 'age5';
    const adaptive = this.content.adaptive;
    this.ageConfig = this.content.ageTracks[track];
    this.skills = this.context.createSkillSession(
      this.content.world,
      this.content.id,
      buildMeta({ levelCount: adaptive.levels.length, tracks: adaptive.tracks, rules: adaptive.rules }),
    );
    this.session = this.context.createLearningSession();
    this.session.start();
    this.helpOpen = false;
    this.roundLang = null;
    this.speakSeq = 0;
    this.trialToken = 0;
    this.ready = false;
    this.reverseIntroPending = true;
    this.reverseBadge = undefined;
    this.reverseDots = [];
    this.litDots = 0;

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

    this.buildHud();
    this.replayButton = createReplayButton(this, { game: 'orchestra', spot: replaySpot(this.scale.width, this.scale.height), depth: 900, onTap: () => this.replayRequest() });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.startTrial();
    window.__GAME_READY__ = true;
  }

  getRoundInfo(): OrchestraRoundInfo | null {
    if (!this.trial) return null;
    return {
      sequence: [...this.trial.sequence],
      answer: [...this.trial.answer],
      reverse: this.trial.reverse,
      litDots: this.litDots,
      expectedIndex: this.echoIndex,
      instrumentCenters: this.views.map((v) => ({ x: v.root.x, y: v.root.y, id: v.id })),
      level: this.skills.level(this.roundLang ?? 'en'),
      support: this.trial.support,
      language: this.roundLang ?? 'en',
      ready: this.ready,
      phase: this.phase,
    };
  }

  private cleanup(): void {
    this.replayButton?.destroy();
    this.replayButton = undefined;
    this.trialToken++;
    this.hintTimer?.remove();
    this.context.audio.stopAll();
    this.session.reportListening(false);
    this.session.reportCelebrating(false);
    this.session.exit();
    this.skills.endVisit();
    this.chef?.destroy();
    this.chef = undefined;
    this.views = [];
    if (this.visibilityHandler) document.removeEventListener('visibilitychange', this.visibilityHandler);
  }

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
    const seq = ++this.speakSeq;
    this.session.reportListening(true);
    void this.context.audio
      .play(homeGameHintRequest('orchestra', homeGameHintLang(this.context.languageSetting()), { lineId: 'orchestra.help.he', lang: 'he', text: this.content.helpTextHe }))
      .finally(() => {
        if (seq === this.speakSeq) this.session.reportListening(false);
      });
    this.context.shell.showHelp(this.content.helpTextHe, () => {
      this.helpOpen = false;
      this.session.reportInteraction();
      // Drop a hint still waiting behind in-game VO, or stop the help line if it already started.
      this.context.audio.stopAll();
    });
  }

  private startTrial(): void {
    this.trialToken++;
    const token = this.trialToken;
    this.hintTimer?.remove();
    this.ready = false;
    this.phase = 'listen';
    this.echoIndex = 0;
    this.session.reportCelebrating(false);

    const lang = nextRoundLanguage(this.roundLang, this.skills.atRoundBoundary(this.roundLang ?? 'en'), this.context.languageSetting());
    this.roundLang = lang;
    const levelNumber = this.skills.level(lang);
    const trial = buildTrial(orchestraLevers(this.content.adaptive.levels[levelNumber - 1]));
    this.trial = trial;
    this.tracker = new EchoTracker(trial.sequence.join('+'), lang);

    this.rebuildStage(trial.instruments.length);
    void this.playPattern(token, trial.speed, trial.support).then(() => {
      if (token !== this.trialToken) return;
      this.phase = 'echo';
      this.ready = true;
      this.maybePromptYourTurn(lang, trial);
      if (this.ageConfig.hintMode === 'demonstrate') {
        this.hintTimer = this.time.delayedCall(this.ageConfig.hintDelayMs, () => this.giveHint());
      }
    });
  }

  private rebuildStage(choiceCount: number): void {
    this.views.forEach((v) => {
      v.pulse?.stop();
      v.root.destroy(true);
    });
    this.views = [];
    this.chef?.destroy();
    this.chef = undefined;
    this.bg?.destroy();
    this.reverseBadge?.destroy(true);
    this.reverseBadge = undefined;
    this.reverseDots = [];
    this.litDots = 0;

    this.layout = computeOrchestraLayout(this.scale.width, this.scale.height, choiceCount);
    const bgKey = keyForUrl(`art/scenes/kitchen/${this.layout.backgroundKey}.svg`) ?? sceneArtKey('kitchen', this.layout.backgroundKey);
    this.bg = this.add
      .image(this.scale.width / 2, this.scale.height / 2, bgKey ?? '')
      .setDisplaySize(this.scale.width, this.scale.height)
      .setDepth(0);

    const chefPos = this.layout.chef;
    this.chef = new Character(this, {
      kind: 'chef',
      x: chefPos.x,
      y: chefPos.feetY,
      displayHeight: chefPos.displayHeight,
      depth: chefPos.depth,
    });

    const glowKey = fxArtKey('instrument-glow');
    this.layout.instruments.forEach((slot, i) => {
      const id = this.trial!.instruments[i];
      const tex = instrumentArtKey(id);
      const root = this.add.container(slot.x, slot.y).setDepth(3);
      const glow = this.add.image(0, 0, glowKey ?? '').setDisplaySize(slot.size * 1.25, slot.size * 1.25).setAlpha(0);
      const sprite = this.add.image(0, 0, tex ?? '').setDisplaySize(slot.size, slot.size);
      root.add([glow, sprite]);
      root.setSize(slot.size, slot.size);
      root.setInteractive({ useHandCursor: true });
      root.on('pointerdown', () => this.onInstrumentTap(id));
      void popIn(this, root, 80 + i * 70);
      this.views.push({ id, root, sprite, glow });
    });
    if (this.trial?.reverse) this.buildReverseBadge(this.trial.sequence.length);
  }

  /** The reverse-echo badge: a left-pointing arrow and one dot per note (see computeReverseBadge). */
  private buildReverseBadge(noteCount: number): void {
    const b = computeReverseBadge(this.layout, this.scale.width, this.scale.height, noteCount);
    const panel = this.add.graphics();
    panel.fillStyle(0xfff8e7, 0.95);
    panel.fillRoundedRect(-b.width / 2, -b.height / 2, b.width, b.height, b.height / 2);
    panel.lineStyle(4, 0x3b2a22, 1);
    panel.strokeRoundedRect(-b.width / 2, -b.height / 2, b.width, b.height, b.height / 2);
    // A bold arrow pointing left: "from the end back to the start".
    const a = b.arrow;
    panel.fillStyle(0xe8613c, 1);
    panel.fillTriangle(a.tipX, a.y, a.tipX + 30, a.y - 22, a.tipX + 30, a.y + 22);
    panel.fillRect(a.tipX + 28, a.y - 8, a.tailX - a.tipX - 28, 16);
    const dots = b.dots.map((d) => this.add.circle(d.x, d.y, b.dotRadius, 0xffc93c).setStrokeStyle(3, 0x3b2a22).setFillStyle(0xffffff));
    this.reverseBadge = this.add.container(b.x, b.y, [panel, ...dots]).setDepth(5);
    this.reverseDots = dots;
    this.litDots = 0;
    void popIn(this, this.reverseBadge, 120);
  }

  /** Lights the first `count` dots (playing order); the rest stay dark. */
  private setLitDots(count: number): void {
    this.litDots = Math.max(0, Math.min(this.reverseDots.length, count));
    this.reverseDots.forEach((dot, i) => dot.setFillStyle(i < this.litDots ? 0xffc93c : 0xffffff));
  }

  private view(id: OrchestraInstrumentId): InstrumentView | undefined {
    return this.views.find((v) => v.id === id);
  }

  private async playPattern(token: number, speed: number, support: OrchestraSupport, announce = true): Promise<void> {
    const trial = this.trial;
    if (!trial) return;
    const lang = this.roundLang ?? 'en';
    this.phase = 'listen';
    this.ready = false;
    this.clearGlows();
    if (announce) {
      const seq = ++this.speakSeq;
      this.session.reportListening(true);
      const reverse = trial.reverse ? this.content.reverse : undefined;
      const prompt = trial.sequence.length === 1
        ? this.promptFor(trial.sequence[0], lang)
        : reverse
          ? { lineId: `orchestra.reverse.listen.${lang}`, lang, text: reverse.listenPrompt[lang] }
          : { lineId: `orchestra.listen.${lang}`, lang, text: this.content.listenPrompt[lang] };
      if (reverse && this.reverseIntroPending) {
        // Before the first backwards pattern of a visit, a Hebrew line explains the new rule.
        this.reverseIntroPending = false;
        await this.context.audio.play({ lineId: 'orchestra.reverse.he', lang: 'he', text: reverse.introHe });
        if (token !== this.trialToken) return;
      }
      await this.context.audio.play(prompt);
      if (seq === this.speakSeq) this.session.reportListening(false);
      if (token !== this.trialToken) return;
    }
    const hold = noteHoldMs(speed);
    const gap = noteGapMs(speed);
    if (trial.reverse) this.setLitDots(0);
    for (const [i, id] of trial.sequence.entries()) {
      if (token !== this.trialToken) return;
      if (trial.reverse) this.setLitDots(i + 1);
      await this.playOne(id, support, hold);
      await wait(this, Math.max(40, gap - hold));
    }
    if (!keepsGlowLit(support)) this.clearGlows();
  }

  private async playOne(id: OrchestraInstrumentId, support: OrchestraSupport, hold: number): Promise<void> {
    const view = this.view(id);
    this.sounds.play(id);
    if (view) {
      // Squash the container (rest scale 1): the sprite is sized with setDisplaySize, so a squash back to scale 1 would show it at its texture size.
      void tapInstrument(this, view.root);
      if (showsVisualSupport(support)) {
        view.glow.setAlpha(0);
        await glowInstrument(this, view.glow, true);
        if (keepsGlowLit(support)) {
          view.pulse?.stop();
          view.pulse = pulseInstrumentGlow(this, view.glow);
        } else {
          await wait(this, hold);
          await glowInstrument(this, view.glow, false);
        }
        return;
      }
    }
    await wait(this, hold);
  }

  private clearGlows(): void {
    for (const view of this.views) {
      view.pulse?.stop();
      view.pulse = undefined;
      view.glow.setAlpha(0);
    }
  }

  private maybePromptYourTurn(lang: Lang, trial: OrchestraTrial): void {
    if (trial.sequence.length === 1) return;
    const reverse = trial.reverse ? this.content.reverse : undefined;
    const text = reverse ? reverse.yourTurnPrompt[lang] : this.content.yourTurnPrompt[lang];
    const lineId = reverse ? `orchestra.reverse.yourturn.${lang}` : `orchestra.yourturn.${lang}`;
    const seq = ++this.speakSeq;
    this.session.reportListening(true);
    void this.context.audio.play({ lineId, lang, text }).finally(() => {
      if (seq === this.speakSeq) this.session.reportListening(false);
    });
  }

  /**
   * The replay button: says the current request again (the instrument to play for a single note, the "your turn" line for a pattern).
   * Only in the child's turn (`echo`, ready): never while the chef plays or the trial is being celebrated. It is not a hint (no glow,
   * no tracker call) and it restarts the age-2 idle-hint countdown, like the other games.
   */
  private replayRequest(): void {
    const trial = this.trial;
    if (!trial || !canReplay({ hasRound: true, done: this.phase === 'celebrate', ready: this.ready && this.phase === 'echo', helpOpen: this.helpOpen })) return;
    this.session.reportInteraction();
    const lang = this.roundLang ?? 'en';
    const request =
      trial.sequence.length === 1
        ? this.promptFor(trial.sequence[0], lang)
        : {
            lineId: trial.reverse ? `orchestra.reverse.yourturn.${lang}` : `orchestra.yourturn.${lang}`,
            lang,
            text: trial.reverse ? this.content.reverse!.yourTurnPrompt[lang] : this.content.yourTurnPrompt[lang],
          };
    const seq = ++this.speakSeq;
    this.session.reportListening(true);
    void this.context.audio.play(request).finally(() => {
      if (seq === this.speakSeq) this.session.reportListening(false);
    });
    this.hintTimer?.remove();
    if (this.ageConfig.hintMode === 'demonstrate') {
      this.hintTimer = this.time.delayedCall(this.ageConfig.hintDelayMs, () => this.giveHint());
    }
  }

  private promptFor(id: OrchestraInstrumentId, lang: Lang) {
    const inst = this.content.instruments.find((i) => i.id === id);
    const text = inst?.prompts[lang] ?? `Play the ${id}!`;
    return { lineId: `orchestra.play.${id}.${lang}`, lang, text };
  }

  private onInstrumentTap(id: OrchestraInstrumentId): void {
    this.session.reportInteraction();
    this.sounds.warmup();
    const view = this.view(id);
    if (view) void tapInstrument(this, view.root);
    this.sounds.play(id);

    // Free play (or taps during listen) always makes sound and never scores a miss.
    if (!this.ready || this.phase !== 'echo' || !this.trial || !this.tracker) return;

    const result = checkEchoTap(this.trial.answer, this.echoIndex, id);
    // Reverse levels: each right tap puts out the last lit dot, so the dots run backwards with her.
    if (result.kind !== 'miss' && this.trial.reverse) this.setLitDots(this.trial.answer.length - this.echoIndex - 1);
    if (result.kind === 'continue') {
      this.echoIndex = result.nextIndex;
      return;
    }
    if (result.kind === 'complete') {
      this.onSuccess();
      return;
    }
    this.onMiss();
  }

  private giveHint(): void {
    if (!this.ready || this.phase !== 'echo' || !this.trial) return;
    const next = this.trial.answer[this.echoIndex];
    if (!next) return;
    this.tracker?.onHint();
    this.context.sfx.hint();
    const view = this.view(next);
    if (view && showsVisualSupport(this.trial.support)) {
      view.glow.setAlpha(0);
      void glowInstrument(this, view.glow, true).then(() => {
        if (view.root.scene) {
          view.pulse?.stop();
          view.pulse = pulseInstrumentGlow(this, view.glow);
        }
      });
    }
    const lang = this.roundLang ?? 'en';
    void this.context.audio.play(this.promptFor(next, lang));
  }

  private onSuccess(): void {
    const token = this.trialToken;
    this.phase = 'celebrate';
    this.ready = false;
    this.hintTimer?.remove();
    const recorded = this.tracker?.record(true);
    if (recorded && this.roundLang) this.skills.record(this.roundLang, recorded);
    this.session.complete();
    this.context.recordCompletedRound('language-house', 'kitchen-orchestra');
    const state = this.profileState();
    state.stars++;
    this.context.store.persist();
    this.context.sfx.yay();
    const juice = Juice.for(this);
    if (this.chef) juice.burst('sparkle', this.chef.root.x, this.chef.root.y - 80);
    void this.chef?.happy();
    this.views.forEach((v, i) => {
      this.time.delayedCall(80 * i, () => {
        if (token === this.trialToken) void tapInstrument(this, v.root);
      });
    });
    this.context.shell.updateRestaurantChrome({ starCount: state.stars });
    const lang = this.roundLang ?? 'en';
    const lines = this.content.thanks[lang];
    const thanks = lines[Math.floor(Math.random() * lines.length)] ?? lines[0];
    const speech = this.context.audio.play({ lineId: `orchestra.thanks.${lang}.${lines.indexOf(thanks)}`, lang, text: thanks });
    void Promise.race([speech, wait(this, THANKS_MAX_WAIT_MS)]).then(() => {
      if (token !== this.trialToken) return;
      this.startTrial();
    });
  }

  private onMiss(): void {
    const token = this.trialToken;
    this.ready = false;
    this.phase = 'listen';
    this.hintTimer?.remove();
    const recorded = this.tracker?.record(false);
    if (recorded && this.roundLang) this.skills.record(this.roundLang, recorded);
    void this.chef?.hmm();
    this.context.sfx.hint();
    const lang = this.roundLang ?? 'en';
    const text = this.content.retryPrompt[lang];
    const seq = ++this.speakSeq;
    this.session.reportListening(true);
    void this.context.audio.play({ lineId: `orchestra.retry.${lang}`, lang, text }).then(async () => {
      if (seq === this.speakSeq) this.session.reportListening(false);
      if (token !== this.trialToken || !this.trial) return;
      // Research: the same pattern replays 25% slower with lights on as a free hint.
      await this.playPattern(token, replaySpeed(this.trial.speed), 'lit', false);
      if (token !== this.trialToken) return;
      this.startTrial();
    });
  }
}

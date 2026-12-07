import { el, formatClock } from './dom';
import { timeEconomyEnabled } from '../config/features';
import {
  GAME_SPEEDS,
  gameSpeedOf,
  isAlwaysShowMarkers,
  isSnapMagnet,
  isTimeEarningEnabled,
  isTimeEarningSettingOn,
  profileLanguageSetting,
  profileStartPrefs,
  type AgeTrack,
  type AppState,
  type DifficultyPreference,
  type GameSpeed,
  type LanguageSetting,
} from '../core/storage/schema';
import heStrings from '../content/i18n/he.json';
import { applyPwaUpdate, pwaNeedsRefresh } from '../pwa';
import { formatBuildInfo } from '../buildInfo';
import { formatProgressSaveDebug, lastProgressSaveResult, loadProgress } from '../games/mysteryEgg/progress';
import { formatEntryDebug } from '../games/mysteryEgg/entryTrace';

export function renderParentGate(root: HTMLElement, onSuccess: () => void, onCancel: () => void): void {
  const a = 3 + Math.floor(Math.random() * 7);
  const b = 3 + Math.floor(Math.random() * 7);

  const screen = el('div', 'shell-fullscreen');
  screen.dataset.testid = 'parent-gate-screen';
  const card = el('div', 'shell-card');
  card.appendChild(el('h2', undefined, heStrings.parent.gateTitle));
  card.appendChild(el('p', undefined, heStrings.parent.gateQuestion.replace('{a}', String(a)).replace('{b}', String(b))));

  const input = el('input');
  input.type = 'number';
  input.inputMode = 'numeric';
  input.style.fontSize = '20px';
  input.style.width = '120px';
  card.appendChild(input);

  const row = el('div', 'shell-row');
  const enter = el('button', 'shell-btn', heStrings.parent.enter);
  const cancel = el('button', 'shell-btn', heStrings.parent.cancel);
  enter.addEventListener('click', () => {
    if (Number(input.value) === a * b) onSuccess();
    else onCancel();
  });
  cancel.addEventListener('click', onCancel);
  row.appendChild(enter);
  row.appendChild(cancel);
  card.appendChild(row);

  screen.appendChild(card);
  root.replaceChildren(screen);
}

/** Everything the profile page edits for one child. */
export interface ParentProfileEdit {
  id: string;
  name: string;
  ageTrack: AgeTrack;
  languages: LanguageSetting;
  startFrenchHigher: boolean;
  difficulty: DifficultyPreference;
}

export interface ParentSettingsCallbacks {
  onSave: (next: AppState['settings'], profileEdits: ParentProfileEdit[]) => void;
  /** Called after every change on a profile page (and on Back), so a child's edits are persisted without the main Save. */
  onProfileChange: (edit: ParentProfileEdit) => void;
  onExit: () => void;
  onResetBalance: (profileId: string) => void;
  onPlusFive: (profileId: string) => void;
  /** Confirmed "איפוס התקדמות": drop every saved skill of this child (nothing else). */
  onResetProgress: (profileId: string) => void;
  onOpenCredits: () => void;
}

export interface ParentSettingsView {
  /** Open straight on this child's profile page. */
  openProfileId?: string;
  /** The profile that is playing (for the parent-only save debug line). */
  currentProfileId?: string | null;
}

/**
 * A parent-area icon: Gemini's webp by PATH (`art/ui/*.webp` is not in the asset manifest, whose path rule only allows
 * `art/mystery-egg` and `art/game-shell`), shown at `size` CSS px (the files are 192 px, so they stay crisp). If the file fails to
 * load the <img> is replaced in place by its emoji placeholder (same test id), so the option never loses its icon.
 */
function iconImg(testid: string, path: string, emoji: string, size: number, className: string): HTMLElement {
  const holder = el('span', className);
  const img = el('img');
  img.src = `${import.meta.env.BASE_URL}${path}`;
  img.width = size;
  img.height = size;
  img.alt = '';
  img.decoding = 'async';
  img.dataset.testid = testid;
  img.addEventListener('error', () => {
    const fallback = el('span', undefined, emoji);
    fallback.dataset.testid = testid;
    img.replaceWith(fallback);
  });
  holder.appendChild(img);
  return holder;
}

export function renderParentSettings(
  root: HTMLElement,
  state: AppState,
  callbacks: ParentSettingsCallbacks,
  view: ParentSettingsView = {},
  /** System Back registration (src/game/backNav.ts): each page registers the same callback as its own button. */
  setBack?: (id: string, run: () => void) => void,
): void {
  const t = heStrings.parent;
  // French-only: the control stays in Hebrew and is locked; English / both are no longer offered.
  const ageText: Record<AgeTrack, string> = { age2: t.ageTrack2, age5: t.ageTrack5 };

  const draftSettings = { ...state.settings };
  const draft = new Map<string, ParentProfileEdit>(
    state.profiles.map((p) => [
      p.id,
      {
        id: p.id,
        name: p.name,
        ageTrack: p.ageTrack,
        languages: profileLanguageSetting(state, p.id),
        ...profileStartPrefs(state, p.id),
      },
    ]),
  );
  const edits = (): ParentProfileEdit[] => state.profiles.map((p) => ({ ...draft.get(p.id)! }));

  const mkOption = (value: string, text: string): HTMLOptionElement => {
    const opt = el('option', undefined, text);
    opt.value = value;
    return opt;
  };

  function renderMain(): void {
    const screen = el('div', 'shell-fullscreen');
    const card = el('div', 'shell-card');
    card.appendChild(el('h2', undefined, `⚙️ ${t.settingsTitle}`));
    const body = el('div', 'shell-card-body');
    card.appendChild(body);

    const mkNumberField = (labelText: string, value: number, min: number): HTMLInputElement => {
      const label = el('label');
      label.appendChild(el('span', undefined, labelText));
      const input = el('input');
      input.type = 'number';
      input.min = String(min);
      input.value = String(value);
      label.appendChild(input);
      body.appendChild(label);
      return input;
    };

    // The time economy is paused behind a build flag: its four number fields are not rendered while it is off.
    const economyOn = timeEconomyEnabled();
    const learnInput = economyOn ? mkNumberField(t.learnMinutesLabel, draftSettings.learnMinutes, 1) : null;
    const leisureInput = economyOn ? mkNumberField(t.leisureMinutesLabel, draftSettings.leisureMinutes, 0) : null;
    const capInput = economyOn ? mkNumberField(t.dailyCapLabel, draftSettings.dailyEarnCapMinutes, 0) : null;
    const idleInput = economyOn ? mkNumberField(t.idleSecondsLabel, draftSettings.idleSeconds, 5) : null;

    // Workshop: show the slot / socket markers in every level from the first Play (default off, per device).
    const markersLabel = el('label', 'shell-toggle');
    const markersInput = el('input');
    markersInput.type = 'checkbox';
    markersInput.dataset.testid = 'parent-always-markers';
    markersInput.checked = isAlwaysShowMarkers(draftSettings);
    markersLabel.appendChild(markersInput);
    markersLabel.appendChild(el('span', undefined, t.alwaysShowMarkersLabel));
    body.appendChild(markersLabel);

    // Workshop: the snap magnet (default on). Off = a released part stays exactly where it was dropped.
    const magnetLabel = el('label', 'shell-toggle');
    const magnetInput = el('input');
    magnetInput.type = 'checkbox';
    magnetInput.dataset.testid = 'parent-snap-magnet';
    magnetInput.checked = isSnapMagnet(draftSettings);
    magnetLabel.appendChild(magnetInput);
    magnetLabel.appendChild(iconImg('parent-snap-magnet-icon', 'art/ui/magnet.webp', '🧲', 64, 'shell-icon-slot'));
    magnetLabel.appendChild(el('span', undefined, t.snapMagnetLabel));
    body.appendChild(magnetLabel);

    // Workshop: game speed, a three-way choice (placeholder emoji icons; Gemini's art replaces them).
    const speedGroup = el('div', 'shell-speed');
    speedGroup.dataset.testid = 'parent-game-speed';
    speedGroup.setAttribute('role', 'radiogroup');
    speedGroup.setAttribute('aria-label', t.gameSpeedLabel);
    speedGroup.appendChild(el('span', 'shell-speed-title', t.gameSpeedLabel));
    const speedText: Record<GameSpeed, string> = { slow: t.gameSpeed_slow, normal: t.gameSpeed_normal, fast: t.gameSpeed_fast };
    const speedIcon: Record<GameSpeed, string> = { slow: '🐢', normal: '🚶', fast: '🐇' };
    const speedPath: Record<GameSpeed, string> = { slow: 'art/ui/speed-slow.webp', normal: 'art/ui/speed-normal.webp', fast: 'art/ui/speed-fast.webp' };
    const speedInputs = new Map<GameSpeed, HTMLInputElement>();
    for (const speed of GAME_SPEEDS) {
      const option = el('label', 'shell-speed-option');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'parent-game-speed';
      radio.value = speed;
      radio.dataset.testid = `parent-game-speed-${speed}`;
      radio.checked = gameSpeedOf(draftSettings) === speed;
      option.appendChild(radio);
      option.appendChild(iconImg(`parent-speed-icon-${speed}`, speedPath[speed], speedIcon[speed], 96, 'shell-speed-icon'));
      option.appendChild(el('span', undefined, speedText[speed]));
      speedGroup.appendChild(option);
      speedInputs.set(speed, radio);
    }
    body.appendChild(speedGroup);
    const chosenSpeed = (): GameSpeed => GAME_SPEEDS.find((sp) => speedInputs.get(sp)?.checked) ?? gameSpeedOf(draftSettings);

    const captureTimes = (): AppState['settings'] => {
      // Absent fields (economy paused) keep their draft values untouched.
      if (learnInput) draftSettings.learnMinutes = Math.max(1, Number(learnInput.value) || draftSettings.learnMinutes);
      if (leisureInput) draftSettings.leisureMinutes = Math.max(0, Number(leisureInput.value) || 0);
      if (capInput) draftSettings.dailyEarnCapMinutes = Math.max(0, Number(capInput.value) || 0);
      if (idleInput) draftSettings.idleSeconds = Math.max(5, Number(idleInput.value) || draftSettings.idleSeconds);
      draftSettings.alwaysShowMarkers = markersInput.checked;
      draftSettings.snapMagnet = magnetInput.checked;
      draftSettings.gameSpeed = chosenSpeed();
      return {
        ...draftSettings,
        // The raw stored choice (not the flag-ANDed gate), so it survives while the economy is paused.
        timeEarning: { enabled: isTimeEarningSettingOn(state.settings) },
        alwaysShowMarkers: markersInput.checked,
        snapMagnet: magnetInput.checked,
        gameSpeed: chosenSpeed(),
      };
    };

    body.appendChild(el('hr'));

    const list = el('div', 'shell-profile-list');
    for (const profile of state.profiles) {
      const edit = draft.get(profile.id)!;
      const data = state.data[profile.id];
      const open = el('button', 'shell-profile-card');
      open.type = 'button';
      open.dataset.testid = `parent-open-profile-${profile.id}`;
      open.setAttribute('aria-label', `${t.profileOpen}: ${edit.name}`);
      open.appendChild(el('span', 'shell-profile-card-name', edit.name));
      const balance = isTimeEarningEnabled(state.settings) ? ` · ${t.balance}: ${formatClock(data?.balanceSec ?? 0)}` : '';
      open.appendChild(el('span', 'shell-note', `${ageText[edit.ageTrack]}${balance} · ⭐${data?.stars ?? 0}`));
      open.addEventListener('click', () => {
        captureTimes();
        renderProfile(profile.id);
      });
      list.appendChild(open);
    }
    body.appendChild(list);

    if (economyOn) body.appendChild(el('p', 'shell-note', t.placeholderNote)); // the defaults note is about the paused time economy
    body.appendChild(el('p', 'shell-note', t.wipeNote));
    const buildInfo = el('p', 'shell-note', formatBuildInfo());
    buildInfo.dataset.testid = 'parent-build-info';
    buildInfo.dir = 'ltr';
    body.appendChild(buildInfo);
    const debugProgress = view.currentProfileId
      ? loadProgress(window.localStorage, view.currentProfileId)
      : null;
    const saveDebug = el('p', 'shell-note', formatProgressSaveDebug(debugProgress, lastProgressSaveResult(view.currentProfileId)));
    saveDebug.dataset.testid = 'parent-save-debug';
    saveDebug.dir = 'ltr';
    body.appendChild(saveDebug);
    const entryDebug = el('p', 'shell-note', formatEntryDebug(window.location.search, window.location.hash));
    entryDebug.dataset.testid = 'parent-entry-debug';
    entryDebug.dir = 'ltr';
    body.appendChild(entryDebug);
    if (pwaNeedsRefresh()) {
      const refresh = el('button', 'shell-btn', t.refreshApp);
      refresh.addEventListener('click', () => { void applyPwaUpdate(); });
      body.appendChild(refresh);
    }

    const creditsBtn = el('button', 'shell-btn', t.creditsOpen);
    creditsBtn.dataset.testid = 'parent-credits-btn';
    creditsBtn.addEventListener('click', callbacks.onOpenCredits);
    body.appendChild(creditsBtn);

    const buttonRow = el('div', 'shell-row shell-card-actions');
    const saveBtn = el('button', 'shell-btn', t.save);
    saveBtn.dataset.testid = 'parent-save-btn';
    const exitBtn = el('button', 'shell-btn', t.exit);
    exitBtn.dataset.testid = 'parent-exit-btn';
    const saveAndClose = (): void => callbacks.onSave(captureTimes(), edits());
    saveBtn.addEventListener('click', saveAndClose);
    exitBtn.addEventListener('click', callbacks.onExit);
    // System Back on the main page saves the draft, then closes (owner decision Q2): the save button's own callback.
    setBack?.('parent-settings', saveAndClose);
    buttonRow.appendChild(saveBtn);
    buttonRow.appendChild(exitBtn);
    card.appendChild(buttonRow);

    screen.appendChild(card);
    root.replaceChildren(screen);
  }

  function renderProfile(profileId: string): void {
    const edit = draft.get(profileId);
    if (!edit) {
      renderMain();
      return;
    }
    const data = state.data[profileId];
    const commit = (): void => callbacks.onProfileChange({ ...edit });
    const mkLabel = (parent: HTMLElement, text: string): HTMLLabelElement => {
      const label = el('label');
      label.appendChild(el('span', undefined, text));
      parent.appendChild(label);
      return label;
    };

    const screen = el('div', 'shell-fullscreen');
    const card = el('div', 'shell-card shell-profile-page');
    card.dataset.testid = 'parent-profile-page';
    screen.dataset.testid = `parent-profile-page-${profileId}`;
    card.appendChild(el('h2', undefined, t.profileTitle.replace('{name}', edit.name)));
    const body = el('div', 'shell-card-body');
    card.appendChild(body);

    const nameLabel = mkLabel(body, t.profileNameLabel);
    const nameInput = el('input');
    nameInput.dataset.testid = 'parent-profile-name';
    nameInput.value = edit.name;
    nameInput.addEventListener('change', () => {
      edit.name = nameInput.value || edit.name;
      commit();
    });
    nameLabel.appendChild(nameInput);

    const ageLabel = mkLabel(body, t.ageTrackLabel);
    const ageSelect = el('select');
    ageSelect.dataset.testid = 'parent-profile-age-track';
    ageSelect.appendChild(mkOption('age2', t.ageTrack2));
    ageSelect.appendChild(mkOption('age5', t.ageTrack5));
    ageSelect.value = edit.ageTrack;
    ageSelect.addEventListener('change', () => {
      edit.ageTrack = ageSelect.value as AgeTrack;
      commit();
      renderProfile(profileId);
    });
    ageLabel.appendChild(ageSelect);

    const langLabel = mkLabel(body, t.profileLanguageLabel);
    const langSelect = el('select');
    langSelect.dataset.testid = 'parent-profile-languages';
    langSelect.appendChild(mkOption('fr', t.languagesFr));
    langSelect.value = 'fr';
    langSelect.disabled = true;
    edit.languages = 'fr';
    langLabel.appendChild(langSelect);

    // The age5-only preferences: not rendered for age2 (the engine also ignores them there).
    if (edit.ageTrack === 'age5') {
      const frLabel = mkLabel(body, t.startFrenchHigherLabel);
      frLabel.classList.add('shell-toggle');
      const toggle = el('input');
      toggle.type = 'checkbox';
      toggle.dataset.testid = 'parent-profile-start-french-higher';
      toggle.checked = edit.startFrenchHigher;
      toggle.addEventListener('change', () => {
        edit.startFrenchHigher = toggle.checked;
        commit();
      });
      frLabel.appendChild(toggle);
      body.appendChild(el('p', 'shell-note', t.startFrenchHigherHint));

      const diffLabel = mkLabel(body, t.difficultyLabel);
      const diffSelect = el('select');
      diffSelect.dataset.testid = 'parent-profile-difficulty';
      diffSelect.appendChild(mkOption('regular', t.difficultyRegular));
      diffSelect.appendChild(mkOption('challenging', t.difficultyChallenging));
      diffSelect.value = edit.difficulty;
      diffSelect.addEventListener('change', () => {
        edit.difficulty = diffSelect.value as DifficultyPreference;
        commit();
      });
      diffLabel.appendChild(diffSelect);
      body.appendChild(el('p', 'shell-note', t.difficultyHint));
    }

    body.appendChild(el('hr'));
    if (data) {
      const stars = `⭐${data.stars}`;
      body.appendChild(
        el(
          'div',
          'shell-note',
          isTimeEarningEnabled(state.settings)
            ? `${t.participationTotal}: ${formatClock(data.activeSec)} · ${t.balance}: ${formatClock(data.balanceSec)} · ${t.earnedToday}: ${formatClock(data.earnedTodaySec)} · ${stars}`
            : stars,
        ),
      );
    }
    const resetBtn = el('button', 'shell-btn shell-btn-small', t.resetBalance);
    resetBtn.dataset.testid = 'parent-profile-reset-balance';
    resetBtn.addEventListener('click', () => {
      commit();
      callbacks.onResetBalance(profileId);
    });
    const plusBtn = el('button', 'shell-btn shell-btn-small', t.plusFive);
    plusBtn.dataset.testid = `plus-five-${profileId}`;
    plusBtn.addEventListener('click', () => {
      commit();
      callbacks.onPlusFive(profileId);
    });
    if (isTimeEarningEnabled(state.settings)) {
      const actionRow = el('div', 'shell-row shell-profile-actions');
      actionRow.appendChild(resetBtn);
      actionRow.appendChild(plusBtn);
      body.appendChild(actionRow);
    }

    body.appendChild(renderResetProgress(profileId, edit.name, commit));

    const buttonRow = el('div', 'shell-row shell-card-actions');
    const backBtn = el('button', 'shell-btn', t.profileBack);
    backBtn.dataset.testid = 'parent-profile-back';
    const back = (): void => {
      commit();
      renderMain();
    };
    backBtn.addEventListener('click', back);
    // System Back on a child's page returns to the settings main page (which re-registers save-and-close).
    setBack?.('parent-profile', back);
    buttonRow.appendChild(backBtn);
    card.appendChild(buttonRow);

    screen.appendChild(card);
    root.replaceChildren(screen);
  }

  /** One child-wide "איפוס התקדמות" with a two-step inline confirmation (no native confirm). */
  function renderResetProgress(profileId: string, name: string, commit: () => void): HTMLElement {
    const box = el('div', 'shell-profile-reset');
    const showAsk = (): void => {
      const ask = el('button', 'shell-btn shell-btn-small', t.resetProgress);
      ask.type = 'button';
      ask.dataset.testid = 'parent-profile-reset-progress';
      ask.addEventListener('click', showConfirm);
      box.replaceChildren(ask, el('p', 'shell-note', (isTimeEarningEnabled(state.settings) ? t.resetProgressHint : t.resetProgressHintNoTime).replace('{name}', name)));
    };
    const showConfirm = (): void => {
      const text = el('p', 'shell-profile-reset-confirm', t.resetProgressConfirm.replace('{name}', name));
      text.dataset.testid = 'parent-profile-reset-progress-confirm-text';
      text.setAttribute('role', 'alert');
      const yes = el('button', 'shell-btn shell-btn-small', t.resetProgressYes);
      yes.type = 'button';
      yes.dataset.testid = 'parent-profile-reset-progress-confirm';
      yes.addEventListener('click', () => {
        commit();
        callbacks.onResetProgress(profileId);
      });
      const no = el('button', 'shell-btn shell-btn-small', t.cancel);
      no.type = 'button';
      no.dataset.testid = 'parent-profile-reset-progress-cancel';
      no.addEventListener('click', showAsk);
      const row = el('div', 'shell-row shell-profile-actions');
      row.append(yes, no);
      box.replaceChildren(text, row);
    };
    showAsk();
    return box;
  }

  if (view.openProfileId) renderProfile(view.openProfileId);
  else renderMain();
}

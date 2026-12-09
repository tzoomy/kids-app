import { el, formatClock, iconLabel } from './dom';
import type { ProfileSettings, ProfileState } from '../core/storage/schema';
import heStrings from '../content/i18n/he.json';

export interface ProfileSelectEntry {
  profile: ProfileSettings;
  state: ProfileState;
  /** False while time earning is paused: no balance chip. Defaults to true. */
  showTime?: boolean;
}

/** Avatars with image-model art at `art/ui/avatar-<id>.webp` (280 px files, shown at up to 140 CSS px); any other id keeps the star. */
const AVATAR_ART: ReadonlySet<string> = new Set(['bunny', 'butterfly']);

export function renderProfileSelect(
  root: HTMLElement,
  entries: ProfileSelectEntry[],
  onPick: (profileId: string) => void,
  /** A tap on the parent button: opens the multiplication gate (docs/specs/parent-gate.md). */
  onParent: () => void,
): void {
  const screen = el('div', 'shell-fullscreen');
  screen.appendChild(el('h1', 'shell-title', heStrings.appTitle));
  screen.appendChild(el('div', 'shell-title', heStrings.whoIsPlaying));

  const row = el('div', 'shell-row');
  for (const { profile, state, showTime } of entries) {
    const btn = el('button', 'shell-btn shell-profile-btn');
    btn.dataset.testid = `profile-${profile.id}`;
    const avatar = el('div', 'shell-avatar');
    avatar.style.background = '#fff';
    if (AVATAR_ART.has(profile.avatar)) {
      const face = el('img');
      face.src = `${import.meta.env.BASE_URL}art/ui/avatar-${profile.avatar}.webp`;
      face.alt = '';
      face.draggable = false;
      Object.assign(face.style, { width: '100%', height: '100%', objectFit: 'contain', display: 'block', pointerEvents: 'none' });
      avatar.appendChild(face);
    } else {
      avatar.textContent = '⭐';
      avatar.style.fontSize = 'clamp(40px, 10vmin, 90px)';
    }
    btn.appendChild(avatar);
    btn.appendChild(el('span', undefined, profile.name));
    if (showTime !== false) {
      const balance = el('span');
      iconLabel(balance, 'hud-time', formatClock(state.balanceSec));
      btn.appendChild(balance);
    }
    btn.addEventListener('click', () => onPick(profile.id));
    row.appendChild(btn);
  }
  screen.appendChild(row);

  const parentBtn = el('button', 'shell-pill');
  iconLabel(parentBtn, 'hud-parent', heStrings.parentArea);
  parentBtn.dataset.testid = 'parent-gate-btn';
  parentBtn.style.position = 'absolute';
  parentBtn.style.insetInlineStart = 'max(2vmin, env(safe-area-inset-left))';
  parentBtn.style.bottom = 'max(2vmin, env(safe-area-inset-bottom))';
  parentBtn.addEventListener('click', onParent);
  screen.appendChild(parentBtn);

  root.replaceChildren(screen);
}

// Preview route: `?level=N` (or `#/workshop/N`, `#/level/N`) boots straight into a level for the tablet check, skipping the
// profile screen, the intro and the map, independent of progress. Any other URL boots exactly as before.
// Every Workshop level config (src/content/workshop-levels/lNN.json) is a preview route; every other number boots normally.
import { LEVEL_NUMBERS, levelSceneKey } from '../games/mysteryEgg/workshop/levels';

/** level number -> scene key of every Workshop level config: the progression levels AND the preview routes. */
export const WORKSHOP_LEVEL_SCENES: Readonly<Record<number, string>> = Object.fromEntries(LEVEL_NUMBERS.map((n) => [n, levelSceneKey(n)]));
/** Every stand-alone level scene a `?level=N` link opens (the Workshop levels). */
export const PREVIEW_LEVELS: Readonly<Record<number, string>> = WORKSHOP_LEVEL_SCENES;

export interface PreviewRoute {
  level: number;
  scene: string;
}

function levelRoute(raw: string | null | undefined): PreviewRoute | null {
  const text = (raw ?? '').trim();
  if (!/^\d{1,3}$/.test(text)) return null;
  const level = Number(text);
  const scene = PREVIEW_LEVELS[level];
  return scene ? { level, scene } : null;
}

export function parsePreviewRoute(search: string, hash: string): PreviewRoute | null {
  const fromQuery = levelRoute(new URLSearchParams(search).get('level'));
  if (fromQuery) return fromQuery;
  const m = /^#\/(?:workshop|level)\/(\d{1,3})$/.exec(hash);
  return m ? levelRoute(m[1]) : null;
}

export type BootTarget = 'profile-select' | 'preview-level';

/** What the app shows first: the profile select (the default) or the preview level. */
export function bootTarget(search: string, hash: string): BootTarget {
  return parsePreviewRoute(search, hash) ? 'preview-level' : 'profile-select';
}

/**
 * The route a launch asks for (PWA `launchQueue`: a shortcut or link opened while the app is already running), or null for a plain
 * start_url launch (an icon tap, which only focuses the open app), a missing/garbage URL, or a URL of another origin. Pure.
 */
export function launchRoute(targetURL: string | undefined, origin: string): PreviewRoute | null {
  if (!targetURL || !targetURL.trim()) return null;
  try {
    const url = new URL(targetURL.trim(), origin);
    if (url.origin !== new URL(origin).origin) return null;
    return parsePreviewRoute(url.search, url.hash);
  } catch {
    return null;
  }
}

/**
 * The absolute URL the launchQueue consumer must navigate to, or null when it must do nothing. The target is resolved against the
 * CURRENT page URL (the base the browser itself uses for `location.assign`), so the check and the navigation see the same URL.
 * Null for a plain start_url launch, a missing/garbage target, another origin, a URL that is not a level route, and the page's own
 * URL (a cold shortcut launch delivers it and must not cost an extra reload; the hash counts). Pure.
 */
export function resolveLaunchUrl(targetURL: string | undefined, currentHref: string): string | null {
  if (!targetURL || !targetURL.trim()) return null;
  try {
    const current = new URL(currentHref);
    const url = new URL(targetURL.trim(), current);
    if (url.origin !== current.origin || !parsePreviewRoute(url.search, url.hash)) return null;
    return url.href === current.href ? null : url.href;
  } catch {
    return null;
  }
}

/**
 * How the launchQueue consumer opens a resolved launch URL without adding a history entry outside a user activation
 * (docs/specs/home-workshop.md AC-22): `hash` when only the fragment differs (replace the URL in place and route in the running app),
 * else `load` (`location.replace`). Both URLs are absolute. Pure.
 */
export function launchNavigation(url: string, currentHref: string): { kind: 'hash' } | { kind: 'load' } {
  const target = new URL(url);
  const current = new URL(currentHref);
  target.hash = '';
  current.hash = '';
  return target.href === current.href ? { kind: 'hash' } : { kind: 'load' };
}

/** Whether the launchQueue consumer should navigate (see `resolveLaunchUrl`). Pure. */
export function shouldNavigateToLaunch(targetURL: string | undefined, currentHref: string): boolean {
  return resolveLaunchUrl(targetURL, currentHref) !== null;
}

/** The level route a `#hash` alone asks for (`#/workshop/2`, `#/level/2`), for the running app's `hashchange` handler. Pure. */
export function hashRoute(hash: string): PreviewRoute | null {
  return parsePreviewRoute('', hash);
}

/**
 * Which profile a level launch (the `?level=N` boot or a hash-only launch in the running app) plays with: the profile that is
 * already selected, else the age-5 profile, else the first one; null when there are no profiles. Pure.
 */
export function launchProfileId(current: string | null, profiles: ReadonlyArray<{ id: string; ageTrack: string }>): string | null {
  if (current !== null && profiles.some((p) => p.id === current)) return current;
  return (profiles.find((p) => p.ageTrack === 'age5') ?? profiles[0])?.id ?? null;
}

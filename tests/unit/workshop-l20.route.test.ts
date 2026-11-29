// `?level=20` boots straight into Workshop L20 (preview route); without it the app boots exactly as before (AC-10, AC-11).
import { describe, expect, it } from 'vitest';
import { bootTarget, launchRoute, parsePreviewRoute, PREVIEW_LEVELS } from '../../src/game/previewRoute';

describe('workshop L20 preview route', () => {
  it('[AC-10] ?level=20 selects the L20 scene, with or without other params', () => {
    expect(parsePreviewRoute('?level=20', '')).toEqual({ level: 20, scene: 'WorkshopL20Scene' });
    expect(parsePreviewRoute('?e2e=1&level=20', '')).toEqual({ level: 20, scene: 'WorkshopL20Scene' });
    expect(bootTarget('?level=20', '')).toBe('preview-level');
  });

  it('[AC-10] #/workshop/20 is accepted too', () => {
    expect(parsePreviewRoute('', '#/workshop/20')).toEqual({ level: 20, scene: 'WorkshopL20Scene' });
  });

  it('[AC-11] default boot is unchanged: no param, other params and other values never select a preview', () => {
    for (const [search, hash] of [['', ''], ['?e2e=1', ''], ['?level=', ''], ['?level=19', ''], ['?level=2', ''], ['?level=200', ''], ['?level=20x', ''], ['?level=abc', ''], ['?Level=20', ''], ['', '#/workshop/19'], ['', '#something']]) {
      expect(parsePreviewRoute(search, hash), `${search}${hash}`).toBeNull();
      expect(bootTarget(search, hash), `${search}${hash}`).toBe('profile-select');
    }
  });

  it('[AC-10] ?level=N is table driven: every listed level boots straight into its scene, so adding a level is one line', () => {
    expect(Object.keys(PREVIEW_LEVELS)).toEqual(['20']);
    for (const [n, scene] of Object.entries(PREVIEW_LEVELS)) {
      expect(parsePreviewRoute(`?level=${n}`, '')).toEqual({ level: Number(n), scene });
      expect(parsePreviewRoute(`?utm_source=chat&level=${n}&fbclid=x`, '')).toEqual({ level: Number(n), scene });
      expect(parsePreviewRoute('', `#/workshop/${n}`)).toEqual({ level: Number(n), scene });
      expect(parsePreviewRoute('', `#/level/${n}`)).toEqual({ level: Number(n), scene });
    }
  });

  it('[AC-10] a stray space or a leading zero from a pasted link still opens the level; look-alikes do not', () => {
    expect(parsePreviewRoute('?level=%2020', '')?.level).toBe(20);
    expect(parsePreviewRoute('?level=020', '')?.level).toBe(20);
    expect(parsePreviewRoute('?level=20.5', '')).toBeNull();
    expect(parsePreviewRoute('?level=2e1', '')).toBeNull();
  });
});

describe('workshop L20 launch route (launchQueue)', () => {
  const ORIGIN = 'https://tzoomy.github.io';
  const L20 = { level: 20, scene: 'WorkshopL20Scene' };

  it('[AC-22] the manifest shortcut URL (absolute or origin-relative) and links with ?level=20 / #/workshop/20 resolve to L20', () => {
    expect(launchRoute(`${ORIGIN}/kids-app/?level=20`, ORIGIN)).toEqual(L20);
    expect(launchRoute('/kids-app/?level=20', ORIGIN)).toEqual(L20);
    expect(launchRoute(`${ORIGIN}/kids-app/?utm_source=chat&level=20`, ORIGIN)).toEqual(L20);
    expect(launchRoute(`${ORIGIN}/kids-app/#/workshop/20`, ORIGIN)).toEqual(L20);
  });

  it('[AC-22] a plain start_url launch (icon tap) resolves to null, so the open app is only focused', () => {
    expect(launchRoute(`${ORIGIN}/kids-app/`, ORIGIN)).toBeNull();
    expect(launchRoute(`${ORIGIN}/kids-app/?level=19`, ORIGIN)).toBeNull();
  });

  it('[AC-22] garbage, empty and missing target URLs resolve to null and never throw', () => {
    for (const bad of [undefined, '', '   ', 'not a url at all', 'http://', '//', ':::', 'javascript:alert(1)']) {
      expect(() => launchRoute(bad, ORIGIN), String(bad)).not.toThrow();
      expect(launchRoute(bad, ORIGIN), String(bad)).toBeNull();
    }
  });

  it('[AC-22] a URL of another origin is ignored even when it carries ?level=20', () => {
    expect(launchRoute('https://evil.example/kids-app/?level=20', ORIGIN)).toBeNull();
    expect(launchRoute('http://tzoomy.github.io/kids-app/?level=20', ORIGIN)).toBeNull();
  });
});

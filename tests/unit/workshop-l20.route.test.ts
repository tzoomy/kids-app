// `?level=20` boots straight into Workshop L20 (preview route); without it the app boots exactly as before (AC-10, AC-11).
import { describe, expect, it } from 'vitest';
import { bootTarget, hashRoute, launchProfileId, launchRoute, parsePreviewRoute, PREVIEW_LEVELS, resolveLaunchUrl, shouldNavigateToLaunch } from '../../src/game/previewRoute';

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
    for (const [search, hash] of [['', ''], ['?e2e=1', ''], ['?level=', ''], ['?level=19', ''], ['?level=5', ''], ['?level=200', ''], ['?level=20x', ''], ['?level=abc', ''], ['?Level=20', ''], ['', '#/workshop/19'], ['', '#something']]) {
      expect(parsePreviewRoute(search, hash), `${search}${hash}`).toBeNull();
      expect(bootTarget(search, hash), `${search}${hash}`).toBe('profile-select');
    }
  });

  it('[AC-10] ?level=N is table driven: every listed level boots straight into its scene, so adding a level is one line', () => {
    expect(Object.keys(PREVIEW_LEVELS)).toEqual(['2', '3', '4', '20']); // the L2-L4 pack added its three lines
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

describe('workshop L20 launch navigation (no extra reload on a cold shortcut launch)', () => {
  const ORIGIN = 'https://tzoomy.github.io';
  const L20_URL = `${ORIGIN}/kids-app/?level=20`;

  it('[AC-22] the launch URL equals the page\'s own URL (cold shortcut launch) -> no navigation', () => {
    expect(shouldNavigateToLaunch(L20_URL, L20_URL)).toBe(false);
    expect(shouldNavigateToLaunch('/kids-app/?level=20', L20_URL)).toBe(false);
    expect(shouldNavigateToLaunch(`${ORIGIN}/kids-app/#/workshop/20`, `${ORIGIN}/kids-app/#/workshop/20`)).toBe(false);
  });

  it('[AC-22] a different level route (another path, query or hash) -> navigate; the hash counts', () => {
    expect(shouldNavigateToLaunch(L20_URL, `${ORIGIN}/kids-app/`)).toBe(true);
    expect(shouldNavigateToLaunch(L20_URL, `${ORIGIN}/kids-app/?level=20&e2e=1`)).toBe(true);
    expect(shouldNavigateToLaunch(`${ORIGIN}/kids-app/#/workshop/20`, `${ORIGIN}/kids-app/#/level/20`)).toBe(true);
    expect(shouldNavigateToLaunch(L20_URL, `${ORIGIN}/kids-app/?level=20#x`)).toBe(true);
  });

  it('[AC-22] a plain start_url launch, a missing or garbage URL and another origin never navigate', () => {
    expect(shouldNavigateToLaunch(`${ORIGIN}/kids-app/`, L20_URL)).toBe(false);
    expect(shouldNavigateToLaunch(undefined, L20_URL)).toBe(false);
    expect(shouldNavigateToLaunch('', L20_URL)).toBe(false);
    expect(shouldNavigateToLaunch('http://[bad', L20_URL)).toBe(false);
    expect(shouldNavigateToLaunch('https://evil.example/kids-app/?level=20', L20_URL)).toBe(false);
  });
});

describe('workshop L20 launch navigation: one base for the check and the navigation (AC-23)', () => {
  const ORIGIN = 'https://tzoomy.github.io';
  const PAGE = `${ORIGIN}/kids-app/`;

  it('[AC-23] a relative target is resolved against the CURRENT page (the browser\'s own base), in the check and in the navigation alike', () => {
    expect(resolveLaunchUrl('?level=20', PAGE)).toBe(`${PAGE}?level=20`);
    expect(resolveLaunchUrl('#/workshop/20', PAGE)).toBe(`${PAGE}#/workshop/20`);
    expect(resolveLaunchUrl('/kids-app/?level=20', PAGE)).toBe(`${PAGE}?level=20`);
    expect(resolveLaunchUrl(`${PAGE}?level=20`, PAGE)).toBe(`${PAGE}?level=20`);
  });

  it('[AC-23] a relative target that is the page\'s own URL does not navigate (no extra reload)', () => {
    expect(resolveLaunchUrl('?level=20', `${PAGE}?level=20`)).toBeNull();
    expect(shouldNavigateToLaunch('?level=20', `${PAGE}?level=20`)).toBe(false);
    expect(shouldNavigateToLaunch('#/workshop/20', `${PAGE}#/workshop/20`)).toBe(false);
  });

  it('[AC-23] the URL that is navigated to is exactly the one that was checked: navigate iff resolveLaunchUrl returns a URL', () => {
    for (const [target, current] of [['?level=20', PAGE], ['#/workshop/20', PAGE], ['?level=20', `${PAGE}?level=20`], [`${PAGE}?level=20`, PAGE], ['?level=19', PAGE], [undefined, PAGE], ['https://evil.example/kids-app/?level=20', PAGE]] as const) {
      expect(shouldNavigateToLaunch(target, current), `${target} from ${current}`).toBe(resolveLaunchUrl(target, current) !== null);
    }
  });

  it('[AC-23] a plain start_url, garbage, another origin and a non-level route resolve to null', () => {
    for (const bad of [undefined, '', '   ', 'http://[bad', PAGE, `${PAGE}?level=19`, 'https://evil.example/kids-app/?level=20', 'javascript:alert(1)']) {
      expect(resolveLaunchUrl(bad, PAGE), String(bad)).toBeNull();
    }
  });
});

describe('workshop L20 hash-only launch (AC-23)', () => {
  const PAGE = 'https://tzoomy.github.io/kids-app/';

  it('[AC-23] the running app\'s hashchange handler maps #/workshop/20 and #/level/20 to L20 and ignores every other hash', () => {
    expect(hashRoute('#/workshop/20')).toEqual({ level: 20, scene: 'WorkshopL20Scene' });
    expect(hashRoute('#/level/20')).toEqual({ level: 20, scene: 'WorkshopL20Scene' });
    for (const hash of ['', '#', '#/workshop/19', '#/workshop/', '#level=20', '#/other/20', '#/workshop/20/x']) expect(hashRoute(hash), hash).toBeNull();
  });

  it('[AC-23] a hash-only L20 launch target is still a launch that navigates (the hash counts)', () => {
    expect(shouldNavigateToLaunch(`${PAGE}#/workshop/20`, PAGE)).toBe(true);
    expect(parsePreviewRoute('', new URL(`${PAGE}#/workshop/20`).hash)).toEqual({ level: 20, scene: 'WorkshopL20Scene' });
  });
});

describe('workshop L20 hash launch: which profile (AC-23)', () => {
  const profiles = [
    { id: 'a', ageTrack: 'age5' },
    { id: 'b', ageTrack: 'age2' },
  ];

  it('[AC-23] a profile that is already selected keeps playing: the hash launch does not switch to the age-5 preview profile', () => {
    expect(launchProfileId('b', profiles)).toBe('b');
    expect(launchProfileId('a', profiles)).toBe('a');
  });

  it('[AC-23] with no profile selected (the profile screen) it is the age-5 profile, else the first one', () => {
    expect(launchProfileId(null, profiles)).toBe('a');
    expect(launchProfileId(null, [...profiles].reverse())).toBe('a');
    expect(launchProfileId(null, [{ id: 'x', ageTrack: 'age2' }, { id: 'y', ageTrack: 'age2' }])).toBe('x');
    expect(launchProfileId(null, [])).toBeNull();
  });

  it('[AC-23] a stale current id that is not one of the profiles falls back to the preview profile', () => {
    expect(launchProfileId('gone', profiles)).toBe('a');
  });
});

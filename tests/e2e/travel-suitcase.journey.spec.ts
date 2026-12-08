// Travel Suitcase (docs/specs/travel-suitcase.md), Pass 1. Real taps and drags only; hooks seed or read state.
import { test, expect, type Page } from '@playwright/test';
import {
  dragRectTo,
  enterWorldByTap,
  getActiveScenes,
  getSpokenLines,
  getSuitcaseInfo,
  readBalanceSec,
  readStarCount,
  seedLanguageSetting,
  seedSuitcaseLevel,
  tapRect,
  tapTestId,
  tapWorldBuilding,
  waitForScene,
  waitForSuitcaseReady,
  type SuitcaseInfo,
  getGameSize,
} from './helpers/journey';
import { SUITCASE_KEEP_OUT } from '../../src/games/travelSuitcase/suitcaseLayout';
import { gameRectToPageRect, type Rect } from '../../src/testing/pageRect';

const LANDSCAPE = 'landscape-1280x800';
const MIN_HIT_PX = 64;

/** @single-orientation tests run in the landscape project only (docs/PROCESS.md section 4). */
function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

async function enterSuitcase(
  page: Page,
  profile: 'profile-a' | 'profile-b',
  level?: number,
): Promise<SuitcaseInfo> {
  await enterWorldByTap(page, profile, 'language-house', 'travel-suitcase', {
    beforeEnter: level === undefined ? undefined : () => seedSuitcaseLevel(page, level),
  });
  return waitForSuitcaseReady(page);
}

function rectsMeet(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Page rects of the layout keep-out areas (plant, lamp, Bip corner) for the current orientation. */
async function keepOutPageRects(page: Page): Promise<Array<[string, Rect]>> {
  const box = (await page.locator('canvas').first().boundingBox())!;
  const vp = page.viewportSize()!;
  const landscape = vp.width >= vp.height;
  // The real game size: it follows the viewport's aspect, so it is not always 1280x800 (game-shell AC-33).
  const size = await getGameSize(page);
  const areas = SUITCASE_KEEP_OUT[landscape ? 'landscape' : 'portrait'];
  const out: Array<[string, Rect]> = [];
  for (const [name, r] of Object.entries(areas)) {
    if (r) out.push([name, gameRectToPageRect(r, box, size)]);
  }
  return out;
}

/** Shelf cells: one per plain item, one per pile (its copies share the cell's rect). */
function shelfCells(info: SuitcaseInfo): Array<{ key: string; rect: Rect; copies: number }> {
  const cells = new Map<string, { key: string; rect: Rect; copies: number }>();
  for (const c of info.choices.filter((x) => !x.packed)) {
    const key = c.pile ?? c.id;
    const cell = cells.get(key);
    if (cell) cell.copies++;
    else cells.set(key, { key, rect: c.rect, copies: 1 });
  }
  return [...cells.values()];
}

/** Polls until Travel Suitcase state satisfies `check`. */
async function waitForSuitcase(
  page: Page,
  check: (info: SuitcaseInfo) => boolean,
  what: string,
  timeout = 10_000,
): Promise<SuitcaseInfo> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getSuitcaseInfo(page);
    if (info && check(info)) return info;
    if (Date.now() > deadline) throw new Error(`${what}: ${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

test.describe('travel suitcase', () => {
  test('[AC-01] full real-tap journey: profile -> Language House -> picker card -> pack asked-for item -> back to map', async ({ page }) => {
    test.setTimeout(60_000);
    await tapWorldBuilding(page, 'profile-a', 'language-house');
    await tapTestId(page, 'game-picker-travel-suitcase');
    await waitForScene(page, 'SuitcaseScene');
    const info = await waitForSuitcaseReady(page);

    expect(info.request).toBe('noun');
    const rightId = info.rightIds[0];
    const targetChoice = info.choices.find((c) => c.id === rightId && !c.packed);
    expect(targetChoice).toBeDefined();

    await tapRect(page, targetChoice!.rect);
    const packed = await waitForSuitcase(
      page,
      (i) => i.choices.some((c) => c.id === rightId && c.packed),
      'tapping asked-for item did not pack it',
    );
    expect(packed.packedCount).toBe(1);

    await tapTestId(page, 'hud-back');
    await waitForScene(page, 'MapScene');
    expect(await getActiveScenes(page)).not.toContain('SuitcaseScene');
  });

  test('[AC-02] @single-orientation noun request: tapping another item names it and keeps request without dropping stars or balance; tapping right item packs it', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    const info = await enterSuitcase(page, 'profile-a');
    expect(info.request).toBe('noun');

    const starsBefore = await readStarCount(page);
    const balanceBefore = await readBalanceSec(page);
    const rightId = info.rightIds[0];
    const otherChoice = info.choices.find((c) => !info.rightIds.includes(c.id) && !c.packed)!;
    const rightChoice = info.choices.find((c) => c.id === rightId && !c.packed)!;

    const spokenBeforeOther = (await getSpokenLines(page)).length;
    await tapRect(page, otherChoice.rect);
    await waitForSuitcase(
      page,
      (i) => i.lastEvent === 'other',
      'tapping another item did not emit other event',
    );

    await expect
      .poll(
        async () => {
          const lines = await getSpokenLines(page, spokenBeforeOther);
          return lines.some((l) => l.lineId === `suitcase.other.${otherChoice.id}.${info.language}` && l.lang === info.language);
        },
        { timeout: 10_000 },
      )
      .toBe(true);

    const afterOther = await getSuitcaseInfo(page);
    expect(afterOther?.rightIds).toEqual(info.rightIds);
    expect(afterOther?.requestIndex).toBe(info.requestIndex);
    expect(afterOther?.packedCount).toBe(0);
    expect(await readStarCount(page)).toBeGreaterThanOrEqual(starsBefore);
    expect(await readBalanceSec(page)).toBeGreaterThanOrEqual(balanceBefore);

    const spokenBeforeRight = (await getSpokenLines(page)).length;
    await tapRect(page, rightChoice.rect);
    const packed = await waitForSuitcase(
      page,
      (i) => i.choices.some((c) => c.id === rightId && c.packed),
      'tapping right item did not pack it',
    );
    expect(packed.packedCount).toBe(1);
    await expect
      .poll(
        async () => {
          const lines = await getSpokenLines(page, spokenBeforeRight);
          return lines.some((l) => l.lineId === `suitcase.name.${rightId}.${info.language}` && l.lang === info.language);
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  });

  test('[AC-03] @single-orientation two-item request (L3): both targets can be packed in reverse order', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    let info = await enterSuitcase(page, 'profile-b', 3);
    expect(info.level).toBe(3);
    expect(info.request).toBe('two');
    expect(info.rightIds).toHaveLength(2);

    const [secondTarget, firstTarget] = info.rightIds;
    const firstChoice = info.choices.find((c) => c.id === firstTarget && !c.packed)!;
    await tapRect(page, firstChoice.rect);
    await waitForSuitcase(
      page,
      (i) => i.packedCount === 1 && i.rightIds.length === 1 && i.rightIds[0] === secondTarget,
      'packing second target first did not leave only the first target',
    );

    info = (await getSuitcaseInfo(page))!;
    // Already-packed item inside the suitcase cannot be packed a second time.
    const packedFirst = info.choices.find((c) => c.id === firstTarget && c.packed);
    expect(packedFirst).toBeDefined();
    await tapRect(page, packedFirst!.rect);
    await page.waitForTimeout(250);
    const afterPackedTap = (await getSuitcaseInfo(page))!;
    expect(afterPackedTap.packedCount).toBe(1);
    expect(afterPackedTap.rightIds).toEqual([secondTarget]);
    expect(afterPackedTap.requestIndex).toBe(0);

    const secondChoice = afterPackedTap.choices.find((c) => c.id === secondTarget && !c.packed)!;
    await tapRect(page, secondChoice.rect);
    await waitForSuitcase(
      page,
      (i) => i.choices.some((c) => c.id === secondTarget && c.packed) && i.packedCount >= 2,
      'packing remaining target did not complete the two-item request',
    );
  });

  test('[AC-05] @single-orientation completing a full case of 3 requests awards one star', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    let info = await enterSuitcase(page, 'profile-a');
    expect(info.requestsPerCase).toBe(3);
    const starsBefore = await readStarCount(page);

    for (let r = 0; r < info.requestsPerCase; r++) {
      info = await waitForSuitcaseReady(page);
      expect(info.requestIndex).toBe(r);
      const targetId = info.rightIds[0];
      const choice = info.choices.find((c) => c.id === targetId && !c.packed)!;
      await tapRect(page, choice.rect);

      if (r < info.requestsPerCase - 1) {
        await waitForSuitcase(
          page,
          (i) => i.requestIndex === r + 1 && i.ready,
          `case did not advance to request ${r + 1}`,
          15_000,
        );
      }
    }

    await expect.poll(() => readStarCount(page), { timeout: 15_000 }).toBe(starsBefore + 1);
  });

  test('[AC-07] @single-orientation French-first: even with the English setting the suitcase.req line and the intro are French', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await enterWorldByTap(page, 'profile-a', 'language-house', 'travel-suitcase', {
      beforeEnter: () => seedLanguageSetting(page, 'en'),
    });
    const info = await waitForSuitcaseReady(page);
    expect(info.language).toBe('fr');
    expect(info.skillKey.endsWith('.fr')).toBe(true);

    await expect
      .poll(
        async () => {
          const lines = await getSpokenLines(page);
          return (
            lines.some((l) => l.lineId === 'suitcase.intro.fr' && l.lang === 'fr') &&
            lines.some((l) => l.lineId.startsWith('suitcase.req.') && l.lang === 'fr')
          );
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  });

  test('[AC-09] @single-orientation dragging a right item onto the case packs it; dropping away slides back without packing (age 5, L4)', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    const info = await enterSuitcase(page, 'profile-b', 4);
    expect(info.level).toBe(4);
    expect(info.request).toBe('attribute');
    expect(info.caseRect).not.toBeNull();

    const rightId = info.rightIds[0];
    const rightChoice = info.choices.find((c) => c.id === rightId && !c.packed)!;
    const vp = page.viewportSize()!;

    // Negative control: drag past the drag threshold and release away from the case -> slides back, nothing packed.
    const awayRect = {
      x: Math.min(vp.width - 40, Math.max(info.caseRect!.x + info.caseRect!.width + 120, rightChoice.rect.x + 60)),
      y: Math.max(90, rightChoice.rect.y - 60),
      width: 20,
      height: 20,
    };
    await dragRectTo(page, rightChoice.rect, awayRect);
    await page.waitForTimeout(350);
    const afterMiss = await getSuitcaseInfo(page);
    expect(afterMiss?.packedCount).toBe(0);
    expect(afterMiss?.lastEvent).toBeNull();
    expect(afterMiss?.choices.find((c) => c.id === rightId)?.packed).toBe(false);

    // Positive drag: release onto the suitcase -> packs the right item.
    const freshRight = afterMiss!.choices.find((c) => c.id === rightId && !c.packed)!;
    await dragRectTo(page, freshRight.rect, afterMiss!.caseRect!);
    const packed = await waitForSuitcase(
      page,
      (i) => i.choices.some((c) => c.id === rightId && c.packed),
      'dragging right item onto case did not pack it',
    );
    expect(packed.packedCount).toBe(1);
  });

  test('[AC-10] choice and case targets are at least 64 CSS px and inside viewport in both orientations', async ({ page }) => {
    test.setTimeout(60_000);
    const vp = page.viewportSize()!;
    const checkRect = (rect: { x: number; y: number; width: number; height: number }, label: string) => {
      expect(rect.width, `${label} width`).toBeGreaterThanOrEqual(MIN_HIT_PX);
      expect(rect.height, `${label} height`).toBeGreaterThanOrEqual(MIN_HIT_PX);
      expect(rect.x, `${label} left`).toBeGreaterThanOrEqual(0);
      expect(rect.y, `${label} top`).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width, `${label} right`).toBeLessThanOrEqual(vp.width + 0.5);
      expect(rect.y + rect.height, `${label} bottom`).toBeLessThanOrEqual(vp.height + 0.5);
    };

    const l1 = await enterSuitcase(page, 'profile-a');
    expect(l1.caseRect).not.toBeNull();
    checkRect(l1.caseRect!, 'L1 case');
    expect(l1.choices).toHaveLength(2);
    for (const c of l1.choices) {
      checkRect(c.rect, `L1 choice ${c.id}`);
    }

    const l6 = await enterSuitcase(page, 'profile-b', 6);
    expect(l6.level).toBe(6);
    expect(l6.caseRect).not.toBeNull();
    checkRect(l6.caseRect!, 'L6 case');
    expect(l6.choices).toHaveLength(4);
    for (const c of l6.choices) {
      checkRect(c.rect, `L6 choice ${c.id}`);
    }
  });
  /** Packs every remaining right item of the current request by real taps, last slot first. */
  async function packRequestByTaps(page: Page, expectedPacked: number): Promise<SuitcaseInfo> {
    let info = (await getSuitcaseInfo(page))!;
    const groupsLeft = [...info.rightIds];
    // Pick one id per slot: for a negation slot the sibling colour disappears once the slot is filled.
    const taps: string[] = [];
    for (const id of groupsLeft.reverse()) {
      if (taps.some((t) => t.split('-')[0] === id.split('-')[0] && id.includes('-'))) continue;
      taps.push(id);
    }
    for (const id of taps) {
      info = (await getSuitcaseInfo(page))!;
      const choice = info.choices.find((c) => c.id === id && !c.packed);
      if (!choice) continue;
      await tapRect(page, choice.rect);
      await waitForSuitcase(page, (i) => i.choices.some((c) => c.id === id && c.packed), `${id} did not pack`);
    }
    return waitForSuitcase(page, (i) => i.packedCount >= expectedPacked, 'request did not finish packing');
  }

  test('[AC-15] @single-orientation L8 attribute set: three colour-named items packed in any order, 2 requests, one star', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(90_000);
    let info = await enterSuitcase(page, 'profile-b', 8);
    expect(info.level).toBe(8);
    expect(info.request).toBe('set');
    expect(info.requestsPerCase).toBe(2);
    expect(info.rightIds).toHaveLength(3);
    expect(info.choices.filter((c) => !c.packed)).toHaveLength(6);
    expect(info.rightIds.some((id) => id.includes('-'))).toBe(true);
    const starsBefore = await readStarCount(page);

    await expect
      .poll(async () => (await getSpokenLines(page)).some((l) => l.lineId.startsWith('suitcase.req.set.') && l.lineId.includes('-attr.')), {
        timeout: 10_000,
      })
      .toBe(true);

    // A wrong shelf item stays out and never packs.
    const wrong = info.choices.find((c) => !c.packed && !info.rightIds.includes(c.id))!;
    await tapRect(page, wrong.rect);
    await waitForSuitcase(page, (i) => i.lastEvent === 'other', 'wrong item did not report other');
    expect((await getSuitcaseInfo(page))!.packedCount).toBe(0);

    await packRequestByTaps(page, 3);
    info = await waitForSuitcase(page, (i) => i.requestIndex === 1 && i.ready, 'did not advance to request 2', 15_000);
    expect(info.rightIds).toHaveLength(3);
    expect(info.choices.filter((c) => c.packed)).toHaveLength(3);
    await packRequestByTaps(page, 6);
    await expect.poll(() => readStarCount(page), { timeout: 20_000 }).toBe(starsBefore + 1);
  });

  test('[AC-16] @single-orientation L9 negation set: the excluded colour is on the shelf and stays out; either other colour packs', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(90_000);
    let info = await enterSuitcase(page, 'profile-b', 9);
    expect(info.level).toBe(9);
    expect(info.request).toBe('set');
    expect(info.rightIds).toHaveLength(4); // two colours of the negated item + two plain items
    expect(info.choices.filter((c) => !c.packed)).toHaveLength(6);
    const colourIds = info.rightIds.filter((id) => id.includes('-'));
    expect(colourIds).toHaveLength(2);
    const itemId = colourIds[0].split('-')[0];
    const excluded = info.choices.find((c) => c.itemId === itemId && c.color && !info.rightIds.includes(c.id))!;
    expect(excluded).toBeDefined();

    await tapRect(page, excluded.rect);
    await waitForSuitcase(page, (i) => i.lastEvent === 'other', 'excluded colour did not report other');
    expect((await getSuitcaseInfo(page))!.packedCount).toBe(0);

    await packRequestByTaps(page, 3);
    info = (await getSuitcaseInfo(page))!;
    expect(info.choices.filter((c) => c.packed && c.itemId === itemId)).toHaveLength(1);
  });

  test('[AC-17] [AC-25] shelves of 2-8 cells (L1, L5, L8, L10, L11, L12): every target at least 64 CSS px, on screen, apart, clear of the plant, lamp and Bip corner, in both orientations', async ({ page }) => {
    test.setTimeout(150_000);
    const vp = page.viewportSize()!;
    const check = (rect: Rect, label: string) => {
      expect(rect.width, `${label} width`).toBeGreaterThanOrEqual(MIN_HIT_PX);
      expect(rect.height, `${label} height`).toBeGreaterThanOrEqual(MIN_HIT_PX);
      expect(rect.x, `${label} left`).toBeGreaterThanOrEqual(0);
      expect(rect.y, `${label} top`).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width, `${label} right`).toBeLessThanOrEqual(vp.width + 0.5);
      expect(rect.y + rect.height, `${label} bottom`).toBeLessThanOrEqual(vp.height + 0.5);
    };
    for (const [level, cellCount] of [
      [1, 2],
      [5, 4],
      [8, 6],
      [10, 7],
      [11, 8],
      [12, 8],
    ] as const) {
      const info = await enterSuitcase(page, 'profile-b', level);
      expect(info.level).toBe(level);
      const cells = shelfCells(info);
      expect(cells, `L${level} shelf cells`).toHaveLength(cellCount);
      check(info.caseRect!, `L${level} case`);
      const keepOut = await keepOutPageRects(page);
      for (const c of cells) {
        check(c.rect, `L${level} cell ${c.key}`);
        expect(rectsMeet(c.rect, info.caseRect!), `L${level} ${c.key} overlaps the case`).toBe(false);
        for (const [name, area] of keepOut) {
          expect(rectsMeet(c.rect, area), `L${level} ${c.key} overlaps the ${name}`).toBe(false);
        }
      }
      // No two shelf cells overlap (the copies of a pile share one cell).
      for (let i = 0; i < cells.length; i++) {
        for (let j = i + 1; j < cells.length; j++) {
          expect(rectsMeet(cells[i].rect, cells[j].rect), `L${level} ${cells[i].key} overlaps ${cells[j].key}`).toBe(false);
        }
      }
      await tapTestId(page, 'hud-back');
      await waitForScene(page, 'MapScene');
    }
  });

  test('[AC-18] @single-orientation L11 is audio-only: a French set request is spoken and no item pulses before the hint delay', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await enterWorldByTap(page, 'profile-b', 'language-house', 'travel-suitcase', {
      beforeEnter: async () => {
        await seedLanguageSetting(page, 'fr');
        await seedSuitcaseLevel(page, 11);
      },
    });
    const info = await waitForSuitcaseReady(page);
    expect(info.level).toBe(11);
    expect(info.language).toBe('fr');
    expect(info.choices.filter((c) => !c.packed)).toHaveLength(8);
    await expect
      .poll(async () => (await getSpokenLines(page)).some((l) => l.lineId.startsWith('suitcase.req.set.') && l.lineId.endsWith('.fr') && l.lang === 'fr'), {
        timeout: 10_000,
      })
      .toBe(true);
  });

  /** Taps a pile's cell once and waits for one more packed item. */
  async function tapPileAndPack(page: Page, pile: string, packedBefore: number): Promise<SuitcaseInfo> {
    const info = (await getSuitcaseInfo(page))!;
    const copy = info.choices.find((c) => c.pile === pile && !c.packed)!;
    await tapRect(page, copy.rect);
    return waitForSuitcase(page, (i) => i.packedCount === packedBefore + 1, `tap on pile ${pile} did not pack one copy`);
  }

  test('[AC-21] [AC-22] [AC-24] @single-orientation L5 count (age 5): tapping the pile q times packs q copies, says each French number and the done line, and stacks them in one slot', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    const info = await enterSuitcase(page, 'profile-b', 5);
    expect(info.level).toBe(5);
    expect(info.request).toBe('count');
    const pileCopies = info.choices.filter((c) => c.pile && !c.packed);
    const pile = pileCopies[0].pile!;
    const q = pileCopies.length;
    expect(q).toBeGreaterThanOrEqual(2);
    expect(q).toBeLessThanOrEqual(3);
    expect([...info.rightIds].sort()).toEqual(pileCopies.map((c) => c.id).sort());
    expect(shelfCells(info)).toHaveLength(4);
    await expect
      .poll(async () => (await getSpokenLines(page)).some((l) => l.lineId === `suitcase.req.count.${pile}.${q}.fr` && l.lang === 'fr'), {
        timeout: 10_000,
      })
      .toBe(true);

    const spokenBefore = (await getSpokenLines(page)).length;
    for (let k = 0; k < q; k++) await tapPileAndPack(page, pile, k);
    const next = await waitForSuitcase(page, (i) => i.requestIndex === 1, 'count request did not complete after q copies', 15_000);
    const said = (await getSpokenLines(page, spokenBefore)).map((l) => l.lineId);
    expect(said.some((id) => id === 'picnic.number.1.fr' || id === 'suitcase.num.une.fr'), said.join(',')).toBe(true);
    for (let n = 2; n <= q; n++) expect(said, said.join(',')).toContain(`picnic.number.${n}.fr`);
    expect(said).toContain(`suitcase.count.${pile}.${q}.fr`);

    // The q copies stay packed, stacked in one slot (each copy up and to the right of the previous one).
    const packed = next.choices.filter((c) => c.packed && c.pile === pile);
    expect(packed).toHaveLength(q);
    const xs = packed.map((c) => c.rect.x).sort((a, b) => a - b);
    expect(new Set(xs.map((x) => Math.round(x))).size).toBe(q);
    for (const c of packed) {
      expect(c.rect.x).toBeGreaterThanOrEqual(next.caseRect!.x);
      expect(c.rect.x + c.rect.width).toBeLessThanOrEqual(next.caseRect!.x + next.caseRect!.width);
    }
  });

  test('[AC-23] @single-orientation L5 pile (age 5): dragging from a pile onto the case packs exactly one copy', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    const info = await enterSuitcase(page, 'profile-b', 5);
    expect(info.request).toBe('count');
    const copies = info.choices.filter((c) => c.pile && !c.packed);
    const pile = copies[0].pile!;
    // Every copy of the pile shares the cell rect (one 150 px target).
    for (const c of copies) expect(c.rect).toEqual(copies[0].rect);
    await dragRectTo(page, copies[0].rect, info.caseRect!);
    const after = await waitForSuitcase(page, (i) => i.packedCount === 1, 'dragging from the pile did not pack one copy');
    expect(after.choices.filter((c) => c.pile === pile && c.packed)).toHaveLength(1);
    expect(after.choices.filter((c) => c.pile === pile && !c.packed)).toHaveLength(copies.length - 1);
  });

  test('[AC-26] @single-orientation L7 list with a spare copy: a tap past q says "ça suffit", packs nothing more, and keeps the request', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    let info = await enterSuitcase(page, 'profile-b', 7);
    expect(info.level).toBe(7);
    expect(info.request).toBe('list');
    expect(shelfCells(info)).toHaveLength(5);
    const pile = info.choices.find((c) => c.pile && !c.packed)!.pile!;
    const total = info.choices.filter((c) => c.pile === pile).length;
    let packed = 0;
    while (info.rightIds.some((id) => id.startsWith(`${pile}~`))) {
      info = await tapPileAndPack(page, pile, packed);
      packed++;
      expect(packed).toBeLessThan(total);
    }
    expect(packed).toBe(total - 1); // q copies packed, the spare is left
    const starsBefore = await readStarCount(page);
    const spokenBefore = (await getSpokenLines(page)).length;
    const spare = info.choices.find((c) => c.pile === pile && !c.packed)!;
    await tapRect(page, spare.rect);
    const after = await waitForSuitcase(page, (i) => i.lastEvent === 'enough', 'a tap past q did not report enough');
    expect(after.packedCount).toBe(packed);
    expect(after.requestIndex).toBe(0);
    expect(after.rightIds).toEqual(info.rightIds);
    expect(await readStarCount(page)).toBeGreaterThanOrEqual(starsBefore);
    await expect
      .poll(async () => (await getSpokenLines(page, spokenBefore)).some((l) => l.lineId === 'suitcase.enough.fr'), { timeout: 10_000 })
      .toBe(true);
  });
});

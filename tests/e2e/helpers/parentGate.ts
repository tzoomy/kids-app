import { expect, type Page } from '@playwright/test';

// The real parent gate (docs/specs/parent-gate.md): a tap on the parent button opens the multiplication question. For specs that run
// WITHOUT `?e2e=1` (that bypass skips the question).

export const PARENT_GATE = '[data-testid="parent-gate-screen"]';

/** Reads "a × b" from the multiplication gate and returns the product. */
export async function readGateAnswer(page: Page): Promise<number> {
  const gate = page.locator(PARENT_GATE);
  await expect(gate).toBeVisible();
  // Strip the invisible RLM / LRM direction marks (U+200F, U+200E) before parsing the digits.
  const text = (await gate.innerText()).replace(/\u{200f}|\u{200e}/gu, '');
  const m = text.match(/(\d+)\s*[×x*]\s*(\d+)/) ?? text.match(/(\d+)\D+(\d+)/);
  if (!m) throw new Error(`cannot parse the gate question: "${text}"`);
  return Number(m[1]) * Number(m[2]);
}

/** Answers the multiplication gate that is showing; the parent settings open. */
export async function answerParentGate(page: Page): Promise<void> {
  const answer = await readGateAnswer(page);
  await page.locator('input[type="number"]').fill(String(answer));
  await page.getByRole('button', { name: 'כניסה' }).click();
  await expect(page.locator('[data-testid="parent-exit-btn"]')).toBeVisible();
}

/** A real tap on the parent button, then the correct answer: the parent settings are open. */
export async function openParentSettingsThroughGate(page: Page, gateButton = '[data-testid="parent-gate-btn"]'): Promise<void> {
  await page.locator(gateButton).click();
  await answerParentGate(page);
}

import { test, expect, type Page, type Locator } from '@playwright/test';
import { STEPS, CODE } from '../src/widgets/tools/trainingLoopFns';

const URL = '/tools/the-pytorch-training-loop/';

/** Scroll a widget into view and wait until its JavaScript has loaded (Astro removes `ssr` from the island). */
async function ready(w: Locator) {
  await w.scrollIntoViewIfNeeded();
  await w.locator('xpath=ancestor-or-self::astro-island[not(@ssr)]').first().waitFor();
}

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="tld"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P2.7: every step has a code line, and every code line belongs to a step', () => {
  expect(STEPS).toHaveLength(11);
  for (let i = 0; i < STEPS.length; i++) expect(CODE.some((c) => c.step === i), `step ${i}`).toBe(true);
  for (const c of CODE) expect(c.step).toBeLessThan(STEPS.length);
  // Each step's own code appears among its lines.
  for (let i = 0; i < STEPS.length; i++) expect(CODE.filter((c) => c.step === i).map((c) => c.text.trim())).toContain(STEPS[i].code);
});

test('P2.7: the page has its title, the notebook link, and the diagram', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(page.locator('h1')).toContainText('The PyTorch training loop');
  await expect(page.locator('a[href*="colab.research.google.com/github/dpaul06/Learnable/blob/main/notebooks/P2.7-the-pytorch-training-loop.ipynb"]').first()).toBeVisible();
  await expect(w.locator('[data-testid^="tld-step-"]')).toHaveCount(11);
  expect(errors).toEqual([]);
});

test('P2.7: picking a step highlights its line of code and shows its explanation', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await t(w, 'tld-step-5').click();
  await expect(t(w, 'tld-step-5')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'tld-detail')).toContainText('optimizer.zero_grad()');
  await expect(t(w, 'tld-detail')).toContainText('gradient');
  const on = w.locator('.ln.on');
  await expect(on).toHaveCount(1);
  await expect(on).toHaveText('        optimizer.zero_grad()');
  // The validation step highlights both of its lines.
  await t(w, 'tld-step-10').click();
  await expect(w.locator('.ln.on')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('P2.7: Previous and Next walk through the steps and wrap around', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'tld-step-0')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'tld-prev').click();
  await expect(t(w, 'tld-step-10')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'tld-next').click();
  await expect(t(w, 'tld-step-0')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'tld-next').click();
  await expect(t(w, 'tld-detail')).toContainText('model.train()');
});

test('P2.7: the diagram works by keyboard and does not overflow the screen', async ({ page }) => {
  const w = await open(page);
  await t(w, 'tld-step-3').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'tld-step-3')).toHaveAttribute('aria-pressed', 'true');
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
  const scrolls = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(scrolls).toBe(true);
  // The code box itself should not need to scroll sideways.
  const code = t(w, 'tld-code');
  const fits = await code.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(fits).toBe(true);
});

test('P2.7: the lesson shows the P0.2 numbers that the notebook reproduced', async ({ page }) => {
  await page.goto(URL);
  const body = page.locator('main');
  await expect(body).toContainText('step   1  w=1.500  b=0.200  loss=1.807');
  await expect(body).toContainText('prediction for x = 2.5: 5.24');
});

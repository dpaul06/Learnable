import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/vision/self-supervised-vision/';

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
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

async function openEmbed(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="ss-root"]');
  await ready(w);
  return w;
}

// Reference values: stored run of tests/data/P5.16-train.py (seed 0), recomputed in Python from the stored points.
// [step, mean positive cosine, mean cosine of different images, NT-Xent loss]
const TAU05 = [[0, -0.023, 0.249, 3.016], [16, 0.959, -0.273, 0.707], [240, 0.927, -0.313, 0.612]];
const POS = [[0, -0.023, 0.249], [16, 0.997, 0.932], [240, 0.999, 0.977]];

test('P5.16: the widget computes the stored loss and the cosines of the run', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openEmbed(page);
  const slider = w.locator('input[type="range"]');
  for (const [step, pos, neg, loss] of TAU05) {
    await slider.fill(String(step / 8));
    await expect(w).toHaveAttribute('data-step', String(step));
    expect(Number(await w.getAttribute('data-pos'))).toBeCloseTo(pos, 2);
    expect(Number(await w.getAttribute('data-neg'))).toBeCloseTo(neg, 2);
    expect(Number(await w.getAttribute('data-loss'))).toBeCloseTo(loss, 2);
    // the loss computed in the page equals the loss stored by the training script
    expect(Number(await w.getAttribute('data-loss'))).toBeCloseTo(Number(await w.getAttribute('data-stored')), 3);
  }
  // temperatures 0.1 and 1 end where the lesson says
  await t(w, 'ss-tau-0.1').click();
  await slider.fill('30');
  await expect(t(w, 'ss-loss')).toHaveText('0.006');
  await t(w, 'ss-tau-1').click();
  await expect(t(w, 'ss-loss')).toHaveText('1.099');
  expect(errors).toEqual([]);
});

test('P5.16: without negatives the embedding collapses', async ({ page }) => {
  const w = await openEmbed(page);
  const slider = w.locator('input[type="range"]');
  await t(w, 'ss-neg-off').click();
  await expect(t(w, 'ss-neg-off')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'ss-tau-0.5')).toBeDisabled();
  for (const [step, pos, neg] of POS) {
    await slider.fill(String(step / 8));
    expect(Number(await w.getAttribute('data-pos'))).toBeCloseTo(pos, 2);
    expect(Number(await w.getAttribute('data-neg'))).toBeCloseTo(neg, 2);
  }
  await expect(t(w, 'ss-verdict')).toContainText('Collapsed');
  await expect(t(w, 'ss-loss')).toHaveText('-0.999');
  // back to negatives: not collapsed, spread
  await t(w, 'ss-neg-on').click();
  await expect(t(w, 'ss-verdict')).toContainText('spread around the circle');
  await expect(t(w, 'ss-tau-0.5')).toBeEnabled();
});

test('P5.16: keyboard steps, play and reset', async ({ page }) => {
  const w = await openEmbed(page);
  await t(w, 'ss-fwd').click();
  await expect(w).toHaveAttribute('data-idx', '1');
  await t(w, 'ss-fwd').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-idx', '2');
  await t(w, 'ss-back').click();
  await expect(w).toHaveAttribute('data-idx', '1');
  await t(w, 'ss-play').click();
  await expect(w).toHaveAttribute('data-idx', /^(?!1$)\d+$/);
  await t(w, 'ss-play').click(); // pause
  await t(w, 'ss-reset').click();
  await expect(w).toHaveAttribute('data-idx', '0');
  // all eight labelled points exist
  for (const n of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2']) await expect(w.locator(`[data-testid="ss-pt-${n}"]`)).toHaveCount(1);
});

test('P5.16: Lite Mode hides Play', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await openEmbed(page);
  await expect(t(w, 'ss-play')).toHaveCount(0);
  await t(w, 'ss-fwd').click();
  await expect(w).toHaveAttribute('data-idx', '1');
});

test('P5.16: the embedding widget fits a 360 px phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await openEmbed(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const overflow = await w.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(overflow).toBe(false);
});

test('P5.16: mask grid counts', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="mg-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-masked', '147');
  await expect(w).toHaveAttribute('data-visible', '49');
  await expect(t(w, 'mg-share')).toHaveText('25%');
  await t(w, 'mg-bert').click();
  await expect(w).toHaveAttribute('data-masked', '29');
  await expect(w).toHaveAttribute('data-visible', '167');
  await w.locator('input[type="range"]').fill('50');
  await expect(w).toHaveAttribute('data-masked', '98');
  await expect(w.locator('rect.m')).toHaveCount(98);
  await t(w, 'mg-new').click();
  await expect(w.locator('rect.m')).toHaveCount(98);
  expect(errors).toEqual([]);
});

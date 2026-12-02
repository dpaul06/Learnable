import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/vision/transfer-learning-and-fine-tuning/';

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

async function openFreeze(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="tf-root"]');
  await ready(w);
  return w;
}

// Reference numbers: PyTorch 2.9.1 / torchvision 0.24.1 parameter counts of resnet18 with a 10-class head, and the cost model of
// the widget (forward 1,813,566,464 multiply-adds; backward 2x forward for blocks after the first trained block, 1x for the first).
const TRAINABLE_10 = [11181642, 11172106, 11024138, 10498570, 8398858, 5130];
const STEP_10 = [100.0, 89.1, 72.7, 57.2, 41.8, 34.1];

test('P5.10: freezing blocks gives the PyTorch trainable counts and the cost model', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openFreeze(page);
  const slider = w.locator('input[type="range"]');
  for (let f = 0; f <= 5; f++) {
    await slider.fill(String(f));
    await expect(w).toHaveAttribute('data-frozen', String(f));
    await expect(w).toHaveAttribute('data-trainable', String(TRAINABLE_10[f]));
    const step = Number(await w.getAttribute('data-step')) * 100;
    expect(step).toBeCloseTo(STEP_10[f], 1);
    // exactly f blocks are shown as frozen
    await expect(w.locator('[data-state="frozen"]')).toHaveCount(f);
  }
  expect(errors).toEqual([]);
});

test('P5.10: presets, head size and the readout text', async ({ page }) => {
  const w = await openFreeze(page);
  await w.getByRole('button', { name: 'Feature extraction', exact: true }).click();
  await expect(t(w, 'tf-trainable')).toHaveText('5,130');
  await expect(t(w, 'tf-backward')).toHaveText('0.0%');
  await t(w, 'tf-classes-1000').click();
  await expect(t(w, 'tf-trainable')).toHaveText('513,000');
  await expect(w).toHaveAttribute('data-total', '11689512');
  await w.getByRole('button', { name: 'Train layer4 and the head', exact: true }).click();
  await expect(w).toHaveAttribute('data-frozen', '4');
  await t(w, 'tf-classes-10').click();
  await expect(t(w, 'tf-trainable')).toHaveText('8,398,858');
  await expect(t(w, 'tf-backward')).toHaveText('12%');
  await w.getByRole('button', { name: 'Fine-tune everything', exact: true }).click();
  await expect(t(w, 'tf-step')).toHaveText('100%');
  await expect(w.locator('button[aria-pressed="true"]', { hasText: 'Fine-tune everything' })).toHaveCount(1);
});

test('P5.10: the rule-of-thumb ladder and its verdict', async ({ page }) => {
  const w = await openFreeze(page);
  const expected: Record<string, number> = {
    'small-similar': 5, 'small-different': 3, 'medium-similar': 4, 'medium-different': 2, 'large-similar': 1, 'large-different': 0,
  };
  for (const [k, v] of Object.entries(expected)) {
    const [size, sim] = k.split('-');
    await t(w, `tf-size-${size}`).click();
    await t(w, `tf-sim-${sim}`).click();
    await expect(w).toHaveAttribute('data-rec', String(v));
    await w.locator('input[type="range"]').fill(String(v));
    await expect(t(w, 'tf-verdict')).toContainText('matches the rule of thumb');
    await w.locator('input[type="range"]').fill(String(v === 5 ? 4 : 5));
    await expect(t(w, 'tf-verdict')).not.toContainText('matches the rule of thumb');
  }
});

test('P5.10: the results chart switches size and lists every setting', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="trc-root"]');
  await ready(w);
  await expect(w.locator('[data-testid^="trc-val-"]')).toHaveCount(7);
  await expect(t(w, 'trc-val-feature')).toHaveText('73.2 ± 1.2%');
  await expect(w).toHaveAttribute('data-per', '50');
  await t(w, 'trc-per-10').click();
  await expect(w).toHaveAttribute('data-per', '10');
  await expect(w.locator('svg')).toHaveAttribute('aria-label', /100 training images/);
  expect(errors).toEqual([]);
});

import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/pretraining/counting-compute-and-memory/';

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

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="gf-root"]');
  await ready(w);
  return w;
}

// Expected numbers come from an independent Python calculation (N = 50257 d + L (12 d^2 + 13 d) + 2 d).
test.describe('P10.B4 calculator', () => {
  test('GPT-2 XL shape: training with bf16, Adam and an fp32 master copy', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page);
    await expect(w).toHaveAttribute('data-n', '1555972800');
    await expect(t(w, 'gf-seg-weights')).toHaveText('3.11 GB');
    await expect(t(w, 'gf-seg-grads')).toHaveText('3.11 GB');
    await expect(t(w, 'gf-seg-optim')).toHaveText('18.7 GB');
    await expect(t(w, 'gf-seg-acts')).toHaveText('21.8 GB');
    await expect(t(w, 'gf-total')).toHaveText('46.7 GB');
    await expect(t(w, 'gf-gpu-laptop')).toContainText('Does not fit');
    await expect(t(w, 'gf-gpu-big')).toContainText('Fits: 58% used');
    await expect(t(w, 'gf-flops')).toContainText('2.80×10²¹');
    expect(errors).toEqual([]);
  });

  test('optimizer, precision, checkpointing and inference change the bar', async ({ page }) => {
    const w = await open(page);
    await t(w, 'gf-opt-sgd').click();
    await expect(t(w, 'gf-seg-optim')).toHaveText('6.22 GB'); // master copy only: 4 bytes per parameter
    await t(w, 'gf-prec-fp32').click();
    await expect(t(w, 'gf-seg-weights')).toHaveText('6.22 GB');
    await expect(t(w, 'gf-seg-grads')).toHaveText('6.22 GB');
    await expect(w.getByTestId('gf-seg-optim')).toHaveCount(0); // plain SGD in fp32 keeps no state
    await t(w, 'gf-opt-adam').click();
    await expect(t(w, 'gf-seg-optim')).toHaveText('12.4 GB'); // 8 bytes per parameter
    await t(w, 'gf-prec-bf16').click();
    await t(w, 'gf-ckpt').check();
    await expect(t(w, 'gf-seg-acts')).toHaveText('3.38 GB');
    await t(w, 'gf-mode-infer').click();
    await expect(w.getByTestId('gf-seg-grads')).toHaveCount(0);
    await expect(t(w, 'gf-seg-weights')).toHaveText('3.11 GB');
    await expect(t(w, 'gf-seg-kv')).toHaveText('2.52 GB'); // 2 * 48 * 1600 * 1024 * 8 * 2 bytes
    await expect(t(w, 'gf-flops')).toContainText('3.11×10⁹');
  });

  test('int4 is disabled for training and switches back to bf16', async ({ page }) => {
    const w = await open(page);
    await t(w, 'gf-mode-infer').click();
    await t(w, 'gf-prec-int4').click();
    await expect(t(w, 'gf-seg-weights')).toHaveText('778 MB');
    await t(w, 'gf-mode-train').click();
    await expect(t(w, 'gf-prec-int4')).toBeDisabled();
    await expect(t(w, 'gf-prec-bf16')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'gf-seg-weights')).toHaveText('3.11 GB');
  });

  test('sliders make a custom shape; the 175B shape needs far more than one GPU', async ({ page }) => {
    const w = await open(page);
    await t(w, 'gf-shape-4').click();
    await expect(t(w, 'gf-params')).toContainText('174.58 billion');
    await expect(t(w, 'gf-gpu-big')).toContainText('Does not fit');
    await expect(t(w, 'gf-time')).toContainText('days');
    await expect(w.getByText('NaN')).toHaveCount(0);
    await expect(w.getByText('Infinity')).toHaveCount(0);
  });

  test('keyboard: shape buttons are reachable and aria-pressed', async ({ page }) => {
    const w = await open(page);
    await t(w, 'gf-shape-0').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'gf-shape-0')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'gf-shape-0')).toBeFocused();
    await expect(t(w, 'gf-gpu-laptop')).toBeVisible();
  });
});

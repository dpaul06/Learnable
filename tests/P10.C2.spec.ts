import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/modern-architecture/the-kv-cache/';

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
  const w = page.locator('[data-testid="kg-root"]');
  await ready(w);
  return w;
}

// Expected numbers come from an independent Python calculation (work/expect.py in the scratchpad), which
// counts matrix-product FLOPs of the blocks, and from PyTorch's FlopCounterMode for GPT-2 small.
test.describe('P10.C2 cache growth widget', () => {
  test('GPT-2 small, prefill of 4 tokens, then step 8', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page);
    await expect(w).toHaveAttribute('data-step', '0');
    await expect(t(w, 'kg-flops-cache')).toHaveText('680 MFLOPs');
    await expect(t(w, 'kg-flops-nocache')).toHaveText('680 MFLOPs');
    await expect(t(w, 'kg-cache-bytes')).toHaveText('147 KB');
    await expect(t(w, 'kg-cache-entries')).toContainText('4 keys + 4 values');
    await t(w, 'kg-slider').fill('8');
    await expect(w).toHaveAttribute('data-step', '8');
    await expect(t(w, 'kg-flops-cache')).toHaveText('170 MFLOPs');
    await expect(t(w, 'kg-flops-nocache')).toHaveText('2.04 GFLOPs'); // exactly 12 times: the context has 12 tokens
    await expect(t(w, 'kg-cum-cache')).toHaveText('2.04 GFLOPs');
    await expect(t(w, 'kg-cum-nocache')).toHaveText('12.3 GFLOPs');
    await expect(t(w, 'kg-cache-bytes')).toHaveText('442 KB'); // 2 * 12 * 12 * 64 * 12 tokens * 2 bytes
    await expect(t(w, 'kg-ratio')).toContainText('6.0× more');
    await expect(t(w, 'kg-note')).toContainText('Decode step 8');
    expect(errors).toEqual([]);
  });

  test('buttons step, back and reset; focus stays on a usable control', async ({ page }) => {
    const w = await open(page);
    await t(w, 'kg-next').click();
    await t(w, 'kg-next').click();
    await expect(w).toHaveAttribute('data-step', '2');
    await t(w, 'kg-back').click();
    await expect(w).toHaveAttribute('data-step', '1');
    await t(w, 'kg-reset').click();
    await expect(w).toHaveAttribute('data-step', '0');
    await expect(t(w, 'kg-back')).toHaveAttribute('aria-disabled', 'true');
    await t(w, 'kg-back').click({ force: true }); // does nothing at step 0
    await expect(w).toHaveAttribute('data-step', '0');
    await t(w, 'kg-slider').fill('12');
    await expect(t(w, 'kg-next')).toHaveAttribute('aria-disabled', 'true');
    await t(w, 'kg-next').click({ force: true });
    await expect(w).toHaveAttribute('data-step', '12');
    // keyboard on the slider
    await t(w, 'kg-slider').focus();
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-step', '0');
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-step', '1');
  });

  test('16-bit and 32-bit, prompt length, and the Mistral 7B v0.1 shape', async ({ page }) => {
    const w = await open(page);
    await t(w, 'kg-slider').fill('8');
    await t(w, 'kg-bytes-4').click();
    await expect(t(w, 'kg-cache-bytes')).toHaveText('885 KB');
    await t(w, 'kg-bytes-2').click();
    await t(w, 'kg-shape-mistral').click();
    await expect(t(w, 'kg-source')).toContainText('8 key/value heads');
    await expect(t(w, 'kg-flops-cache')).toHaveText('14.0 GFLOPs');
    await expect(t(w, 'kg-flops-nocache')).toHaveText('168 GFLOPs');
    await expect(t(w, 'kg-cache-bytes')).toHaveText('1.57 MB'); // 131,072 bytes per token, 12 tokens
    await t(w, 'kg-prompt').fill('1');
    await expect(t(w, 'kg-p')).toHaveText('1');
    await expect(w).toHaveAttribute('data-step', '8');
    await expect(t(w, 'kg-cache-entries')).toContainText('9 keys + 9 values');
  });

  test('long-text box: ratio equals the length', async ({ page }) => {
    const w = await open(page);
    await t(w, 'kg-long-1').click();
    await expect(t(w, 'kg-long-no')).toHaveText('3.87 TFLOPs');
    await expect(t(w, 'kg-long-with')).toHaveText('472 MFLOPs');
    await expect(t(w, 'kg-long-ratio')).toHaveText('8,192×');
    await expect(t(w, 'kg-long-cache')).toHaveText('302 MB');
    await t(w, 'kg-shape-mistral').click();
    await t(w, 'kg-long-2').click();
    await expect(t(w, 'kg-long-no')).toHaveText('1020 TFLOPs');
    await expect(t(w, 'kg-long-with')).toHaveText('31.1 GFLOPs');
    await expect(t(w, 'kg-long-cache')).toHaveText('4.29 GB');
    await expect(t(w, 'kg-long-ratio')).toHaveText('32,768×');
  });

  test('Lite Mode: Play shows the end and nothing animates', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
    const w = await open(page);
    await expect(t(w, 'kg-play')).toHaveText('Show the end');
    await t(w, 'kg-play').click();
    await expect(w).toHaveAttribute('data-step', '12');
  });

  test('Play steps forward and Pause stops it', async ({ page }) => {
    const w = await open(page);
    await t(w, 'kg-play').click();
    await expect(t(w, 'kg-play')).toHaveText('Pause');
    await expect.poll(async () => +((await w.getAttribute('data-step')) ?? '0')).toBeGreaterThan(1);
    await t(w, 'kg-play').click();
    const s = await w.getAttribute('data-step');
    await page.waitForTimeout(1200);
    await expect(w).toHaveAttribute('data-step', s!);
  });

  test('phone width: no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await open(page);
    await t(w, 'kg-slider').fill('12');
    await t(w, 'kg-shape-mistral').click();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over).toBeLessThanOrEqual(0);
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
  });
});

test.describe('P10.C2 measured timings widget', () => {
  test('shows the stored GPT-2 step times and moves with the slider', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.locator('[data-testid="km-root"]');
    await ready(w);
    await expect(t(w, 'km-k')).toHaveText('100');
    const a = await t(w, 'km-no').innerText();
    const b = await t(w, 'km-yes').innerText();
    expect(parseFloat(a)).toBeGreaterThan(parseFloat(b));
    await t(w, 'km-slider').fill('200');
    await expect(t(w, 'km-k')).toHaveText('200');
    const a2 = await t(w, 'km-no').innerText();
    expect(parseFloat(a2)).toBeGreaterThan(parseFloat(a));
    expect(errors).toEqual([]);
  });
});

test('P10.C2 Python cell prints equal outputs and the multiply counts', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 360, height: 800 });
  const errors = watchErrors(page);
  await page.goto(URL);
  const cell = page.locator('.runner').first();
  await ready(cell);
  // no code line may be wider than the editor on a phone with the CI font
  const clipped = await cell.locator('textarea').evaluate((ta: HTMLTextAreaElement) => ta.scrollWidth > ta.clientWidth);
  await cell.locator('.btn-primary').click();
  const out = cell.locator('.runner-out');
  await expect(out).toContainText('same outputs: True', { timeout: 90_000 });
  await expect(out).toContainText('same tokens: True');
  await expect(out).toContainText('no cache: 24720 multiplies');
  await expect(out).toContainText('cache: 3600 multiplies');
  await expect(out).toContainText('ratio: 6.9');
  expect(errors).toEqual([]);
  expect(clipped).toBe(false);
});

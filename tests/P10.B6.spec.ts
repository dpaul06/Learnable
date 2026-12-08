import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/pretraining/distributed-training/';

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
  const w = page.locator('[data-testid="dt-root"]');
  await ready(w);
  return w;
}
async function toEnd(w: Locator, steps: number) {
  for (let i = 0; i < steps; i++) await t(w, 'dt-next').click();
}

// Expected values come from the formulas of the lesson (python3): 7e9 parameters, 16 bytes each, 8 or 4 GPUs.
test.describe('P10.B6 GPU grid', () => {
  test('data parallel: memory and the all-reduce on 8 GPUs', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page);
    await expect(t(w, 'dt-mem-total')).toHaveText('98 GB'); // weights 14 + optimizer states 84, no gradients yet
    await t(w, 'dt-next').click();
    await expect(t(w, 'dt-mem-total')).toHaveText('112 GB');
    await t(w, 'dt-next').click();
    await expect(t(w, 'dt-comm-gb')).toHaveText('24.5 GB per GPU'); // 2 x 7/8 x 14
    await expect(t(w, 'dt-total-comm')).toHaveText('24.5 GB');
    await expect(t(w, 'dt-peak')).toHaveText('112 GB');
    await expect(t(w, 'dt-fits')).toContainText('Does not fit');
    expect(errors).toEqual([]);
  });

  test('ZeRO stages: highest memory per GPU on 8 GPUs and 4 GPUs', async ({ page }) => {
    const w = await open(page);
    const expected: Record<string, [string, string]> = {
      z1: ['38.5 GB', '36.75 GB'],
      z2: ['26.25 GB', '24.5 GB'],
      z3: ['14 GB', '36.75 GB'],
    };
    for (const id of ['z1', 'z2', 'z3']) {
      await t(w, `dt-strategy-${id}`).click();
      await expect(t(w, 'dt-peak')).toHaveText(expected[id][0]);
      await expect(t(w, 'dt-total-comm')).toHaveText(expected[id][1]);
    }
    await expect(t(w, 'dt-fits')).toContainText('Fits');
    await t(w, 'dt-n-4').click();
    await expect(t(w, 'dt-peak')).toHaveText('28 GB'); // 16 x 7 / 4
    await expect(t(w, 'dt-total-comm')).toHaveText('31.5 GB'); // 3 x 3/4 x 14
  });

  test('ZeRO-1 weights are out of date after the update and current after the all-gather', async ({ page }) => {
    const w = await open(page);
    await t(w, 'dt-strategy-z1').click();
    await toEnd(w, 3);
    await expect(w).toHaveAttribute('data-step', '3');
    await expect(w.locator('.slot.w.s4')).toHaveCount(8 * 7);
    await t(w, 'dt-next').click();
    await expect(w.locator('.slot.w.s4')).toHaveCount(0);
    await expect(w.locator('.slot.w.s2')).toHaveCount(8 * 7);
    await expect(t(w, 'dt-comm-gb')).toHaveText('12.25 GB per GPU');
    await t(w, 'dt-back').click();
    await expect(t(w, 'dt-mem-total')).toHaveText('38.5 GB'); // 14 + 14 + 10.5
  });

  test('ZeRO-3 notes the gathered layer and does not count it', async ({ page }) => {
    const w = await open(page);
    await t(w, 'dt-strategy-z3').click();
    await t(w, 'dt-next').click();
    await expect(t(w, 'dt-temp')).toContainText('0.44 GB');
    await expect(t(w, 'dt-mem-w')).toHaveText('1.75 GB');
  });

  test('tensor parallel communication on 4 GPUs', async ({ page }) => {
    const w = await open(page);
    await t(w, 'dt-n-4').click();
    await t(w, 'dt-strategy-tp').click();
    await t(w, 'dt-next').click();
    await expect(t(w, 'dt-comm-gb')).toHaveText('12.88 GB per GPU'); // 64 all-reduces of 134.2 MB, 1.5 times each
    await expect(t(w, 'dt-total-comm')).toHaveText('25.77 GB');
    await expect(t(w, 'dt-peak')).toHaveText('28 GB');
  });

  test('pipeline: idle share and stored micro-batches', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page);
    await t(w, 'dt-n-4').click();
    await t(w, 'dt-strategy-pp').click();
    const m = w.getByRole('slider', { name: /Micro-batches/ });
    await m.fill('16');
    await expect(t(w, 'dt-bubble')).toHaveText('15.8%');
    await expect(t(w, 'dt-bubble-sim')).toHaveText('15.8%');
    await expect(t(w, 'dt-stored')).toHaveText('16');
    await t(w, 'dt-sched-1f1b').click();
    await m.fill('16');
    await expect(t(w, 'dt-bubble-sim')).toHaveText('15.8%');
    await expect(t(w, 'dt-stored')).toHaveText('4');
    await m.fill('4');
    await expect(t(w, 'dt-bubble')).toHaveText('42.9%');
    await expect(t(w, 'dt-bubble-sim')).toHaveText('42.9%');
    await t(w, 'dt-next').click();
    await expect(w).toHaveAttribute('data-step', '1');
    await expect(t(w, 'dt-doing')).toContainText('GPU 0: forward of micro-batch 1');
    expect(errors).toEqual([]);
  });

  test('Lite Mode: Play jumps to the last step; buttons work by keyboard', async ({ page }) => {
    const w = await open(page);
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; });
    await expect(t(w, 'dt-play')).toHaveText('Show the last step');
    await t(w, 'dt-play').click();
    await expect(w).toHaveAttribute('data-step', '3');
    await t(w, 'dt-strategy-z2').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'dt-strategy-z2')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'dt-strategy-z2')).toBeFocused();
    await expect(w).toHaveAttribute('data-step', '0');
  });
});

import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/post-training-and-alignment/reward-models-and-rlhf/';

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

// Expected numbers: lesson-plans/P10.D2.md (nums.py, try.py in the lesson scratch folder).
test.describe('P10.D2 pipeline widget', () => {
  test('starts at SFT with one model in memory; PPO has four, two trained and two frozen', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.locator('[data-testid="rp-root"]');
    await ready(w);
    await expect(w).toHaveAttribute('data-step', '0');
    await expect(t(w, 'rp-count')).toContainText('in memory in this stage: 1.');
    await expect(t(w, 'rp-model-policy')).toHaveAttribute('data-state', 'train');
    await t(w, 'rp-step-4').click();
    await expect(w).toHaveAttribute('data-step', '4');
    await expect(t(w, 'rp-count')).toContainText('in memory in this stage: 4.');
    for (const [k, s] of [['policy', 'train'], ['ref', 'frozen'], ['rm', 'frozen'], ['value', 'train']]) {
      await expect(t(w, `rp-model-${k}`)).toHaveAttribute('data-state', s);
    }
    await expect(t(w, 'rp-paper')).toContainText('KL weight 0.02');
    expect(errors).toEqual([]);
  });

  test('the human comparison stage uses no model, and the last stage keeps one', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="rp-root"]');
    await ready(w);
    await t(w, 'rp-step-2').click();
    await expect(t(w, 'rp-count')).toContainText('in memory in this stage: 0.');
    await expect(t(w, 'rp-takes')).toContainText('K answers');
    await expect(t(w, 'rp-gives')).toContainText('K(K-1)/2');
    await t(w, 'rp-step-5').click();
    await expect(t(w, 'rp-count')).toContainText('in memory in this stage: 1.');
    await expect(t(w, 'rp-next')).toBeDisabled();
    await expect(t(w, 'rp-back')).toBeEnabled();
  });

  test('Back and Next, and the arrow keys, move through all six stages and keep focus', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="rp-root"]');
    await ready(w);
    const next = t(w, 'rp-next');
    await next.focus();
    for (let i = 1; i <= 5; i++) {
      await page.keyboard.press('Enter');
      await expect(w).toHaveAttribute('data-step', String(i));
    }
    await expect(next).toBeDisabled();
    await expect(t(w, 'rp-back')).toBeFocused();
    const b = t(w, 'rp-step-5');
    await b.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-step', '4');
    await expect(t(w, 'rp-step-4')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-step', '3');
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-step', '4');
    await expect(t(w, 'rp-step-4')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'rp-step-3')).toHaveAttribute('aria-pressed', 'false');
  });

  test('a step updates in under 300 ms', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="rp-root"]');
    await ready(w);
    const dt = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="rp-step-4"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    expect(dt).toBeLessThan(300);
  });
});

test.describe('P10.D2 memory widget', () => {
  test('7B for every model needs 252 GB, 4 GPUs; four rows', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.locator('[data-testid="rm-root"]');
    await ready(w);
    await expect(t(w, 'rm-gb-policy')).toHaveText('112 GB');
    await expect(t(w, 'rm-gb-ref')).toHaveText('14 GB');
    await expect(t(w, 'rm-gb-value')).toHaveText('112 GB');
    await expect(t(w, 'rm-gb-rm')).toHaveText('14 GB');
    await expect(t(w, 'rm-total')).toHaveText('252 GB');
    await expect(t(w, 'rm-gpus')).toHaveText('4');
    expect(errors).toEqual([]);
  });

  test('175B policy with 6B reward and value models: 3,258 GB; all 13B: 468 GB, 6 GPUs', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="rm-root"]');
    await ready(w);
    await t(w, 'rm-p-175').click();
    await t(w, 'rm-v-6').click();
    await expect(t(w, 'rm-total')).toHaveText('3,258 GB');
    await expect(t(w, 'rm-gpus')).toHaveText('41');
    await t(w, 'rm-p-13').click();
    await t(w, 'rm-v-13').click();
    await expect(t(w, 'rm-total')).toHaveText('468 GB');
    await expect(t(w, 'rm-gpus')).toHaveText('6');
    await expect(t(w, 'rm-p-13')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'rm-p-7')).toHaveAttribute('aria-pressed', 'false');
  });

  test('buttons keep focus and updates take under 300 ms', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="rm-root"]');
    await ready(w);
    const b = t(w, 'rm-p-70');
    await b.focus();
    await page.keyboard.press('Space');
    await expect(b).toBeFocused();
    await expect(t(w, 'rm-gb-policy')).toHaveText('1,120 GB');
    const dt = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="rm-v-70"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    expect(dt).toBeLessThan(300);
  });
});

test.describe('P10.D2 lesson text and cells', () => {
  test('the numbers of the text are on the page', async ({ page }) => {
    await page.goto(URL);
    const body = (await page.locator('main').innerText()).replace(/ /g, ' ');
    for (const s of ['33,207', '72.6', '2,304', '0.334', '0.313', '0.854', '1.65', '0.25', '27.8', '0.02', '3,640', '0.375', '0.508']) {
      expect(body, s).toContain(s);
    }
  });

  test('Cell 1 and Cell 2 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    const r1 = runners.nth(0);
    await ready(r1);
    await r1.getByRole('button', { name: /Run/ }).click();
    for (const e of ['A>B  1.00 0.313', 'B>C -0.30 0.854', 'mean loss 0.334', 'scores +7 0.334', 'in order: 5 of 6']) {
      await expect(r1.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
    const r2 = runners.nth(1);
    await ready(r2);
    await r2.getByRole('button', { name: /Run/ }).click();
    for (const e of ['2.0 3.5 1.65', '2.0 3.5 0.25', 'reward [-0.05 -0.2  -0.1   1.05]', 'return [0.7  0.75 0.95 1.05]']) {
      await expect(r2.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });
});

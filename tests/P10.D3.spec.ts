import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/post-training-and-alignment/direct-preference-optimization-and-friends/';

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

// Expected numbers: lesson-plans/P10.D3.md (toy.py, nums.py and the cells in the lesson scratch folder).
test.describe('P10.D3 derivation widget', () => {
  test('starts with one step; each tap reveals the next with its reason; the last step is the DPO loss', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.locator('[data-testid="dd-root"]');
    await ready(w);
    await expect(w).toHaveAttribute('data-shown', '1');
    await expect(t(w, 'dd-count')).toContainText('Showing 1 of 8');
    await expect(t(w, 'dd-step-2')).toHaveCount(0);
    await expect(t(w, 'dd-reveal')).toContainText('step 2 of 8');
    for (let i = 2; i <= 8; i++) {
      await t(w, 'dd-reveal').click();
      await expect(w).toHaveAttribute('data-shown', String(i));
      await expect(t(w, `dd-why-${i}`)).toBeVisible();
    }
    await expect(t(w, 'dd-reveal')).toHaveCount(0);
    await expect(t(w, 'dd-end')).toContainText('All 8 steps shown');
    await expect(t(w, 'dd-eq-8').locator('annotation')).toContainText('\\mathcal{L}_{\\text{DPO}}');
    await expect(t(w, 'dd-eq-7').locator('annotation')).not.toContainText('\\log Z');
    await expect(t(w, 'dd-eq-6').locator('.z')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('keyboard: Enter on the reveal button, focus stays on a usable control, hide and start again work', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="dd-root"]');
    await ready(w);
    await t(w, 'dd-reveal').focus();
    for (let i = 2; i <= 8; i++) await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-shown', '8');
    await expect(t(w, 'dd-hide')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-shown', '7');
    await expect(t(w, 'dd-reveal')).toBeVisible();
    await t(w, 'dd-all').click();
    await expect(w).toHaveAttribute('data-shown', '8');
    await expect(t(w, 'dd-all')).toBeDisabled();
    await t(w, 'dd-reset').click();
    await expect(w).toHaveAttribute('data-shown', '1');
    await expect(t(w, 'dd-reveal')).toBeFocused();
    await expect(t(w, 'dd-hide')).toBeDisabled();
  });

  test('with every step shown, no formula or reason is wider than its box', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="dd-root"]');
    await ready(w);
    await t(w, 'dd-all').click();
    const bad = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="dd-root"]') as HTMLElement;
      const out: string[] = [];
      for (const el of root.querySelectorAll<HTMLElement>('.eq, .step, .why, .head')) {
        if (el.scrollWidth > el.clientWidth + 1) out.push(`${el.className}: ${el.scrollWidth - el.clientWidth}px too wide`);
      }
      const box = root.getBoundingClientRect();
      for (const el of root.querySelectorAll<HTMLElement>('.step')) {
        if (el.getBoundingClientRect().right > box.right + 0.5) out.push('step outside widget');
      }
      return out;
    });
    expect(bad).toEqual([]);
  });

  test('a reveal updates in under 300 ms', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="dd-root"]');
    await ready(w);
    const dt = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="dd-reveal"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    expect(dt).toBeLessThan(300);
  });
});

test.describe('P10.D3 toy policy widget', () => {
  test('starts at the reference: loss ln 2, weight 0.5, probabilities 0.2, 0.3, 0.5', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.locator('[data-testid="dtp-root"]');
    await ready(w);
    await expect(t(w, 'dtp-loss')).toHaveText('0.693');
    await expect(t(w, 'dtp-weight')).toHaveText('0.500');
    await expect(t(w, 'dtp-p-chosen')).toHaveText('0.200');
    await expect(t(w, 'dtp-p-rejected')).toHaveText('0.300');
    await expect(t(w, 'dtp-p-rest')).toHaveText('0.500');
    await expect(t(w, 'dtp-gap')).toHaveText('0.00');
    await expect(t(w, 'dtp-target')).toHaveText('5.00');
    expect(errors).toEqual([]);
  });

  test('"Chosen up" and "Both go down" have the same loss and weight; the chosen answer falls in the second', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="dtp-root"]');
    await ready(w);
    await t(w, 'dtp-preset-updown').click();
    await expect(t(w, 'dtp-loss')).toHaveText('0.554');
    await expect(t(w, 'dtp-weight')).toHaveText('0.426');
    await expect(t(w, 'dtp-p-chosen')).toHaveText('0.501');
    await t(w, 'dtp-preset-bothfall').click();
    await expect(t(w, 'dtp-loss')).toHaveText('0.554');
    await expect(t(w, 'dtp-weight')).toHaveText('0.426');
    await expect(t(w, 'dtp-p-chosen')).toHaveText('0.127');
    await expect(t(w, 'dtp-p-rejected')).toHaveText('0.009');
    await expect(t(w, 'dtp-p-rest')).toHaveText('0.863');
    await expect(t(w, 'dtp-status')).toContainText('less likely than under the reference');
    await expect(t(w, 'dtp-preset-bothfall')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'dtp-preset-updown')).toHaveAttribute('aria-pressed', 'false');
  });

  test('beta 0.5 with both-fall shifts: loss 0.201, weight 0.182, rewards -0.227 and -1.727; margin 1.500', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="dtp-root"]');
    await ready(w);
    await t(w, 'dtp-preset-bothfall').click();
    await t(w, 'dtp-beta-0.5').click();
    await expect(w).toHaveAttribute('data-beta', '0.5');
    await expect(t(w, 'dtp-loss')).toHaveText('0.201');
    await expect(t(w, 'dtp-weight')).toHaveText('0.182');
    await expect(t(w, 'dtp-rw')).toHaveText('−0.227');
    await expect(t(w, 'dtp-rl')).toHaveText('−1.727');
    await expect(t(w, 'dtp-margin')).toHaveText('1.500');
    await expect(t(w, 'dtp-beta-0.5')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'dtp-beta-0.1')).toHaveAttribute('aria-pressed', 'false');
  });

  test('a gap of 5 at beta 0.1: IPO loss 0, DPO loss 0.474, weight 0.378 (sliders by keyboard)', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="dtp-root"]');
    await ready(w);
    const sliders = w.locator('input[type="range"]');
    await sliders.nth(0).focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight'); // +2
    await sliders.nth(1).focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft'); // -3
    await expect(w).toHaveAttribute('data-sw', '2');
    await expect(w).toHaveAttribute('data-sl', '-3');
    await expect(t(w, 'dtp-gap')).toHaveText('5.00');
    await expect(t(w, 'dtp-ipo')).toHaveText('0.000');
    await expect(t(w, 'dtp-loss')).toHaveText('0.474');
    await expect(t(w, 'dtp-weight')).toHaveText('0.378');
  });

  test('extreme settings show no NaN or infinity, and an update takes under 300 ms', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="dtp-root"]');
    await ready(w);
    const sliders = w.locator('input[type="range"]');
    await sliders.nth(0).focus();
    await page.keyboard.press('End');
    await sliders.nth(1).focus();
    await page.keyboard.press('Home');
    await t(w, 'dtp-beta-1').click();
    const text = await w.innerText();
    expect(text).not.toMatch(/NaN|Infinity|∞/);
    const dt = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="dtp-beta-0.05"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    expect(dt).toBeLessThan(300);
  });
});

test.describe('P10.D3 lesson text and cells', () => {
  test('the numbers of the text are on the page', async ({ page }) => {
    await page.goto(URL);
    const body = (await page.locator('main').innerText()).replace(/ /g, ' ');
    for (const s of ['0.300', '0.693', '0.259', '1.05', '0.554', '0.426', '0.127', '126 GB', '252 GB', '1.21', '0.401', '0.343', '1.122', '0.282', '1.125', '1.153']) {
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
    for (const e of ['a 1.0', 'b -1.1', 'reward, chosen 0.5', 'reward, rejected -0.55', 'reward, chosen 4.2', 'reward, rejected 3.15', 'margin 1.05', 'loss 0.3', 'weight 0.259', 'start loss 0.693', 'IPO gap 2.1', 'IPO target 1.0', 'IPO loss 1.21', 'beta 0.1: loss 0.576', 'beta 0.5: loss 0.252']) {
      await expect(r1.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
    await page.locator('details.go-deeper summary', { hasText: 'Worked numbers for KTO and ORPO' }).click();
    const r2 = runners.nth(1);
    await ready(r2);
    await r2.getByRole('button', { name: /Run/ }).click();
    for (const e of ['KTO loss, good 0.401', 'KTO loss, bad 0.343', 'log odds ratio 1.122', 'L_OR 0.282', 'L_SFT 1.125', 'lambda 0.1 1.153', 'lambda 1 1.407']) {
      await expect(r2.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });
});

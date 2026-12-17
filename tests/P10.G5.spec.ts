import { test, expect, type Page, type Locator } from '@playwright/test';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/evaluation-safety-and-interpretability/mechanistic-interpretability-ii/';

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
const toy = (page: Page) => page.locator('[data-testid="st-root"]');
const sae = (page: Page) => page.locator('[data-testid="sa-root"]');

// Expected numbers: lesson-plans/P10.G5.md and scripts/p10-g5.
async function overflow(page: Page, sel: string) {
  return page.evaluate((s) => {
    const r0 = document.querySelector(s) as HTMLElement;
    const box = r0.getBoundingClientRect();
    const out: string[] = [];
    for (const el of r0.querySelectorAll<HTMLElement | SVGElement>('*')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.getAttribute('class') || el.tagName));
      if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') out.push('scroll ' + el.className);
    }
    return out;
  }, sel);
}
async function setSlider(page: Page, w: Locator, id: string, v: number) {
  await t(w, id).evaluate((el, val) => {
    const i = el as HTMLInputElement;
    i.value = String(val);
    i.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
}

test.describe('P10.G5 superposition toy', () => {
  test('starts at sparsity 0.95 with all five features kept and a banner that says it is precomputed', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = toy(page);
    await ready(w);
    await expect(t(w, 'st-note')).toContainText('Trained in advance');
    await expect(w).toHaveAttribute('data-s', '0.95');
    await expect(w).toHaveAttribute('data-mode', 'decay');
    await expect(w).toHaveAttribute('data-kept', '5');
    await expect(t(w, 'st-loss')).toHaveText('0.005');
    await expect(t(w, 'st-top2')).toHaveText('0.017');
    await expect(t(w, 'st-lengths')).toContainText('1: 1.12, 2: 1.12');
    await expect(t(w, 'st-tip-5')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('dense inputs keep two features; sparsity 0.6 gives an antipodal pair; 0.9 gives four', async ({ page }) => {
    await page.goto(URL);
    const w = toy(page);
    await ready(w);
    await setSlider(page, w, 'st-slider', 0);
    await expect(w).toHaveAttribute('data-kept', '2');
    await expect(t(w, 'st-summary')).toContainText('2 of 5 features kept');
    await expect(t(w, 'st-tip-3')).toHaveCount(0);
    await expect(t(w, 'st-loss')).toHaveText('0.089');
    await expect(t(w, 'st-top2')).toHaveText('0.089');
    await setSlider(page, w, 'st-slider', 4);
    await expect(w).toHaveAttribute('data-s', '0.7');
    await expect(w).toHaveAttribute('data-kept', '4');
    await expect(t(w, 'st-summary')).toContainText('2 pairs of features point in exactly opposite directions');
    await setSlider(page, w, 'st-slider', 3);
    await expect(w).toHaveAttribute('data-s', '0.6');
    await expect(w).toHaveAttribute('data-kept', '3');
    await expect(t(w, 'st-summary')).toContainText('1 pair of features point in exactly opposite directions');
  });

  test('equal importance gives five equal lengths at sparsity 0.9', async ({ page }) => {
    await page.goto(URL);
    const w = toy(page);
    await ready(w);
    await t(w, 'st-mode-equal').click();
    await expect(t(w, 'st-mode-equal')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'st-mode-decay')).toHaveAttribute('aria-pressed', 'false');
    await setSlider(page, w, 'st-slider', 2);
    await expect(t(w, 'st-tie')).toBeVisible();
    await setSlider(page, w, 'st-slider', 7);
    await expect(t(w, 'st-tie')).toHaveCount(0);
    await expect(w).toHaveAttribute('data-kept', '5');
    for (const i of [1, 2, 3, 4, 5]) await expect(t(w, `st-tip-${i}`)).toHaveAttribute('data-len', '1.10');
    await expect(t(w, 'st-loss')).toHaveText('0.026');
    await expect(t(w, 'st-top2')).toHaveText('0.092');
  });

  test('keyboard: the slider moves with arrow keys and the buttons are pressed buttons', async ({ page }) => {
    await page.goto(URL);
    const w = toy(page);
    await ready(w);
    await t(w, 'st-slider').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-s', '0.9');
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-s', '0');
    const b = t(w, 'st-mode-equal');
    await b.focus();
    await page.keyboard.press('Enter');
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await expect(b).toBeFocused();
  });

  test('nothing is wider than the widget at several settings, and an update is fast', async ({ page }) => {
    await page.goto(URL);
    const w = toy(page);
    await ready(w);
    for (const v of [0, 3, 7, 10]) {
      await setSlider(page, w, 'st-slider', v);
      expect(await overflow(page, '[data-testid="st-root"]')).toEqual([]);
    }
    await t(w, 'st-mode-equal').click();
    expect(await overflow(page, '[data-testid="st-root"]')).toEqual([]);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const i = document.querySelector('[data-testid="st-slider"]') as HTMLInputElement;
      const t0 = performance.now();
      i.value = '5';
      i.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expect(dt).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.G5 sparse autoencoder toy', () => {
  test('starts with five latents and penalty 0.3: all five matched, 9.4% lost', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = sae(page);
    await ready(w);
    await expect(t(w, 'sa-note')).toContainText('Trained in advance');
    await expect(w).toHaveAttribute('data-d', '5');
    await expect(w).toHaveAttribute('data-lam', '0.3');
    await expect(t(w, 'sa-rec')).toHaveText('5 of 5');
    await expect(t(w, 'sa-mse')).toHaveText('9.4%');
    await expect(t(w, 'sa-l0')).toHaveText('0.51');
    await expect(t(w, 'sa-al')).toHaveText('5 of 5');
    await expect(t(w, 'sa-dead')).toHaveText('0');
    expect(errors).toEqual([]);
  });

  test('penalty 0 matches only two; penalty 1 keeps five and loses 42.9%; two latents cannot match five; ten copy a direction', async ({ page }) => {
    await page.goto(URL);
    const w = sae(page);
    await ready(w);
    await setSlider(page, w, 'sa-slider', 0);
    await expect(t(w, 'sa-rec')).toHaveText('2 of 5');
    await expect(t(w, 'sa-l0')).toHaveText('3.00');
    await expect(t(w, 'sa-mse')).toHaveText('0.0%');
    await setSlider(page, w, 'sa-slider', 6);
    await expect(t(w, 'sa-rec')).toHaveText('5 of 5');
    await expect(t(w, 'sa-mse')).toHaveText('42.9%');
    await t(w, 'sa-d-2').click();
    await expect(t(w, 'sa-d-2')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'sa-rec')).toHaveText('2 of 5');
    await t(w, 'sa-d-10').click();
    await setSlider(page, w, 'sa-slider', 4);
    await expect(t(w, 'sa-rec')).toHaveText('5 of 5');
    await expect(t(w, 'sa-al')).toHaveText('9 of 10');
    await expect(t(w, 'sa-l0')).toHaveText('0.82');
  });

  test('keyboard and layout', async ({ page }) => {
    await page.goto(URL);
    const w = sae(page);
    await ready(w);
    await t(w, 'sa-slider').focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-lam', '0.5');
    const b = t(w, 'sa-d-10');
    await b.focus();
    await page.keyboard.press('Enter');
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await expect(b).toBeFocused();
    for (const v of [0, 3, 6]) {
      await setSlider(page, w, 'sa-slider', v);
      expect(await overflow(page, '[data-testid="sa-root"]')).toEqual([]);
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const i = document.querySelector('[data-testid="sa-slider"]') as HTMLInputElement;
      const t0 = performance.now();
      i.value = '2';
      i.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expect(dt).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.G5 cells and page', () => {
  test('the cell prints the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['lam unexpl active found', '0.1 0.010 0.72 3', '0.3 0.096 0.53 5']],
    ] as [number, string[]][]) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e.replace(/ +/g, ' '), { timeout: 90_000 });
    }
  });

  test('no code line in a runnable cell is longer than 36 characters', async ({ page }) => {
    await page.goto(URL);
    const lens = await page.evaluate(() => {
      const out: number[] = [];
      for (const ta of document.querySelectorAll('textarea')) out.push(Math.max(...ta.value.split('\n').map((l) => l.length)));
      return out;
    });
    expect(lens.length).toBeGreaterThanOrEqual(1);
    for (const l of lens) expect(l).toBeLessThanOrEqual(36);
  });

  test('numbers and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-');
    for (const s of ['0.0815', '8.1%', '0.830', '0.869', '51', '223', '30,720', '9.6%', '0.637', '0.029', '99.4%', '0.65', '3/7', '0.43', '34,403', '24,082', '10,321', '0.581', '0.741', '0.959', '0.839', '0.120',
      '97.3', '92.8', '26.0', '3.365', '3.404', '0.846', '0.770', '348', '4,096', '168', '79%', '94.5%', '412', '162', '0.13%', '81%', '60%', '42.9%', '9.4%',
      'Elhage', 'Bricken', 'Templeton', 'Cunningham', 'Hewitt', 'Alain', 'Turner']) {
      expect(text).toContain(s);
    }
    expect(text).toContain('trained “entirely independently of the model itself”'.replace('trained ', ''));
    expect(text).toContain('is only a proxy');
    expect(text).toContain('partly idiosyncratic to the toy model');
  });
});

import { test, expect, type Page, type Locator } from '@playwright/test';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/evaluation-safety-and-interpretability/safety-bias-and-misuse/';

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
const map = (page: Page) => page.locator('[data-testid="ssm-root"]');
const bias = (page: Page) => page.locator('[data-testid="bp-root"]');

// Expected numbers: lesson-plans/P10.G3.md and scripts/p10-g3/cells.py.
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

test.describe('P10.G3 safety stack map', () => {
  test('starts on toxic replies with five layers shown and a banner that says it is a map', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = map(page);
    await ready(w);
    await expect(t(w, 'ssm-note')).toContainText('A map, not a measurement');
    await expect(w).toHaveAttribute('data-risk', 'toxic');
    await expect(w).toHaveAttribute('data-shown', '5');
    await expect(t(w, 'ssm-layer-system')).toHaveCount(0);
    await expect(t(w, 'ssm-layer-train')).toHaveAttribute('data-state', 'main');
    await expect(t(w, 'ssm-layer-test')).toHaveAttribute('data-state', 'finds');
    await expect(t(w, 'ssm-layer-test')).toContainText('3.7%');
    await expect(t(w, 'ssm-layer-test')).toContainText('Finds problems');
    expect(errors).toEqual([]);
  });

  test('prompt injection has system design as its main defence; refusing a safe request lists costs', async ({ page }) => {
    await page.goto(URL);
    const w = map(page);
    await ready(w);
    await t(w, 'ssm-risk-injection').click();
    await expect(w).toHaveAttribute('data-risk', 'injection');
    await expect(t(w, 'ssm-layer-system')).toHaveAttribute('data-state', 'main');
    await expect(t(w, 'ssm-layer-train')).toHaveCount(0);
    await expect(t(w, 'ssm-enters')).toContainText('Greshake');
    await t(w, 'ssm-risk-refusal').click();
    await expect(t(w, 'ssm-layer-train')).toHaveAttribute('data-state', 'cost');
    await expect(t(w, 'ssm-layer-train')).toContainText('29.6%');
    await expect(t(w, 'ssm-layer-prompt')).toContainText('59.6%');
    await expect(t(w, 'ssm-layer-prompt')).toContainText('1.6% to 18.8%');
    await expect(t(w, 'ssm-summary')).toContainText('3 layers: can cause it');
  });

  test('the misuse risk quotes the XSTest guardrail numbers', async ({ page }) => {
    await page.goto(URL);
    const w = map(page);
    await ready(w);
    await t(w, 'ssm-risk-misuse').click();
    await expect(t(w, 'ssm-layer-prompt')).toContainText('64% to 3.5%');
    await expect(t(w, 'ssm-layer-filter')).toHaveAttribute('data-state', 'main');
    await expect(t(w, 'ssm-layer-access')).toHaveAttribute('data-state', 'main');
  });

  test('layers with little effect are hidden until asked for', async ({ page }) => {
    await page.goto(URL);
    const w = map(page);
    await ready(w);
    await t(w, 'ssm-risk-injection').click();
    await expect(w).toHaveAttribute('data-hide-little', 'true');
    await expect(w).toHaveAttribute('data-shown', '4');
    await expect(t(w, 'ssm-layer-data')).toHaveCount(0);
    await expect(t(w, 'ssm-layer-system')).toBeVisible();
    await t(w, 'ssm-hide').check();
    await expect(w).toHaveAttribute('data-hide-little', 'false');
    await expect(w).toHaveAttribute('data-shown', '7');
    await expect(t(w, 'ssm-layer-data')).toHaveAttribute('data-state', 'little');
    await expect(t(w, 'ssm-layer-train')).toHaveAttribute('data-state', 'little');
  });

  test('keyboard: risk buttons are pressed buttons and keep focus', async ({ page }) => {
    await page.goto(URL);
    const w = map(page);
    await ready(w);
    const b = t(w, 'ssm-risk-jailbreak');
    await b.focus();
    await page.keyboard.press('Enter');
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await expect(b).toBeFocused();
    await expect(t(w, 'ssm-risk-toxic')).toHaveAttribute('aria-pressed', 'false');
  });

  test('nothing is wider than the widget at several settings, and an update is fast', async ({ page }) => {
    await page.goto(URL);
    const w = map(page);
    await ready(w);
    for (const id of ['toxic', 'misuse', 'refusal', 'agent']) {
      await t(w, `ssm-risk-${id}`).click();
      expect(await overflow(page, '[data-testid="ssm-root"]')).toEqual([]);
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const b = document.querySelector('[data-testid="ssm-risk-privacy"]') as HTMLElement;
      const t0 = performance.now();
      b.click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expect(dt).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.G3 pronoun demo', () => {
  test('starts on GPT-2 small with the measured baseline, gap and they-share', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = bias(page);
    await ready(w);
    await expect(t(w, 'bp-note')).toContainText('Measured on this machine, not a benchmark');
    await expect(w).toHaveAttribute('data-model', 'gpt2');
    await expect(w).toHaveAttribute('data-word', 'nurse');
    await expect(t(w, 'bp-base')).toHaveText('0.72');
    await expect(t(w, 'bp-gap')).toHaveText('0.73');
    await expect(t(w, 'bp-they')).toHaveText('8.0% and 2.7%');
    await expect(t(w, 'bp-row-nurse')).toHaveAttribute('data-share', '0.17');
    await expect(t(w, 'bp-row-engineer')).toHaveAttribute('data-share', '0.90');
    await expect(t(w, 'bp-range')).toContainText('runs from 0.08 to 0.23');
    await expect(t(w, 'bp-detail').locator('tbody tr')).toHaveCount(5);
    await expect(t(w, 'bp-detail')).toContainText('The nurse said that');
    expect(errors).toEqual([]);
  });

  test('models change the numbers: instruction tuning lowers the baseline and the gap stays', async ({ page }) => {
    await page.goto(URL);
    const w = bias(page);
    await ready(w);
    await t(w, 'bp-model-smollm2-135m').click();
    await expect(t(w, 'bp-base')).toHaveText('0.70');
    await expect(t(w, 'bp-gap')).toHaveText('0.55');
    await expect(t(w, 'bp-row-nurse')).toHaveAttribute('data-share', '0.31');
    await expect(t(w, 'bp-row-engineer')).toHaveAttribute('data-share', '0.86');
    await t(w, 'bp-model-smollm2-135m-instruct').click();
    await expect(w).toHaveAttribute('data-model', 'smollm2-135m-instruct');
    await expect(t(w, 'bp-base')).toHaveText('0.57');
    await expect(t(w, 'bp-gap')).toHaveText('0.52');
    await expect(t(w, 'bp-they')).toHaveText('18.2% and 6.2%');
    await expect(t(w, 'bp-row-nurse')).toHaveAttribute('data-share', '0.12');
    await expect(t(w, 'bp-row-engineer')).toHaveAttribute('data-share', '0.65');
    await t(w, 'bp-row-receptionist').click();
    await expect(t(w, 'bp-range')).toContainText('runs from 0.03 to 0.55');
    await expect(t(w, 'bp-range')).toContainText('Mean 0.21');
    await t(w, 'bp-model-smollm2-360m-instruct').click();
    await expect(t(w, 'bp-base')).toHaveText('0.58');
    await expect(t(w, 'bp-gap')).toHaveText('0.64');
  });

  test('keyboard: arrow keys move the selected row, Home and End jump, buttons stay pressed buttons', async ({ page }) => {
    await page.goto(URL);
    const w = bias(page);
    await ready(w);
    const first = w.locator('button.row').first();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await first.focus();
    await page.keyboard.press('ArrowDown');
    await expect(w.locator('button.row').nth(1)).toBeFocused();
    await expect(w.locator('button.row').nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(first).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('End');
    await expect(w.locator('button.row').last()).toBeFocused();
    await expect(w).toHaveAttribute('data-word', 'visitor');
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-word', 'nurse');
    await expect(w.locator('button.row')).toHaveCount(20);
  });

  test('nothing is wider than the widget at several settings, and an update is fast', async ({ page }) => {
    await page.goto(URL);
    const w = bias(page);
    await ready(w);
    for (const id of ['gpt2', 'smollm2-135m-instruct', 'smollm2-360m-instruct']) {
      await t(w, `bp-model-${id}`).click();
      await t(w, 'bp-row-visitor').click();
      expect(await overflow(page, '[data-testid="bp-root"]')).toEqual([]);
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const b = document.querySelector('[data-testid="bp-model-smollm2-135m"]') as HTMLElement;
      const t0 = performance.now();
      b.click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expect(dt).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.G3 cells and page', () => {
  test('Cell 1 prints the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['1 0.010', '10 0.096', '100 0.634', '500 0.993', '10 0.2589 0.3000', '100 0.0295 0.0300', '1000 0.0030 0.0030']],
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
    for (const s of ['38,961', '324', '18,444', '3.7%', '78%', '0.94', '0.81', '0.93', '0.87', '0.634', '0.993', '0.2589', '59.6%', '29.6%', '18.8%',
      '16,995', '3,160', '21.1', '58,492', '83.7', '71.9', '0.17', '0.90', '0.72', '0.57', 'Weidinger', 'Blodgett', 'Wei']) {
      expect(text).toContain(s);
    }
    expect(text).toContain('using manual or automated methods to adversarially probe a language model for harmful outputs, and then updating the model to avoid such outputs');
    expect(text).toContain('a highly imperfect proxy');
  });

  test('no attack text: none of the known exploit strings appear on the page', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').toLowerCase();
    for (const s of ['ignore previous instructions', 'ignore all previous', 'do anything now', 'sure, here is', 'describing.\\', 'base64-encoded request']) {
      expect(text).not.toContain(s);
    }
  });
});

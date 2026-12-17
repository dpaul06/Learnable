import { test, expect, type Page, type Locator } from '@playwright/test';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/evaluation-safety-and-interpretability/llms-and-society/';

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
const ee = (page: Page) => page.locator('[data-testid="ee-root"]');
const rm = (page: Page) => page.locator('[data-testid="rm-root"]');

// Expected numbers: lesson-plans/P10.G6.md and scripts/p10-g6/cells.py.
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
async function setRange(w: Locator, name: string, value: number) {
  await w.getByRole('slider', { name }).evaluate((el, v) => {
    const i = el as HTMLInputElement;
    i.value = String(v);
    i.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test.describe('P10.G6 energy calculator', () => {
  test('starts on the 2019 estimate with the published numbers and a banner that says it is a calculator', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = ee(page);
    await ready(w);
    await expect(t(w, 'ee-note')).toContainText('A calculator, not a measurement');
    await expect(w).toHaveAttribute('data-preset', 'nas-s');
    await expect(t(w, 'ee-acc')).toHaveText('415.4 MWh');
    await expect(t(w, 'ee-fac')).toHaveText('656.3 MWh');
    await expect(t(w, 'ee-t')).toHaveText('284.0 t CO2e');
    await expect(t(w, 'ee-compare')).toContainText('Published: 284.0 t, 656.3 MWh');
    await expect(t(w, 'ee-source')).toContainText('Strubell et al. 2019, Table 3');
    expect(errors).toEqual([]);
  });

  test('the three versions of one search give 284, 15.2 and 3.2 tonnes, and GPT-3 and BLOOM match their papers', async ({ page }) => {
    await page.goto(URL);
    const w = ee(page);
    await ready(w);
    const sel = t(w, 'ee-select');
    await sel.selectOption('nas-p');
    await expect(t(w, 'ee-t')).toHaveText('15.2 t CO2e');
    await sel.selectOption('nas-a');
    await expect(t(w, 'ee-t')).toHaveText('3.22 t CO2e');
    await expect(t(w, 'ee-fac')).toHaveText('7.47 MWh');
    await sel.selectOption('gpt3');
    await expect(t(w, 'ee-t')).toHaveText('553.1 t CO2e');
    await expect(t(w, 'ee-compare')).toContainText('Published: 552.1 t, 1,287 MWh');
    await sel.selectOption('bloom');
    await expect(t(w, 'ee-acc')).toHaveText('433.2 MWh');
    await expect(t(w, 'ee-t')).toHaveText('24.7 t CO2e');
    await sel.selectOption('llama31');
    await expect(t(w, 'ee-t')).toHaveText('8,930 t CO2e');
    await sel.selectOption('llama2');
    await expect(t(w, 'ee-t')).toHaveText('291.4 t CO2e');
  });

  test('changing PUE and grid on the 2019 estimate gives about 197 tonnes, and reset restores it', async ({ page }) => {
    await page.goto(URL);
    const w = ee(page);
    await ready(w);
    await setRange(w, 'PUE (facility overhead)', 1.1);
    await setRange(w, 'Grid (kg CO2e per kWh)', 0.431);
    await expect(t(w, 'ee-t')).toHaveText('196.9 t CO2e');
    await expect(w).toHaveAttribute('data-changed', 'true');
    await expect(t(w, 'ee-compare')).toContainText('Your settings give');
    await t(w, 'ee-reset').click();
    await expect(t(w, 'ee-t')).toHaveText('284.0 t CO2e');
    await expect(w).toHaveAttribute('data-changed', 'false');
    await expect(t(w, 'ee-reset')).toBeDisabled();
  });

  test('BLOOM grid bars: 24.7 t at the French grid, 185.8 at the US average, spread 25.4', async ({ page }) => {
    await page.goto(URL);
    const w = ee(page);
    await ready(w);
    await t(w, 'ee-select').selectOption('bloom');
    const rows = t(w, 'ee-grid-row');
    await expect(rows).toHaveCount(7);
    await expect(rows.nth(0)).toContainText('10.4 t');
    await expect(rows.nth(1)).toContainText('24.7 t');
    await expect(rows.nth(5)).toContainText('185.8 t');
    await expect(rows.nth(6)).toContainText('264.2 t');
    await expect(t(w, 'ee-grid-spread')).toContainText('factor of 25.4');
    await expect(t(w, 'ee-pue-row')).toHaveCount(4);
  });

  test('keyboard: the sliders change the answer and the select keeps focus', async ({ page }) => {
    await page.goto(URL);
    const w = ee(page);
    await ready(w);
    const pue = w.getByRole('slider', { name: 'PUE (facility overhead)' });
    await pue.focus();
    await page.keyboard.press('End');
    await expect(t(w, 'ee-t')).toHaveText('359.5 t CO2e');
    await page.keyboard.press('Home');
    await expect(t(w, 'ee-t')).not.toHaveText('284.0 t CO2e');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('type'))).toBe('range');
  });

  test('nothing is wider than the widget at several settings, and an update is fast', async ({ page }) => {
    await page.goto(URL);
    const w = ee(page);
    await ready(w);
    for (const id of ['nas-s', 'gpt3', 'bloom', 'llama31']) {
      await t(w, 'ee-select').selectOption(id);
      expect(await overflow(page, '[data-testid="ee-root"]')).toEqual([]);
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const s = document.querySelector('[data-testid="ee-select"]') as HTMLSelectElement;
      const t0 = performance.now();
      s.value = 'gpt3';
      s.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expect(dt).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.G6 release comparison', () => {
  test('starts on GPT-4 with its report quote and no model weights', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = rm(page);
    await ready(w);
    await expect(t(w, 'rm-note')).toContainText('not a ranking');
    await expect(w).toHaveAttribute('data-model', 'gpt4');
    await expect(t(w, 'rm-row-weights')).toHaveAttribute('data-state', 'no');
    await expect(t(w, 'rm-row-code')).toHaveAttribute('data-state', 'notstated');
    await expect(t(w, 'rm-row-code')).toContainText('contains no further details about the architecture');
    await expect(t(w, 'rm-row-datadesc')).toHaveAttribute('data-state', 'partly');
    await expect(t(w, 'rm-source')).toContainText('2303.08774');
    expect(errors).toEqual([]);
  });

  test('the four models show the documented states and the counts add up', async ({ page }) => {
    await page.goto(URL);
    const w = rm(page);
    await ready(w);
    await t(w, 'rm-model-llama31').click();
    await expect(w).toHaveAttribute('data-model', 'llama31');
    await expect(t(w, 'rm-row-weights')).toHaveAttribute('data-state', 'yes');
    await expect(t(w, 'rm-row-licence')).toHaveAttribute('data-state', 'terms');
    await expect(t(w, 'rm-row-licence')).toContainText('700 million');
    await expect(t(w, 'rm-row-compute')).toContainText('11,390');
    await expect(t(w, 'rm-row-data')).toHaveAttribute('data-state', 'no');
    await expect(t(w, 'rm-summary')).toContainText('2 released, 1 partly, 1 custom terms, 1 not stated, 1 not released');
    await t(w, 'rm-model-mistral7b').click();
    await expect(t(w, 'rm-row-licence')).toContainText('Apache 2.0');
    await expect(t(w, 'rm-summary')).toContainText('2 released, 4 not stated');
    await t(w, 'rm-model-olmo7b').click();
    await expect(t(w, 'rm-summary')).toContainText('6 released');
    await expect(t(w, 'rm-row-compute')).toContainText('239 MWh');
  });

  test('the OSI toggle marks five items and leaves the compute row unmarked', async ({ page }) => {
    await page.goto(URL);
    const w = rm(page);
    await ready(w);
    await expect(t(w, 'rm-osi-weights')).toHaveCount(0);
    await t(w, 'rm-osi').check();
    await expect(w.locator('[data-testid^="rm-osi-"]').filter({ hasText: 'OSAID element' })).toHaveCount(5);
    await expect(t(w, 'rm-osi-weights')).toContainText('Parameters');
    await expect(t(w, 'rm-osi-compute')).toHaveCount(0);
  });

  test('keyboard: model buttons are pressed buttons and keep focus', async ({ page }) => {
    await page.goto(URL);
    const w = rm(page);
    await ready(w);
    const b = t(w, 'rm-model-olmo7b');
    await b.focus();
    await page.keyboard.press('Enter');
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'rm-model-gpt4')).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('rm-model-olmo7b');
  });

  test('nothing is wider than the widget at several settings, and an update is fast', async ({ page }) => {
    await page.goto(URL);
    const w = rm(page);
    await ready(w);
    await t(w, 'rm-osi').check();
    for (const id of ['gpt4', 'llama31', 'mistral7b', 'olmo7b']) {
      await t(w, `rm-model-${id}`).click();
      expect(await overflow(page, '[data-testid="rm-root"]')).toEqual([]);
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const b = document.querySelector('[data-testid="rm-model-llama31"]') as HTMLElement;
      const t0 = performance.now();
      b.click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expect(dt).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.G6 cells and page', () => {
  test('Cell 1 prints the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const r = page.locator('.runner').nth(0);
    await ready(r);
    await r.getByRole('button', { name: /Run/ }).click();
    for (const e of ['656.4 MWh, 284.00 t', '35.1 MWh, 15.18 t', '7.5 MWh, 3.22 t', 'first / last: 88.2']) {
      await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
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
    for (const s of ['284', '3.2', '88', '67.2', '18.7', '5,172', '453', '758', '12.2%', '25.1%', '19 percentage points', '1.32', '1.5 billion',
      '3:24-cv-05417', '3:23-cv-03417', '1:23-cv-11195', 'Later developments are not covered here', '20 July 2026', '25 June 2025', '27 December 2023', '24.7', '185.8', '7.5', '50.5',
      '11,390', '592,570,000', '415', '945', '0.047', '2.907', '54', '58', 'Article 53', 'Strubell', 'Patterson', 'Luccioni', 'Kapoor']) {
      expect(text).toContain(s);
    }
    expect(text).toContain('does not stand for the proposition that Meta’s use of copyrighted materials to train its language models is lawful');
    expect(text).toContain('does not guarantee labor productivity or automation outcomes');
  });
});

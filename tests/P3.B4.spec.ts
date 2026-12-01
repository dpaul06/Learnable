import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/ml/classic-algorithms/bagging-and-random-forests/';

/** Scroll a widget into view and wait until its JavaScript has loaded (Astro removes `ssr` from the island). */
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

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="fw-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const pct = async (l: Locator) => parseFloat((await l.innerText()).replace('%', '')) / 100;
const slider = (w: Locator) => w.locator('input[type="range"]');

// Reference: scikit-learn 1.8 (BaggingClassifier and RandomForestClassifier, 100 trees, random_state=0) on the seeded
// crescent data. predict() of each fitted tree gives the votes; this does not use the thresholds exported to the widget.
type Check = { train: number; test: number; oob: number; oobCovered: number; one: number; grid?: number[] };
const REF = JSON.parse(readFileSync(`${process.cwd()}/tests/data/P3.B4-expected.json`, 'utf8')) as {
  grid: { nx: number; ny: number };
  modes: Record<'bag' | 'rf', { checks: Record<string, Check> }>;
};

test('P3.B4: forest accuracies and votes match scikit-learn for every mode and several B', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const mode of ['bag', 'rf'] as const) {
    await t(w, `fw-${mode}`).click();
    for (const [b, c] of Object.entries(REF.modes[mode].checks)) {
      await slider(w).fill(b);
      expect(await pct(t(w, 'fw-train')), `${mode} B=${b} train`).toBeCloseTo(c.train, 6);
      expect(await pct(t(w, 'fw-test')), `${mode} B=${b} test`).toBeCloseTo(c.test, 6);
      expect(await pct(t(w, 'fw-oob')), `${mode} B=${b} oob`).toBeCloseTo(c.oob, 3);   // shown with 2 decimals of a percent
      expect(await pct(t(w, 'fw-one')), `${mode} B=${b} first tree`).toBeCloseTo(c.one, 6);
      expect(parseInt(await t(w, 'fw-cov').innerText(), 10)).toBe(c.oobCovered);
      if (c.grid) {
        const votes = (await w.getAttribute('data-votes'))!.split(',').map(Number);
        expect(votes.length).toBe(REF.grid.nx * REF.grid.ny);
        expect(votes, `${mode} B=${b} grid`).toEqual(c.grid);
      }
    }
  }
  expect(errors).toEqual([]);
});

test('P3.B4: the numbers the lesson quotes appear in the widget', async ({ page }) => {
  const w = await open(page);
  await slider(w).fill('1');
  await expect(t(w, 'fw-train')).toHaveText('96%');
  await expect(t(w, 'fw-test')).toHaveText('86.25%');
  await expect(t(w, 'fw-cov')).toHaveText('36');
  await slider(w).fill('100');
  await expect(t(w, 'fw-train')).toHaveText('100%');
  await expect(t(w, 'fw-test')).toHaveText('89.5%');
  await expect(t(w, 'fw-oob')).toHaveText('87%');
  await t(w, 'fw-rf').click();
  await expect(t(w, 'fw-test')).toHaveText('90.25%');
  await expect(t(w, 'fw-oob')).toHaveText('88%');
  await slider(w).fill('1');
  await expect(t(w, 'fw-one')).toHaveText('81.5%');
});

test('P3.B4: the slider works by keyboard and the test-point toggle adds points', async ({ page }) => {
  const w = await open(page);
  const s = slider(w);
  await s.focus();
  await page.keyboard.press('Home');
  await expect(s).toHaveValue('1');
  await page.keyboard.press('ArrowRight');
  await expect(s).toHaveValue('2');
  await page.keyboard.press('End');
  await expect(s).toHaveValue('100');
  const marks = w.locator('svg circle, svg polygon');
  const before = await marks.count();
  await t(w, 'fw-showtest').check();
  expect(await marks.count()).toBe(before + 400);
  await t(w, 'fw-showtest').uncheck();
  expect(await marks.count()).toBe(before);
});

test('P3.B4: the widget fits the screen and each update is quick', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  expect(await w.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  const ms = await page.evaluate(async () => {
    const r = document.querySelector('[data-testid="fw-root"] input[type="range"]') as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const t0 = performance.now();
    const steps = [10, 100, 40, 100, 1, 100];
    for (const b of steps) {
      set.call(r, String(b));
      r.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((res) => requestAnimationFrame(() => res(null)));
    }
    return (performance.now() - t0) / steps.length;
  });
  expect(ms).toBeLessThan(300);
  expect(errors).toEqual([]);
});

test('P3.B4: the lesson page shows the key numbers', async ({ page }) => {
  await page.goto(URL);
  const main = page.locator('main');
  for (const s of ['68.3%', '97.9%', '36.8%', '63.2%', '0.632', '0.41']) await expect(main).toContainText(s);
  await expect(main).toContainText('0.04');
  await expect(main).toContainText('0.10');
});

test('P3.B4 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const o0 = runners.nth(0).locator('.runner-out');
  await expect(o0).toContainText('sample of 5: E D C B B | left out: A', { timeout: 90_000 });
  await expect(o0).toContainText('n=100: 0.635');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const o1 = runners.nth(1).locator('.runner-out');
  await expect(o1).toContainText('16 0.0018 0.0467', { timeout: 120_000 });
  await expect(o1).toContainText('-> [0.98 2.   2.  ]');
});

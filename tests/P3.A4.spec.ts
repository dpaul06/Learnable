import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/ml/core-concepts/train-validation-and-test-sets/';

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

async function widget(page: Page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.kfold');
  await ready(w);
  return w;
}
const t = (page: Page, id: string) => page.getByTestId(id);
async function setRange(page: Page, label: string | RegExp, v: number) {
  await page.getByLabel(label).fill(String(v));
}

test.describe('P3.A4 Train, validation and test sets', () => {
  test('P3.A4 the lesson page loads with its sections, quiz and no sideways overflow', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Train, validation and test sets');
    for (const h of ['Why the training error is too good', 'One data set, three jobs', 'The three roles', 'How to cut the data',
      'When a random cut is wrong', 'Keep the test set clean', 'K-fold cross-validation', 'Fit every preprocessing step on the training side',
      'Small data, noisy scores', 'Try it', 'Check yourself', 'Exercises']) {
      await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    expect(await page.locator('.quiz, [data-quiz]').count()).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('P3.A4 the numbers the text quotes are on the page, and earlier promises are kept', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const body = await page.locator('main').innerText();
    for (const w of ['0.052', '0.109', '0.106', '0.082', '146 of 200', '114 of 200', '147 of 200', '0.82', '0.46', '1047', '262', '109',
      '28.25', '27.0', 'one standard error rule', 'GroupKFold', 'TimeSeriesSplit', 'stratified', 'P1.G3', 'P3.A11', 'P4.23', 'P4.22']) {
      expect(body).toContain(w);
    }
  });

  test('P3.A4 widget: default k = 5 shuffled gives the numbers quoted in the lesson', async ({ page }) => {
    const errors = watchErrors(page);
    await widget(page);
    await expect(t(page, 'kf-list')).toHaveText('0.75, 0.75, 0.88, 1, 0.75');
    await expect(t(page, 'kf-mean')).toHaveText('0.825');
    await expect(t(page, 'kf-sd')).toHaveText('0.112');
    await expect(t(page, 'kf-rare')).toHaveText('3, 2, 2, 1, 4');
    expect(await page.locator('[data-testid^="kf-row-"]').count()).toBe(5);
    expect(errors).toEqual([]);
  });

  test('P3.A4 widget: stratifying evens out the rare class; seeds move the spread', async ({ page }) => {
    await widget(page);
    await t(page, 'kf-stratify').check();
    await expect(t(page, 'kf-rare')).toHaveText('2, 2, 2, 3, 3');
    await t(page, 'kf-stratify').uncheck();
    await setRange(page, /Seed/, 2);
    await expect(t(page, 'kf-sd')).toHaveText('0.259');
    await setRange(page, /Seed/, 5);
    await expect(t(page, 'kf-sd')).toHaveText('0.068');
  });

  test('P3.A4 widget: without shuffling, k = 2 has a fold that never sees the rare class', async ({ page }) => {
    await widget(page);
    await setRange(page, 'Number of folds k', 2);
    await t(page, 'kf-shuffle').uncheck();
    await expect(t(page, 'kf-list')).toHaveText('0.85, 0.4');
    await expect(t(page, 'kf-mean')).toHaveText('0.625');
    await expect(t(page, 'kf-sd')).toHaveText('0.318');
    await expect(t(page, 'kf-status')).toContainText('can only guess');
    await t(page, 'kf-stratify').check();
    await expect(t(page, 'kf-list')).toHaveText('0.8, 0.8');
  });

  test('P3.A4 widget: k runs from 2 to 10 and the fold sizes differ by at most one', async ({ page }) => {
    await widget(page);
    for (const k of [2, 3, 7, 10]) {
      await setRange(page, 'Number of folds k', k);
      expect(await page.locator('[data-testid^="kf-row-"]').count()).toBe(k);
      const sizes = (await page.getByTestId('kf-readouts').innerText()).match(/fold sizes: ([\d, ]+)/)![1].split(',').map((s) => +s.trim());
      expect(sizes.length).toBe(k);
      expect(sizes.reduce((a, b) => a + b, 0)).toBe(40);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      const text = await page.locator('.kfold').innerText();
      expect(text).not.toMatch(/NaN|Infinity|∞/);
    }
  });

  test('P3.A4 widget: Step reveals one round at a time and Show all rounds restores the table', async ({ page }) => {
    await widget(page);
    await t(page, 'kf-step').click();
    await expect(page.locator('.kfold')).toHaveAttribute('data-step', '1');
    await expect(t(page, 'kf-score-1')).toHaveText('0.75');
    await expect(t(page, 'kf-score-3')).toHaveText('');
    await expect(t(page, 'kf-list')).toHaveText('0.75');
    await t(page, 'kf-step').click();
    await expect(t(page, 'kf-list')).toHaveText('0.75, 0.75');
    await t(page, 'kf-all').click();
    await expect(page.locator('.kfold')).toHaveAttribute('data-step', '0');
    await expect(t(page, 'kf-list')).toHaveText('0.75, 0.75, 0.88, 1, 0.75');
  });

  test('P3.A4 widget: Play runs through the rounds and stops with every score shown', async ({ page }) => {
    await widget(page);
    await setRange(page, 'Number of folds k', 2);
    await t(page, 'kf-play').click();
    await expect(page.locator('.kfold')).toHaveAttribute('data-playing', 'true');
    await expect(page.locator('.kfold')).toHaveAttribute('data-playing', 'false', { timeout: 8000 });
    await expect(page.locator('.kfold')).toHaveAttribute('data-step', '0');
    await expect(t(page, 'kf-list')).toHaveText('0.75, 0.9');
  });

  test('P3.A4 widget: keyboard operation of the sliders and buttons', async ({ page }) => {
    await widget(page);
    const slider = page.getByLabel('Number of folds k');
    await slider.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.kfold')).toHaveAttribute('data-k', '4');
    await t(page, 'kf-step').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.kfold')).toHaveAttribute('data-step', '1');
  });

  test('P3.A4 widget: nothing is wider than its box and the scores do not overlap the blocks', async ({ page }) => {
    await widget(page);
    for (const k of [2, 5, 10]) {
      await setRange(page, 'Number of folds k', k);
      const geo = await page.evaluate(() => {
        const box = document.querySelector('.kfold')!.getBoundingClientRect();
        const rows = [...document.querySelectorAll('[data-testid^="kf-row-"]')];
        let overlap = 0;
        for (const r of rows) {
          const score = r.querySelector('.score')!.getBoundingClientRect();
          const cells = [...r.querySelectorAll('.cell')].map((c) => c.getBoundingClientRect());
          const maxRight = Math.max(...cells.map((c) => c.right));
          if (score.left < maxRight + 1) overlap++;
          if (score.right > box.right + 1) overlap++;
        }
        const svg = document.querySelector('[data-testid="kf-chart"]')!.getBoundingClientRect();
        return { overlap, svgRight: svg.right, boxRight: box.right, scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      expect(geo.overlap).toBe(0);
      expect(geo.svgRight).toBeLessThanOrEqual(geo.boxRight + 1);
      expect(geo.scroll).toBeLessThanOrEqual(0);
    }
  });

  test('P3.A4 widget: Lite Mode shows every round at once and has no Play button', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
    await widget(page);
    await expect(page.locator('.kfold')).toHaveAttribute('data-lite', 'true');
    await expect(t(page, 'kf-play')).toHaveCount(0);
    await expect(t(page, 'kf-lite-note')).toBeVisible();
    await expect(t(page, 'kf-list')).toHaveText('0.75, 0.75, 0.88, 1, 0.75');
    for (let r = 1; r <= 5; r++) await expect(t(page, `kf-score-${r}`)).not.toHaveText('');
  });

  test('P3.A4 widget updates quickly', async ({ page }) => {
    await widget(page);
    const ms = await page.evaluate(async () => {
      const el = document.querySelector('.kfold input[type=range]') as HTMLInputElement;
      const t0 = performance.now();
      for (const v of [10, 3, 8, 2, 6]) {
        el.value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
      return (performance.now() - t0) / 5;
    });
    expect(ms).toBeLessThan(100);
  });
});

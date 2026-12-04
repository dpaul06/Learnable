import { test, expect, type Page, type Locator } from '@playwright/test';
import { allSteps, encoderSteps, decoderSteps, counter } from '../src/widgets/transformers/encdecFns';

const URL = '/transformers/encoder-decoder-and-cross-attention/';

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
  const w = page.locator('[data-testid="ed-root"]');
  await ready(w);
  return w;
}

test('P7.9: the steps and shapes of the widget', () => {
  expect(encoderSteps().length).toBe(5);
  expect(allSteps('train', 1).length).toBe(12);
  expect(allSteps('gen', 2).length).toBe(12);
  const tr = decoderSteps('train', 1);
  expect(tr[0].shape).toBe('(3,) integer ids');
  expect(tr[2].grid).toMatchObject({ rows: 3, cols: 3, kind: 'causal' });
  expect(tr[3].grid).toMatchObject({ rows: 3, cols: 4, kind: 'full' });
  expect(tr[3].shape).toContain('weights (8, 3, 4)');
  expect(tr[5].shape).toBe('(3, 37,000)');
  const g1 = decoderSteps('gen', 1);
  expect(g1[2].grid).toMatchObject({ rows: 1, cols: 1 });
  expect(g1[3].grid).toMatchObject({ rows: 1, cols: 4 });
  expect(counter('gen', 2)).toContain('decoder passes so far: 2 of 3');
  expect(counter('train', 1)).toContain('Encoder passes: 1');
});

test('P7.9: widget steps, modes and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-mode', 'train');
  await expect(w.locator('[data-testid^="ed-step-"]')).toHaveCount(12);
  await expect(t(w, 'ed-round-1')).toHaveCount(0);

  await t(w, 'ed-step-8').click();
  await expect(t(w, 'ed-note')).toContainText('rectangular');
  await expect(t(w, 'ed-shape')).toContainText('weights (8, 3, 4)');
  await expect(t(w, 'ed-grid')).toHaveAttribute('data-cols', '4');
  await expect(t(w, 'ed-box-dcross')).toHaveAttribute('data-state', 'now');
  await expect(t(w, 'ed-box-mem')).toHaveAttribute('data-state', 'also');
  await expect(w.locator('.ed-cell.blocked')).toHaveCount(0);

  await t(w, 'ed-back').click();
  await expect(t(w, 'ed-grid')).toHaveAttribute('data-rows', '3');
  await expect(w.locator('.ed-cell.blocked')).toHaveCount(3);

  await t(w, 'ed-gen').click();
  await expect(t(w, 'ed-gen')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'ed-train')).toHaveAttribute('aria-pressed', 'false');
  await expect(w).toHaveAttribute('data-step', '0');
  await t(w, 'ed-round-1').click();
  await t(w, 'ed-step-8').click();
  await expect(t(w, 'ed-shape')).toContainText('weights (8, 1, 4)');
  await expect(t(w, 'ed-count')).toContainText('1 of 3');
  await t(w, 'ed-round-3').click();
  await expect(t(w, 'ed-shape')).toContainText('weights (8, 3, 4)');
  await expect(t(w, 'ed-count')).toContainText('Encoder passes: 1');
  await t(w, 'ed-step-11').click();
  await expect(t(w, 'ed-note')).toContainText('generation stops');

  await t(w, 'ed-step-2').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-step', '3');
  await expect(t(w, 'ed-step-3')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-step', '0');
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-step', '11');
  await t(w, 'ed-next').click({ force: true });
  await expect(w).toHaveAttribute('data-step', '11');
  expect(errors).toEqual([]);
});

test('P7.9: Play steps on and Pause stops; Lite Mode jumps to the last step', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ed-play').click();
  await expect(t(w, 'ed-play')).toContainText('Pause');
  await t(w, 'ed-play').click();
  await expect(t(w, 'ed-play')).toContainText('Play');
  const step = Number(await w.getAttribute('data-step'));
  await page.waitForTimeout(2000);
  expect(Number(await w.getAttribute('data-step'))).toBe(step);
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  await page.goto(URL);
  const w2 = page.locator('[data-testid="ed-root"]');
  await ready(w2);
  await expect(t(w2, 'ed-play')).toContainText('Show last step');
  await t(w2, 'ed-play').click();
  await expect(w2).toHaveAttribute('data-step', '11');
});

test('P7.9: widget fits 360 px, no NaN, dark mode, update time, stacked', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  await t(w, 'ed-step-8').click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
  // the two columns are stacked on a phone
  const e = (await t(w, 'ed-col-enc').boundingBox())!;
  const d = (await t(w, 'ed-col-dec').boundingBox())!;
  expect(d.y).toBeGreaterThan(e.y + e.height - 1);
  // boxes do not overlap each other and stay inside the widget
  const boxes = w.locator('.ed-box');
  const n = await boxes.count();
  let prevBottom = -Infinity;
  for (let i = 0; i < n; i++) {
    const b = (await boxes.nth(i).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(box!.x - 1);
    expect(b.x + b.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
    if (i === 5) prevBottom = -Infinity;
    expect(b.y).toBeGreaterThanOrEqual(prevBottom - 0.5);
    prevBottom = b.y + b.height;
  }
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const color = await t(w, 'ed-box-dcross').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(color).not.toBe('rgba(0, 0, 0, 0)');
  const ms = await page.evaluate(async () => {
    const b = document.querySelector('[data-testid="ed-back"]') as HTMLElement;
    const t0 = performance.now();
    b.click();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(300);
});

test('P7.9: side by side on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const w = await open(page);
  const e = (await t(w, 'ed-col-enc').boundingBox())!;
  const d = (await t(w, 'ed-col-dec').boundingBox())!;
  expect(d.x).toBeGreaterThan(e.x + e.width - 1);
});

test('P7.9: the lesson text quotes the numbers', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, '');
  for (const s of ['63,082,496', '4,204,032', '3,152,384', '18,944,000', '44,140,544', '214,245,376', '37,888,000', '1,050,624', '0.831', '0.597', '27.3', '28.4', '41.8']) expect(body).toContain(s);
});

test('P7.9: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const o0 = runners.nth(0).locator('.runner-out');
  await expect(o0).toContainText('same as 3 real tokens: True True', { timeout: 90_000 });
  await expect(o0).toContainText('0.142 0.003 0.024 0.831');
  await expect(o0).toContainText('0.84  0.017 0.143');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const o1 = runners.nth(1).locator('.runner-out');
  await expect(o1).toContainText('row 1 alone == row 1 of pass: True', { timeout: 90_000 });
  await expect(o1).toContainText('row 2 after changing token 2: False');
  await ready(runners.nth(2));
  await runners.nth(2).getByRole('button', { name: /Run/ }).click();
  const o2 = runners.nth(2).locator('.runner-out');
  await expect(o2).toContainText('63,082,496', { timeout: 90_000 });
  await expect(o2).toContainText('214,245,376');
  await expect(o2).toContainText('100,970,496');
});

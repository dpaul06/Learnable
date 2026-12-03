import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { MODEL, predict, blockCounts, bitsFromCounts, setBlock, paintLine, BITMAP } from '../src/widgets/neural-networks/mlpDigitsFns';

const URL = '/neural-networks/build-an-mlp-from-scratch-numpy/';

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
const exp = JSON.parse(readFileSync('tests/data/P4.10-expected.json', 'utf8')) as { images: number[][]; probs: number[][] };

test('P4.10: the widget logic equals NumPy for the ten presets and six more test images', () => {
  expect(exp.images.length).toBe(16);
  exp.images.forEach((img, k) => {
    const p = predict(img);
    expect(p.length).toBe(10);
    p.forEach((v, j) => expect(Math.abs(v - exp.probs[k][j])).toBeLessThan(1e-7));
  });
  // The ten presets are the first test image of each digit 0 to 9. The network gets nine right; its answer for the 4 is a 7.
  MODEL.presets.forEach((pr, k) => {
    expect(pr.digit).toBe(k);
    const p = predict(pr.pixels);
    expect(p.indexOf(Math.max(...p))).toBe(k === 4 ? 7 : k);
  });
});

test('P4.10: counts survive the bitmap round trip, painting adds ink, and the stored results are consistent', () => {
  for (const pr of MODEL.presets) expect(blockCounts(bitsFromCounts(pr.pixels))).toEqual(pr.pixels);
  let bits = new Uint8Array(BITMAP * BITMAP);
  bits = setBlock(bits, 2, 3, true);
  expect(blockCounts(bits)[2 * 8 + 3]).toBe(16);
  expect(blockCounts(bits).reduce((a, b) => a + b, 0)).toBe(16);
  expect(blockCounts(setBlock(bits, 2, 3, false)).reduce((a, b) => a + b, 0)).toBe(0);
  const line = paintLine(new Uint8Array(BITMAP * BITMAP), 5, 5, 25, 5);
  expect(line.reduce((a, b) => a + b, 0)).toBeGreaterThan(20);
  const diag = MODEL.confusion.reduce((a, row, i) => a + row[i], 0);
  const total = MODEL.confusion.flat().reduce((a, b) => a + b, 0);
  expect(total).toBe(MODEL.split.test);
  expect(diag).toBe(MODEL.testCorrect);
  expect(MODEL.testCorrect).toBe(264);
  expect(MODEL.history.length).toBe(30);
  expect(MODEL.W1.length * MODEL.W1[0].length + MODEL.b1.length + MODEL.W2.length * MODEL.W2[0].length + MODEL.b2.length).toBe(2410);
});

test('P4.10: the pad shows NumPy probabilities for presets, and for any loaded image', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="dp-widget"]');
  await ready(w);
  const probs = async () => (await w.getAttribute('data-probs'))!.split(',').map(Number);
  for (let k = 0; k < 10; k++) {
    await w.getByTestId(`dp-preset-${k}`).click();
    const p = await probs();
    p.forEach((v, j) => expect(Math.abs(v - exp.probs[k][j])).toBeLessThan(1e-6));
    const want = k === 4 ? 7 : k;
    await expect(w).toHaveAttribute('data-top', String(want));
    await expect(w.getByTestId('dp-verdict')).toContainText(`Best guess: ${want}`);
  }
  for (let k = 10; k < 16; k++) {
    await w.evaluate((el, img) => el.dispatchEvent(new CustomEvent('dp-load', { detail: img })), exp.images[k]);
    await expect(w).toHaveAttribute('data-counts', exp.images[k].join(','));
    const p = await probs();
    p.forEach((v, j) => expect(Math.abs(v - exp.probs[k][j])).toBeLessThan(1e-6));
  }
  expect(errors).toEqual([]);
});

test('P4.10: drawing with the pointer adds ink, Clear removes it, and the keyboard can fill a block', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="dp-widget"]');
  await ready(w);
  await expect(w.getByTestId('dp-verdict')).toContainText('Nothing drawn');
  const pad = w.getByTestId('dp-pad');
  await pad.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const box = (await pad.boundingBox())!;
  const x = box.x + box.width * 0.5, y0 = box.y + box.height * 0.15, y1 = box.y + box.height * 0.85;
  if (test.info().project.name === 'phone') {
    // A real touch drag, through the browser's input pipeline.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / 8 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(x, y0);
    await page.mouse.down();
    await page.mouse.move(x, y1, { steps: 8 });
    await page.mouse.up();
  }
  await expect.poll(async () => Number(await w.getAttribute('data-ink'))).toBeGreaterThan(30);
  await expect(w.getByTestId('dp-verdict')).toContainText('Best guess');
  await w.getByTestId('dp-clear').click();
  await expect(w).toHaveAttribute('data-ink', '0');
  // Keyboard: the cursor starts at row 3, column 3; one step right and Space fills block (3, 4).
  await pad.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  const counts = (await w.getAttribute('data-counts'))!.split(',').map(Number);
  expect(counts[3 * 8 + 4]).toBe(16);
  expect(counts.reduce((a, b) => a + b, 0)).toBe(16);
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-ink', '0');
  expect(errors).toEqual([]);
});

test('P4.10: the pad and the bars fit the screen, and the bar labels do not overlap', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('[data-testid="dp-widget"]');
  await ready(w);
  await w.getByTestId('dp-preset-8').click();
  const r = await w.evaluate((el) => {
    const W = el.getBoundingClientRect();
    const bars = [...el.querySelectorAll('.bar')].map((b) => [...b.children].map((c) => c.getBoundingClientRect()));
    let overlap = 0;
    for (const row of bars) for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) {
      const a = row[i], b = row[j];
      if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) overlap++;
    }
    const rows = [...el.querySelectorAll('.bar')].map((b) => b.getBoundingClientRect());
    let stacked = 0;
    for (let i = 1; i < rows.length; i++) if (rows[i].top < rows[i - 1].bottom - 0.5) stacked++;
    return { overflow: el.scrollWidth - el.clientWidth, right: W.right, vw: document.documentElement.clientWidth, overlap, stacked };
  });
  expect(r.overflow).toBeLessThanOrEqual(1);
  expect(r.right).toBeLessThanOrEqual(r.vw + 1);
  expect(r.overlap).toBe(0);
  expect(r.stacked).toBe(0);
  const pad = (await w.getByTestId('dp-pad').boundingBox())!;
  expect(pad.width).toBeGreaterThan(160);
});

test('P4.10: the learning curves widget reads the stored history', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="lc-widget"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-epoch', '30');
  await expect(w.getByTestId('lc-read')).toContainText('0.013');
  await expect(w.getByTestId('lc-read')).toContainText('0.067');
  await w.getByTestId('lc-acc').click();
  await expect(w.getByTestId('lc-read')).toContainText('99.8%');
  await expect(w.getByTestId('lc-read')).toContainText('97.4%');
  await w.getByRole('slider').fill('1');
  await expect(w).toHaveAttribute('data-epoch', '1');
  await expect(w.getByTestId('lc-read')).toContainText('77.0%');
  expect(errors).toEqual([]);
});

test('P4.10: the code cells show their outputs in advance, nothing downloads before Run, and the page fits the screen', async ({ page }) => {
  const errors = watchErrors(page);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(URL, { waitUntil: 'networkidle' });
  const runners = page.locator('[data-testid="mlp-runner"]');
  expect(await runners.count()).toBe(8);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
  });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(requests.some((u) => /cdn\.jsdelivr|pyodide\.js|pyodide\.asm/.test(u))).toBe(false);
  expect(requests.some((u) => /digits-8x8/.test(u))).toBe(false);
  await expect(runners.first().locator('.runner-note')).toContainText('about 9 MB');
  await expect(runners.first()).toContainText('images: (1797, 64)');
  await expect(runners.nth(4)).toContainText('largest difference');
  expect(errors).toEqual([]);
});

test('P4.10: the data file is served, 1,797 lines of a digit and 64 pixel characters', async ({ request }) => {
  const r = await request.get('/data/digits-8x8.txt');
  expect(r.ok()).toBeTruthy();
  const lines = (await r.text()).trim().split('\n');
  expect(lines.length).toBe(1797);
  expect(lines.every((l) => /^[0-9][0-9a-g]{64}$/.test(l))).toBe(true);
});

test('P4.10: the cells share one namespace, so Step 2 sees what Step 1 defined', async ({ page }) => {
  // Regression: the namespace used to live in each cell's instance script, so a later cell raised NameError.
  test.setTimeout(180_000);
  await page.goto(URL);
  const cells = page.getByTestId('mlp-runner');
  await ready(cells.nth(0));
  await cells.nth(0).getByRole('button', { name: /Run/ }).click();
  await expect(cells.nth(0).locator('.runner-out')).toContainText('images: (1797, 64)', { timeout: 120_000 });
  await ready(cells.nth(1));
  await cells.nth(1).getByRole('button', { name: /Run/ }).click();
  const out1 = cells.nth(1).locator('.runner-out');
  await expect(out1).toContainText('W1 (32, 64) W2 (10, 32)', { timeout: 60_000 });
  await expect(out1).not.toContainText('NameError');
});

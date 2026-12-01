import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/tools/plotting-with-matplotlib/';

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

const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const runners = (page: Page) => page.locator('.plotrunner');

test('P2.4: five runners, each shows a pre-rendered picture and the download size before anything runs', async ({ page }) => {
  const errors = watchErrors(page);
  const downloads: string[] = [];
  page.on('request', (r) => { if (/cdn\.jsdelivr\.net/.test(r.url())) downloads.push(r.url()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await expect(runners(page)).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    const r = runners(page).nth(i);
    await ready(r);
    // The picture has loaded, has alt text and is not wider than its box.
    const img = t(r, 'poster');
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    expect((await img.getAttribute('alt'))!.length).toBeGreaterThan(40);
    const box = await img.boundingBox();
    const frame = await r.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(frame!.width);
    // The size note names the real total (6 MB for Python plus 13 MB for Matplotlib and NumPy) before the first run.
    await expect(t(r, 'size-note')).toContainText('about 19 MB');
    await expect(t(r, 'size-note')).toContainText('Python 6 MB');
    await expect(t(r, 'size-note')).toContainText('13 MB');
  }
  // Nothing was downloaded without a click.
  expect(downloads).toEqual([]);
  expect(errors).toEqual([]);
});

test('P2.4: the page does not scroll sideways and every picture fits inside the text column', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
  });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  const wide = await page.evaluate(() => [...document.querySelectorAll('main pre, main .plotrunner, main figure')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible').length);
  expect(wide).toBe(0);
});

test('P2.4: Run draws a live Matplotlib figure, prints text, reports the measured download, and later runs are fast', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  let bytes = 0;
  const pending: Promise<void>[] = [];
  page.on('requestfinished', (req) => {
    if (/cdn\.jsdelivr\.net\/pyodide/.test(req.url())) pending.push(req.sizes().then((s) => { bytes += s.responseBodySize; }));
  });
  await page.goto(URL, { waitUntil: 'networkidle' });
  const r = runners(page).nth(0);
  await ready(r);
  const before = await t(r, 'poster').getAttribute('src');
  await r.getByRole('button', { name: /Run/ }).click();
  await expect(t(r, 'status')).toContainText(/Downloading|Loading Matplotlib/);
  await expect(t(r, 'live-plot')).toBeVisible({ timeout: 200_000 });
  await expect(t(r, 'out')).toContainText('lowest validation loss at epoch 22 value 0.576');
  // The picture is a real image with the size of the figure (4.5 x 3 inches at 110 dpi = 495 x 330) and fits the box.
  const dims = await t(r, 'live-plot').evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]);
  expect(dims).toEqual([495, 330]);
  const box = await t(r, 'live-plot').boundingBox();
  expect(box!.width).toBeLessThanOrEqual((await r.boundingBox())!.width);
  expect(before).toContain('loss-curve.png');
  await Promise.all(pending);
  console.log(`P2.4 measured Pyodide download (Python + Matplotlib + NumPy, bytes on the wire): ${(bytes / 1e6).toFixed(1)} MB`);
  expect(bytes / 1e6).toBeGreaterThan(15);
  expect(bytes / 1e6).toBeLessThan(21);
  // The note is gone once Matplotlib is loaded, and the other runners no longer show it either.
  await expect(t(r, 'size-note')).toHaveCount(0);
  await ready(runners(page).nth(1)); // islands hydrate when scrolled into view
  await expect(t(runners(page).nth(1), 'size-note')).toHaveCount(0);

  // Edit the code (new title text and no log axis): a different picture comes back, quickly.
  const code = r.getByRole('textbox');
  const live1 = await t(r, 'live-plot').getAttribute('src');
  const src = (await code.inputValue()).replace('ax.set_yscale("log")', 'pass').replace('overfitting', 'EDITED');
  await code.fill(src);
  const t0 = Date.now();
  await r.getByRole('button', { name: /Run/ }).click();
  await expect.poll(() => t(r, 'live-plot').getAttribute('src'), { timeout: 30_000 }).not.toBe(live1);
  expect(Date.now() - t0).toBeLessThan(15_000);
  // Reset brings back the pre-rendered picture and the original code.
  await r.getByRole('button', { name: 'Reset' }).click();
  await expect(t(r, 'poster')).toBeVisible();
  expect(await code.inputValue()).toContain('ax.set_yscale("log")');

  // Another runner works in the same page: histogram with the 8-bin counts printed.
  const h = runners(page).nth(2);
  await ready(h);
  await h.getByRole('button', { name: /Run/ }).click();
  await expect(t(h, 'out')).toContainText('8 bins, counts: [ 0  8 20  0 11 18  3  0]', { timeout: 60_000 });
  await expect(t(h, 'live-plot')).toBeVisible();
  const hd = await t(h, 'live-plot').evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]);
  expect(hd).toEqual([495, 660]);
  expect(errors).toEqual([]);
});

test('P2.4: errors and code that draws nothing are reported clearly', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const r = runners(page).nth(3);
  await ready(r);
  const code = r.getByRole('textbox');
  await code.fill('import matplotlib.pyplot as plt\nfig, ax = plt.subplots()\nax.plot([1, 2, 3], [1, 2])\n');
  await r.getByRole('button', { name: /Run/ }).click();
  await expect(t(r, 'status')).toContainText('error', { timeout: 200_000 });
  await expect(t(r, 'out')).toContainText('same first dimension');
  await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled();
  // Code without a figure.
  await code.fill('print("no figure here")');
  await r.getByRole('button', { name: /Run/ }).click();
  await expect(t(r, 'out')).toContainText('no figure here', { timeout: 30_000 });
  await expect(t(r, 'out')).toContainText('no figure was drawn');
  // plt.show() is harmless under Agg and the plot still appears; two figures: the current (last) one is shown.
  await code.fill('import matplotlib.pyplot as plt\nplt.plot([1, 2, 3])\nplt.show()\n');
  await r.getByRole('button', { name: /Run/ }).click();
  await expect(t(r, 'live-plot')).toBeVisible({ timeout: 30_000 });
  await expect(t(r, 'out')).toHaveCount(0);
});

test('P2.4: the run button works by keyboard (Control+Enter in the editor)', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const r = runners(page).nth(4);
  await ready(r);
  const code = r.getByRole('textbox');
  await code.focus();
  await page.keyboard.press('Control+Enter');
  await expect(t(r, 'live-plot')).toBeVisible({ timeout: 200_000 });
  await expect(t(r, 'status')).toContainText('Showing the plot from your code');
});

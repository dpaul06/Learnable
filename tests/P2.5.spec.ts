import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/tools/data-wrangling-with-pandas/';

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

test('P2.5: page loads, has the walk-through cells, and nothing is wider than the screen', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  // Nothing may download before the student presses Run (affordability rule).
  const runners = page.locator('.pandas-runner');
  expect(await runners.count()).toBeGreaterThanOrEqual(20);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
  });
  await page.waitForTimeout(300);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, 'page should not scroll sideways').toBeLessThanOrEqual(page.viewportSize()!.width);
  // Every runner fits the viewport, and its code and output scroll inside their own box.
  const over = await page.evaluate(() => [...document.querySelectorAll('.pandas-runner')]
    .filter((r) => r.getBoundingClientRect().right > document.documentElement.clientWidth + 1).length);
  expect(over).toBe(0);
  // The size note states the real size before the first run.
  await expect(runners.first().locator('.runner-note')).toContainText('about 14 MB');
  expect(errors).toEqual([]);
});

test('P2.5: the data file is served and has 1309 rows', async ({ request }) => {
  const r = await request.get('/data/titanic.csv');
  expect(r.ok()).toBeTruthy();
  const text = await r.text();
  expect(text.trim().split('\n').length).toBe(1310);
  expect(text.length).toBeLessThan(200_000);
});

test('P2.5: every cell reproduces its precomputed output in Pyodide, and the download is about as announced', async ({ page }) => {
  test.setTimeout(900_000);
  const errors = watchErrors(page);
  // Bytes that really cross the network (compressed where the CDN compresses), from the DevTools protocol.
  let jsdelivrBytes = 0;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  const urls = new Map<string, string>();
  const sizes: Record<string, number> = {};
  cdp.on('Network.requestWillBeSent', (e: any) => urls.set(e.requestId, e.request.url));
  cdp.on('Network.loadingFinished', (e: any) => {
    const u = urls.get(e.requestId) ?? '';
    if (u.includes('cdn.jsdelivr.net')) { jsdelivrBytes += e.encodedDataLength; sizes[u.split('/').pop()!] = e.encodedDataLength; }
  });
  const pending: Promise<void>[] = [];
  await page.goto(URL, { waitUntil: 'networkidle' });
  expect(jsdelivrBytes, 'nothing is downloaded before Run').toBe(0);

  const runners = page.locator('.pandas-runner');
  const n = await runners.count();
  const mismatches: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = runners.nth(i);
    // Cells inside a closed Go-deeper box cannot hydrate until the box is open.
    await r.evaluate((el) => { const d = el.closest('details'); if (d) d.open = true; });
    // The whole-pipeline cell sits in the Code tab of the depth tabs.
    if (await r.evaluate((el) => !!el.closest('[role="tabpanel"]'))) {
      await page.getByRole('tab', { name: 'Code' }).click();
    }
    await ready(r);
    const title = (await r.locator('.runner-title').innerText()).trim();
    const expected = (await r.locator('.expected-out').innerText()).trim();
    await r.getByRole('button', { name: /Run/ }).click();
    const out = r.locator('.runner-out');
    await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled({ timeout: 180_000 });
    await expect(out).toBeVisible();
    const live = (await out.innerText()).trim();
    if (live !== expected) mismatches.push(`${title}\n--- expected\n${expected}\n--- live\n${live}`);
  }
  expect(mismatches, mismatches.join('\n\n')).toEqual([]);
  await Promise.all(pending);
  const mb = jsdelivrBytes / 1e6;
  console.log(JSON.stringify(sizes));
  console.log(`P2.5 measured download from jsDelivr after running every cell: ${mb.toFixed(2)} MB`);
  // Announced: about 14 MB (Python 6 + NumPy 3 + pandas and helpers 5).
  expect(mb).toBeGreaterThan(8);
  expect(mb).toBeLessThan(20);
  expect(errors).toEqual([]);
});

test('P2.5: an edited cell runs, and a Python error is shown, not swallowed', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const r = page.locator('.pandas-runner').filter({ hasText: 'your own questions' });
  await ready(r);
  const box = r.locator('textarea');
  await box.fill('import pandas as pd\ndf = pd.read_csv("titanic.csv")\nprint(df["age"].isna().sum(), len(df))');
  await r.getByRole('button', { name: /Run/ }).click();
  await expect(r.locator('.runner-out')).toContainText('263 1309', { timeout: 180_000 });
  await box.fill('import pandas as pd\ndf = pd.read_csv("titanic.csv")\nprint(df["nope"])');
  await r.getByRole('button', { name: /Run/ }).click();
  await expect(r.locator('.runner-out')).toContainText('KeyError', { timeout: 60_000 });
});

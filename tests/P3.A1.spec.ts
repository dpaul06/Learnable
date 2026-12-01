import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/ml/core-concepts/the-supervised-learning-setup/';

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
  const w = page.locator('.pl-widget');
  await ready(w);
  return w;
}

/** The pipeline has two layouts of the same diagram; exactly one is shown, and its tab for stage i is returned. */
const stage = (w: Locator, i: number) => w.locator(`[data-stage="${i}"]`).and(w.locator('svg:visible [data-stage]'));

test('P3.A1: exactly one diagram layout is visible, with seven labelled stage tabs', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  expect(await w.locator('svg:visible').count()).toBe(1);
  const tall = (page.viewportSize()!.width < 620);
  await expect(w.locator(tall ? 'svg.tall' : 'svg.wide')).toBeVisible();
  const tabs = w.locator('svg:visible [role="tab"]');
  expect(await tabs.count()).toBe(7);
  await expect(tabs.nth(0)).toHaveAttribute('aria-label', /Stage 1: Collect/);
  await expect(tabs.nth(6)).toHaveAttribute('aria-label', /Stage 7: Monitor/);
  expect(errors).toEqual([]);
});

test('P3.A1: clicking stages changes the panel; the Split stage says the held-out data is set aside', async ({ page }) => {
  const w = await open(page);
  await expect(w.getByTestId('pl-name')).toHaveText('1. Collect');
  await stage(w, 1).click();
  await expect(w.getByTestId('pl-name')).toHaveText('2. Split');
  await expect(w.getByTestId('pl-does')).toContainText('Set some examples aside');
  await stage(w, 2).click();
  await expect(w.getByTestId('pl-name')).toHaveText('3. Features');
  await expect(w.getByTestId('pl-out')).toContainText('feature matrix X');
  await expect(w.locator('.panel')).toContainText('d = 7');
  await stage(w, 6).click();
  await expect(w.getByTestId('pl-name')).toHaveText('7. Monitor');
  await expect(stage(w, 6)).toHaveAttribute('aria-selected', 'true');
  await expect(stage(w, 0)).toHaveAttribute('aria-selected', 'false');
});

test('P3.A1: keyboard: arrows, Home and End move between stages and keep focus on the selected tab', async ({ page }) => {
  const w = await open(page);
  await stage(w, 0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('pl-name')).toHaveText('2. Split');
  await expect(stage(w, 1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(w.getByTestId('pl-name')).toHaveText('3. Features');
  await page.keyboard.press('End');
  await expect(w.getByTestId('pl-name')).toHaveText('7. Monitor');
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('pl-name')).toHaveText('1. Collect');
  await page.keyboard.press('ArrowLeft');
  await expect(w.getByTestId('pl-name')).toHaveText('7. Monitor');
  await page.keyboard.press('Home');
  await expect(w.getByTestId('pl-name')).toHaveText('1. Collect');
  await expect(stage(w, 0)).toBeFocused();
});

test('P3.A1: the diagram fits the width, every stage target is at least 44 px tall and nothing overlaps', async ({ page }) => {
  const w = await open(page);
  const vw = page.viewportSize()!.width;
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(vw);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vw);
  const boxes: { x: number; y: number; width: number; height: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const b = (await stage(w, i).locator('rect').boundingBox())!;
    expect(b.height, `stage ${i} height`).toBeGreaterThanOrEqual(44);
    expect(b.width, `stage ${i} width`).toBeGreaterThanOrEqual(44);
    boxes.push(b);
  }
  for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) {
    const a = boxes[i], b = boxes[j];
    const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    expect(overlap, `stages ${i} and ${j} overlap`).toBe(false);
  }
  // Every text in the diagram stays inside the svg.
  const sv = (await w.locator('svg:visible').boundingBox())!;
  const texts = w.locator('svg:visible text');
  for (let k = 0; k < await texts.count(); k++) {
    const tb = (await texts.nth(k).boundingBox())!;
    expect(tb.x).toBeGreaterThanOrEqual(sv.x - 1);
    expect(tb.x + tb.width).toBeLessThanOrEqual(sv.x + sv.width + 1);
    expect(tb.y).toBeGreaterThanOrEqual(sv.y - 1);
    expect(tb.y + tb.height).toBeLessThanOrEqual(sv.y + sv.height + 1);
  }
});

test('P3.A1: the code cells print the numbers the lesson quotes', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(URL);
  const runners = page.locator('.runner');
  expect(await runners.count()).toBe(3);
  const run = async (i: number) => {
    const r = runners.nth(i);
    await r.scrollIntoViewIfNeeded();
    await r.locator('xpath=ancestor-or-self::astro-island[not(@ssr)]').first().waitFor();
    await r.getByRole('button', { name: /Run/ }).click();
    await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled({ timeout: 180_000 });
    return r.locator('.runner-out').innerText();
  };
  const o1 = await run(0);
  expect(o1).toContain('w=1, b=0  : 6.0');
  expect(o1).toContain('w=2.50 b=-1.00 loss=0.50');
  expect(o1).toContain('b=4.00 loss=4.67');
  expect(o1).toContain('x=4 gives : 9.0');
  const o2 = await run(1);
  expect(o2).toMatch(/line\s+train 0\.78\s+true risk 1\.27/);
  expect(o2).toMatch(/lookup\s+train 0\.00\s+true risk 2\.46/);
  const o3 = await run(2);
  expect(o3.match(/average accuracy 0\.50/g)!.length).toBe(4);
});

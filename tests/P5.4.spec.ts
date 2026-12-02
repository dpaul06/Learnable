import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/vision/padding-stride-and-dilation/';
// Reference made with real nn.Conv2d shapes and autograd (a ones-kernel convolution: the gradient of each input pixel is
// the number of windows that read it). rowsum[r] = sum over columns of that gradient = u_r * sum(u).
const EXP: { cfg: number[]; out: number; rowsum: number[] }[] = JSON.parse(readFileSync('tests/data/P5.4-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="ps-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, a: string) => Number(await w.getAttribute(a));
async function preset(w: Locator, name: string) {
  await w.getByRole('button', { name, exact: false }).first().click();
}

test('P5.4: output size and read counts match nn.Conv2d and autograd for 312 settings', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const results: { cfg: number[]; out: number; valid: boolean; reads: number[]; unused: number }[] = await w.evaluate(async (root, cases) => {
    const labels = ['Input size H', 'Kernel size k', 'Padding p', 'Stride s', 'Dilation d'];
    const inputs = labels.map((l) => [...root.querySelectorAll('.slider')].find((sl) => sl.querySelector('span')!.textContent === l)!.querySelector('input')!);
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const res: any[] = [];
    for (const c of cases as { cfg: number[] }[]) {
      c.cfg.forEach((v, i) => { setter.call(inputs[i], String(v)); inputs[i].dispatchEvent(new Event('input', { bubbles: true })); });
      await new Promise((r) => setTimeout(r, 0));
      res.push({ cfg: c.cfg, out: Number(root.getAttribute('data-out')), valid: root.getAttribute('data-valid') === 'true',
        reads: JSON.parse(root.getAttribute('data-reads')!), unused: Number(root.getAttribute('data-unused')) });
    }
    return res;
  }, EXP);
  expect(results.length).toBe(EXP.length);
  let errorCases = 0;
  results.forEach((r, i) => {
    const e = EXP[i];
    expect(r.cfg).toEqual(e.cfg);
    if (e.out === 0) {
      errorCases++;
      expect(r.valid, `PyTorch rejects ${e.cfg}`).toBe(false);
      expect(r.out).toBeLessThan(1);
    } else {
      expect(r.valid, `PyTorch accepts ${e.cfg}`).toBe(true);
      expect(r.out, `output size of ${e.cfg}`).toBe(e.out);
      const total = r.reads.reduce((a, b) => a + b, 0);
      expect(r.reads.map((u) => u * total), `reads of ${e.cfg}`).toEqual(e.rowsum);
      expect(r.unused, `unread rows of ${e.cfg}`).toBe(e.rowsum.filter((v) => v === 0).length);
    }
  });
  expect(errorCases).toBeGreaterThan(30);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P5.4: the numbers quoted in the lesson (presets, formula text, unread rows, parameters, multiply-adds)', async ({ page }) => {
  const w = await open(page);
  const get = async () => ({ out: await num(w, 'data-out'), keff: await num(w, 'data-keff'), unused: await num(w, 'data-unused'), macs: await num(w, 'data-macs'), params: await num(w, 'data-params') });
  // the widget opens on the floor example
  expect(await get()).toMatchObject({ out: 3, unused: 1, params: 9, macs: 81 });
  expect(await t(w, 'ps-formula-num').innerText()).toBe('⌊(8 + 2·0 − 1·(3 − 1) − 1) / 2⌋ + 1 = ⌊5 / 2⌋ + 1 = 3');
  await preset(w, 'Valid');
  expect(await get()).toMatchObject({ out: 6, unused: 0 });
  await preset(w, 'Same');
  expect(await get()).toMatchObject({ out: 8, unused: 0 });
  await expect(t(w, 'ps-readout')).toContainText('same size as the input');
  await preset(w, 'Halve');
  expect(await get()).toMatchObject({ out: 4, unused: 0 });
  await preset(w, 'Floor');
  expect(await get()).toMatchObject({ out: 3, unused: 1 });
  await expect(t(w, 'ps-unused')).toContainText('row 7, the last one');
  await preset(w, 'Dilated');
  expect(await get()).toMatchObject({ out: 5, keff: 5, params: 9 });
  await preset(w, 'Too big');
  expect(await num(w, 'data-out')).toBe(-1);
  await expect(t(w, 'ps-error')).toContainText('RuntimeError');
  await expect(t(w, 'ps-output')).toHaveCount(0);
  expect(await t(w, 'ps-formula-num').innerText()).toContain('= −1');
});

test('P5.4: reads view shows the matrices of the lesson, taps and output position work', async ({ page }) => {
  const w = await open(page);
  const setAll = (cfg: number[]) => w.evaluate(async (root, c) => {
    const labels = ['Input size H', 'Kernel size k', 'Padding p', 'Stride s', 'Dilation d'];
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    labels.forEach((l, i) => {
      const el = [...root.querySelectorAll('.slider')].find((sl) => sl.querySelector('span')!.textContent === l)!.querySelector('input')!;
      setter.call(el, String(c[i])); el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await new Promise((r) => setTimeout(r, 0));
  }, cfg);
  await setAll([5, 3, 0, 1, 1]);
  await t(w, 'ps-view-reads').click();
  const nums = async () => (await w.locator('svg[data-testid="ps-input"] text.strong').evaluateAll((els) => els.map((e) => e.textContent))).map(Number);
  expect(await nums()).toEqual([1, 2, 3, 2, 1, 2, 4, 6, 4, 2, 3, 6, 9, 6, 3, 2, 4, 6, 4, 2, 1, 2, 3, 2, 1]);
  await setAll([5, 3, 1, 1, 1]);
  expect(await nums()).toEqual([4, 6, 6, 6, 4, 6, 9, 9, 9, 6, 6, 9, 9, 9, 6, 6, 9, 9, 9, 6, 4, 6, 6, 6, 4]);
  await expect(t(w, 'ps-stats')).toContainText('corner of the input is read 4 times');
  // taps: 9 taps, move the output position by slider and by tapping an output cell
  await setAll([8, 3, 0, 2, 1]);
  await t(w, 'ps-view-taps').click();
  await expect(t(w, 'ps-tap')).toHaveCount(9);
  expect(await num(w, 'data-pos')).toBe(0);
  const slider = w.getByLabel('Output position');
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  expect(await num(w, 'data-pos')).toBe(1);
  await page.keyboard.press('End');
  expect(await num(w, 'data-pos')).toBe(8);
  await w.locator('svg[data-testid="ps-output"] rect.out').nth(4).click();
  expect(await num(w, 'data-pos')).toBe(4);
  // dilation: taps spread over the effective window
  await setAll([9, 3, 0, 1, 2]);
  const xs = await w.locator('rect[data-testid="ps-tap"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('x'))));
  expect(new Set(xs).size).toBe(3);
  const sorted = [...new Set(xs)].sort((a, b) => a - b);
  expect(sorted[2] - sorted[1]).toBe(sorted[1] - sorted[0]);
});

test('P5.4: unread pixels are crossed out (2 lines each), padding zeros are drawn, and the cross disappears when the leftover is padding', async ({ page }) => {
  const w = await open(page);
  await preset(w, 'Floor');
  // H=8, k=3, s=2, p=0: last row and column unread -> 15 pixels crossed (8+8-1)
  expect(await w.locator('svg[data-testid="ps-input"] line.xmark').count()).toBe(30);
  await preset(w, 'Halve');
  expect(await w.locator('svg[data-testid="ps-input"] line.xmark').count()).toBe(0);
  expect(await w.locator('svg[data-testid="ps-input"] rect.pad').count()).toBe(10 * 10 - 8 * 8);
});

test('P5.4: buttons use aria-pressed, work by keyboard, focus stays, one update is fast', async ({ page }) => {
  const w = await open(page);
  const pressed = async () => w.locator('button[aria-pressed="true"]').allInnerTexts();
  expect(await pressed()).toEqual(['Kernel at one position']);
  await t(w, 'ps-view-reads').focus();
  await page.keyboard.press('Enter');
  expect(await pressed()).toEqual(['How often each pixel is read']);
  await expect(t(w, 'ps-view-reads')).toBeFocused();
  await t(w, 'ps-preset').first().focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'ps-preset').first()).toBeFocused();
  expect(await num(w, 'data-out')).toBe(6);
  const slider = w.getByLabel('Padding p');
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  expect(await num(w, 'data-p')).toBe(1);
  expect(await num(w, 'data-out')).toBe(8);
  const ms = await page.evaluate(async () => {
    const b = document.querySelectorAll('[data-testid="ps-preset"]')[2] as HTMLButtonElement;
    const t0 = performance.now();
    b.click();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(400);
});

test('P5.4: no horizontal overflow at 360 px for extreme settings, and nothing overlaps', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const name of ['Valid', 'Same', 'Halve', 'Floor', 'Dilated', 'Too big']) {
    await preset(w, name);
    expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), name).toBeLessThanOrEqual(0);
  }
  // the largest padded grid: H = 16, p = 4
  await w.evaluate(async (root) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const set = (l: string, v: number) => { const el = [...root.querySelectorAll('.slider')].find((sl) => sl.querySelector('span')!.textContent === l)!.querySelector('input')!; setter.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('Input size H', 16); set('Padding p', 4); set('Kernel size k', 3); set('Stride s', 1); set('Dilation d', 1);
    await new Promise((r) => setTimeout(r, 0));
  });
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  const box = await w.locator('svg[data-testid="ps-input"]').boundingBox();
  const wb = await w.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(wb!.x + wb!.width + 1);
  await t(w, 'ps-view-reads').click();
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  // numbers in cells (only when cells are big enough) do not overlap each other
  const texts = await w.locator('svg[data-testid="ps-input"] text').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    expect(a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5, `numbers ${i} and ${j} overlap`).toBe(false);
  }
});

test('P5.4: Lite Mode shows the same diagram (nothing depends on animation)', async ({ page }) => {
  const w = await open(page);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; });
  await expect(t(w, 'ps-tap').first()).toBeVisible();
  expect(await t(w, 'ps-tap').count()).toBe(9);
});

test('P5.4: interior gaps are found and described (stride with dilation, stride larger than the kernel, two trailing rows)', async ({ page }) => {
  const w = await open(page);
  const setAll = (cfg: number[]) => w.evaluate(async (root, c) => {
    const labels = ['Input size H', 'Kernel size k', 'Padding p', 'Stride s', 'Dilation d'];
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    labels.forEach((l, i) => {
      const el = [...root.querySelectorAll('.slider')].find((sl) => sl.querySelector('span')!.textContent === l)!.querySelector('input')!;
      setter.call(el, String(c[i])); el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await new Promise((r) => setTimeout(r, 0));
  }, cfg);
  await setAll([9, 3, 0, 2, 2]);
  expect(JSON.parse((await w.getAttribute('data-reads'))!)).toEqual([1, 0, 2, 0, 3, 0, 2, 0, 1]);
  expect(await num(w, 'data-unused')).toBe(4);
  await expect(t(w, 'ps-unused')).toContainText('inside the image');
  expect(await w.locator('svg[data-testid="ps-input"] line.xmark').count()).toBe(2 * (81 - 25));
  await setAll([8, 3, 0, 3, 1]);
  expect(await num(w, 'data-unused')).toBe(2);
  await expect(t(w, 'ps-unused')).toContainText('rows 6 and 7, the last ones');
  await setAll([6, 2, 0, 3, 1]);
  expect(JSON.parse((await w.getAttribute('data-reads'))!)).toEqual([1, 1, 0, 1, 1, 0]);
  await expect(t(w, 'ps-unused')).toContainText('inside the image');
});

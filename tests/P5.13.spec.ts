import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/vision/semantic-and-instance-segmentation/';
// Reference made with real nn.ConvTranspose2d (input [[1,2],[3,4]] or [[1,2,0],[0,3,1],[2,0,1]], kernel K[a][b] = (b-a+1) mod 3)
const TC: { n: number; k: number; s: number; p: number; o: number; size: number; out: number[][] | null }[] = JSON.parse(readFileSync('tests/data/P5.13-expected.json', 'utf8'));
// Reference made with torch avg_pool2d and bilinear F.interpolate (the idealised U-Net flow of the widget)
const FLOW: { skips: number[]; tp: number; fp: number; fn: number; iou: number }[] = JSON.parse(readFileSync('tests/data/P5.13-flow.json', 'utf8'));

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
async function openTc(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="tc-root"]');
  await ready(w);
  return w;
}
async function openUn(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="un-root"]');
  await ready(w);
  return w;
}

test('P5.13: the transposed-convolution widget equals nn.ConvTranspose2d for 144 settings', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openTc(page);
  const results: { valid: boolean; size: number; out: number[][] }[] = await w.evaluate(async (root, cases) => {
    const click = async (id: string) => { (root.querySelector(`[data-testid="${id}"]`) as HTMLElement).click(); await new Promise((r) => setTimeout(r, 0)); };
    const res: any[] = [];
    for (const c of cases as any[]) {
      await click(`tc-n-${c.n}`); await click(`tc-k-${c.k}`); await click(`tc-s-${c.s}`); await click(`tc-p-${c.p}`); await click(`tc-o-${c.o}`);
      res.push({ valid: root.getAttribute('data-valid') === 'true', size: Number(root.getAttribute('data-size')), out: JSON.parse(root.getAttribute('data-out')!),
        o: Number(root.getAttribute('data-o')) });
    }
    return res;
  }, TC);
  expect(results.length).toBe(TC.length);
  let errorCases = 0;
  results.forEach((r, i) => {
    const e = TC[i];
    expect(r.size, `size of ${JSON.stringify(e)}`).toBe(e.size);
    if (e.out === null) { errorCases++; expect(r.valid).toBe(false); expect(r.out).toEqual([]); }
    else { expect(r.valid).toBe(true); expect(r.out, `values of ${JSON.stringify(e)}`).toEqual(e.out); }
  });
  expect(errorCases).toBe(10);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P5.13: the numbers quoted in the lesson for the transposed-convolution widget', async ({ page }) => {
  const w = await openTc(page);
  // opens on the worked example: 2x2 input, k=3, s=2
  expect(await w.getAttribute('data-out')).toBe('[[1,2,2,4,0],[0,1,2,2,4],[5,6,9,8,2],[0,3,6,4,8],[6,0,11,0,4]]');
  expect(await t(w, 'tc-formula').innerText()).toBe('(2 − 1)·2 − 2·0 + (3 − 1) + 0 + 1 = 5');
  // overlap counts for k=3, s=2: corners 1, middle row/column 2, centre 4
  const counts = JSON.parse((await w.getAttribute('data-counts'))!);
  expect(counts).toEqual([[1, 1, 2, 1, 1], [1, 1, 2, 1, 1], [2, 2, 4, 2, 2], [1, 1, 2, 1, 1], [1, 1, 2, 1, 1]]);
  await expect(w).toContainText('k is not divisible by s');
  // pick the input cell with the value 4: its block is rows 2 to 4, columns 2 to 4
  await w.locator('rect.inp[data-r="1"][data-c="1"]').click();
  await expect(t(w, 'tc-hint')).toContainText('has the value 4');
  await expect(t(w, 'tc-hint')).toContainText('output rows 2 to 4, columns 2 to 4');
  // k=4, p=1, 3x3 input: size 6, even overlap
  await t(w, 'tc-n-3').click(); await t(w, 'tc-k-4').click(); await t(w, 'tc-p-1').click();
  expect(await w.getAttribute('data-size')).toBe('6');
  await expect(w).toContainText('k is divisible by s');
  // n=3, k=3, s=2, p=1: 5, with output padding 1: 6 (cells the padding had cut off)
  await t(w, 'tc-k-3').click();
  expect(await w.getAttribute('data-size')).toBe('5');
  await t(w, 'tc-o-1').click();
  expect(await w.getAttribute('data-size')).toBe('6');
  // p=0: 7, with output padding 1: 8, and the last row and column are zeros
  await t(w, 'tc-p-0').click();
  expect(await w.getAttribute('data-size')).toBe('8');
  const out = JSON.parse((await w.getAttribute('data-out'))!);
  expect(out[7].every((v: number) => v === 0) && out.every((row: number[]) => row[7] === 0)).toBe(true);
  expect(out[6].some((v: number) => v !== 0)).toBe(true);
  // output padding is limited to s - 1: with stride 1 it is not available and the size is unchanged
  await t(w, 'tc-s-1').click();
  expect(await w.getAttribute('data-o')).toBe('0');
  await t(w, 'tc-o-1').click({ force: true });
  expect(await w.getAttribute('data-o')).toBe('0');
  // k=1, s=3: gaps (zeros) in the output
  await t(w, 'tc-k-1').click(); await t(w, 'tc-s-3').click(); await t(w, 'tc-p-0').click();
  expect(await w.getAttribute('data-size')).toBe('7');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
});

test('P5.13: the transposed-convolution widget works by keyboard and shows an error state', async ({ page }) => {
  const w = await openTc(page);
  const input = t(w, 'tc-input');
  await input.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(t(w, 'tc-hint')).toContainText('Input cell (1, 1)');
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'tc-hint')).toContainText('Input cell (1, 1)');
  // buttons keep focus after a press
  await t(w, 'tc-s-3').focus();
  await page.keyboard.press('Enter');
  expect(await w.getAttribute('data-s')).toBe('3');
  await expect(t(w, 'tc-s-3')).toBeFocused();
  // error: n=2, k=1, s=1, p=2 gives (1)·1 − 4 + 0 + 0 + 1 = −2
  await t(w, 'tc-k-1').click(); await t(w, 'tc-s-1').click(); await t(w, 'tc-p-2').click();
  expect(await w.getAttribute('data-valid')).toBe('false');
  await expect(t(w, 'tc-error')).toBeVisible();
});

test('P5.13: the U-Net explorer equals an independent computation for all 8 skip settings', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openUn(page);
  const res: { skips: string; tp: number; fp: number; fn: number; iou: number }[] = await w.evaluate(async (root, cases) => {
    const click = async (id: string) => { (root.querySelector(`[data-testid="${id}"]`) as HTMLElement).click(); await new Promise((r) => setTimeout(r, 0)); };
    const out: any[] = [];
    await click('un-stage-8');
    for (const c of cases as any[]) {
      const want = c.skips as number[]; // [32, 16, 8]
      const have = root.getAttribute('data-skips')!.split('').map(Number);
      if (have[0] !== want[0]) await click('un-skip-32');
      if (have[1] !== want[1]) await click('un-skip-16');
      if (have[2] !== want[2]) await click('un-skip-8');
      out.push({ skips: root.getAttribute('data-skips'), tp: Number(root.getAttribute('data-tp')), fp: Number(root.getAttribute('data-fp')), fn: Number(root.getAttribute('data-fn')), iou: Number(root.getAttribute('data-iou')) });
    }
    return out;
  }, FLOW);
  FLOW.forEach((e, i) => {
    expect(res[i].skips).toBe(e.skips.join(''));
    expect([res[i].tp, res[i].fp, res[i].fn]).toEqual([e.tp, e.fp, e.fn]);
    expect(res[i].iou).toBeCloseTo(e.iou, 3);
  });
  expect(errors).toEqual([]);
});

test('P5.13: the U-Net explorer stages, shapes, skip switches and the numbers quoted in the lesson', async ({ page }) => {
  const w = await openUn(page);
  const shapes = ['(3, 32, 32)', '(16, 32, 32)', '(32, 16, 16)', '(64, 8, 8)', '(128, 4, 4)', '(64, 8, 8)', '(32, 16, 16)', '(16, 32, 32)', '(2, 32, 32)'];
  for (let i = 0; i < shapes.length; i++) {
    await t(w, `un-stage-${i}`).click();
    expect(await t(w, 'un-shape').innerText()).toBe(shapes[i]);
    expect(await w.getAttribute('data-stage')).toBe(String(i));
  }
  // bottleneck: 4 x 4 numbers
  await t(w, 'un-stage-4').click();
  expect(await w.getAttribute('data-res')).toBe('4');
  // decoder level 3 with the skip: (128, 8, 8) after the concatenation and 110,720 parameters; without: 73,856
  await t(w, 'un-stage-5').click();
  await expect(t(w, 'un-info')).toContainText('(128, 8, 8)');
  await expect(t(w, 'un-info')).toContainText('110,720');
  await t(w, 'un-skip-8').click();
  await expect(t(w, 'un-info')).toContainText('No skip');
  await expect(t(w, 'un-info')).toContainText('73,856');
  await t(w, 'un-skip-8').click();
  // all skips off, output: IoU 0.43 with 129 found, 8 wrong, 166 missed
  await t(w, 'un-all-off').click();
  await t(w, 'un-stage-8').click();
  await expect(t(w, 'un-readout')).toContainText('0.43');
  await expect(t(w, 'un-readout')).toContainText('129 object pixels found, 8 wrongly marked, 166 missed of 295');
  await t(w, 'un-all-on').click();
  await expect(t(w, 'un-readout')).toContainText('1.00');
  // next and back keep the focus on a usable control
  await t(w, 'un-stage-0').click();
  await t(w, 'un-next').focus();
  await page.keyboard.press('Enter');
  expect(await w.getAttribute('data-stage')).toBe('1');
  await expect(t(w, 'un-next')).toBeFocused();
  await t(w, 'un-prev').click();
  expect(await w.getAttribute('data-stage')).toBe('0');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
});

test('P5.13: widgets fit a 360 px phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await openUn(page);
  await t(w, 'un-stage-8').click();
  const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(over).toBe(false);
  const tc = page.locator('[data-testid="tc-root"]');
  await ready(tc);
  await t(tc, 'tc-n-3').click(); await t(tc, 'tc-k-4').click(); await t(tc, 'tc-s-3').click();
  const box = await tc.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const over2 = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(over2).toBe(false);
});

import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/vision/pooling-and-receptive-fields/';
// Reference data from real PyTorch/NumPy runs (see lesson-plans/P5.6.md):
//  RF: 100 random three-layer stacks on a 15x15 input; the input pixels with a non-zero gradient (autograd, union over random inputs
//      when a max pool is present) equal the index sets the widget draws; sizes, r and j come from the recursion.
//  POOL: 8x8 images, max/avg pooling, k 2-3, s 1-3, shifts -2..2: output, gradient of the sum of the outputs, number of changed outputs.
type RfCase = { layers: [string, number, number, number][]; sel: [number, number, number]; sizes: number[]; rf: number[]; jump: number[];
  rows: Record<string, number[]>; cols: Record<string, number[]>; cells: number };
type PoolCase = { img: string; kind: string; k: number; s: number; shift: number; out: number[][]; grad: number[][]; changed: number };
const RF: RfCase[] = JSON.parse(readFileSync('tests/data/P5.6-rf-expected.json', 'utf8'));
const POOL: PoolCase[] = JSON.parse(readFileSync('tests/data/P5.6-pool-expected.json', 'utf8'));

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
async function openRf(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="rf-root"]');
  await ready(w);
  return w;
}
async function openPool(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="pw-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const attr = async (w: Locator, a: string) => JSON.parse((await w.getAttribute(a)) ?? 'null');
const preset = (w: Locator, name: string) => w.getByRole('button', { name, exact: true }).click();

test('P5.6: receptive fields match autograd and the recursion on 100 random stacks', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openRf(page);
  await preset(w, 'Conv, pool, conv');
  const res: { c: RfCase; sizes: number[]; r: number[]; j: number[]; rows: number[][]; cols: number[][]; sel: number[]; rf: number; seen: number; dom: number }[] =
    await w.evaluate(async (root, cases) => {
      // state of the three layers after the preset
      const state: { kind: string; k: number; s: number; d: number }[] = [
        { kind: 'conv', k: 3, s: 1, d: 1 }, { kind: 'max', k: 2, s: 2, d: 1 }, { kind: 'conv', k: 3, s: 1, d: 1 },
      ];
      const click = (id: string) => (root.querySelector(`[data-testid="${id}"]`) as HTMLElement).click();
      const tick = () => new Promise((r) => setTimeout(r, 0));
      const out: any[] = [];
      for (const c of cases as any[]) {
        for (let i = 0; i < 3; i++) {
          const [kind, k, s, d] = c.layers[i];
          if (state[i].kind !== kind) { click(`rf-L${i + 1}-${kind}`); state[i].kind = kind; await tick(); }
          const fields: [string, number][] = kind === 'conv' ? [['k', k], ['s', s], ['d', d]] : [['k', k], ['s', s]];
          for (const [f, v] of fields) {
            const cur = (state[i] as any)[f] as number;
            for (let n = 0; n < Math.abs(v - cur); n++) click(`rf-L${i + 1}-${f}-${v > cur ? 'plus' : 'minus'}`);
            (state[i] as any)[f] = v;
          }
        }
        await tick();
        const [l, r, cc] = c.sel;
        click(`rf-look-${l}`);
        await tick();
        (root.querySelector(`[data-testid="rf-level-${l}"] rect[data-r="${r}"][data-c="${cc}"]`) as unknown as SVGElement).dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await tick();
        const A = (n: string) => JSON.parse(root.getAttribute(n)!);
        out.push({ c, sizes: A('data-sizes'), r: A('data-r'), j: A('data-j'), rows: A('data-rows'), cols: A('data-cols'), sel: A('data-sel'),
          rf: A('data-rf'), seen: A('data-seen'),
          dom: root.querySelectorAll('[data-testid="rf-level-0"] rect.seen').length });
      }
      return out;
    }, RF);
  expect(res.length).toBe(RF.length);
  res.forEach(({ c, sizes, r, j, rows, cols, sel, rf, seen, dom }, i) => {
    const tag = `case ${i} ${JSON.stringify(c.layers)} ${JSON.stringify(c.sel)}`;
    expect(sel, tag).toEqual(c.sel);
    expect(sizes, tag).toEqual(c.sizes);
    expect(r, tag).toEqual(c.rf);
    expect(j, tag).toEqual(c.jump);
    for (let lv = 0; lv <= c.sel[0]; lv++) {
      expect(rows[lv], `${tag} rows level ${lv}`).toEqual(c.rows[String(lv)]);
      expect(cols[lv], `${tag} cols level ${lv}`).toEqual(c.cols[String(lv)]);
    }
    expect(rf, tag).toBe(c.rf[c.sel[0]]);
    // the highlighted input cells are the pixels with a non-zero gradient in autograd
    expect(seen, tag).toBe(c.cells);
    expect(dom, tag).toBe(c.cells);
  });
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P5.6: the numbers quoted in the lesson (presets, recursion lines, error)', async ({ page }) => {
  const w = await openRf(page);
  const get = async () => ({ sizes: await attr(w, 'data-sizes'), r: await attr(w, 'data-r'), j: await attr(w, 'data-j'), sel: await attr(w, 'data-sel') });
  // opens on conv, pool, conv with the layer-3 neuron at row 1, column 1 (counted from 0)
  expect(await get()).toEqual({ sizes: [15, 13, 6, 4], r: [1, 3, 4, 8], j: [1, 1, 2, 2], sel: [3, 1, 1] });
  await expect(t(w, 'rf-readout')).toContainText('8×8');
  await expect(t(w, 'rf-line-2')).toContainText('r₂ = 3 + (2 − 1)·1 = 4');
  await expect(t(w, 'rf-line-3')).toContainText('r₃ = 4 + (3 − 1)·2 = 8, j₃ = 2·1 = 2');
  await t(w, 'rf-look-2').click();
  await expect(t(w, 'rf-readout')).toContainText('4×4');
  await preset(w, 'Three 3×3 convs');
  expect(await get()).toMatchObject({ sizes: [15, 13, 11, 9], r: [1, 3, 5, 7] });
  await preset(w, 'Stride 2 each time');
  expect(await get()).toMatchObject({ sizes: [15, 7, 3, 1], r: [1, 3, 7, 15], j: [1, 2, 4, 8] });
  await expect(t(w, 'rf-readout')).toContainText('the whole input');
  await preset(w, 'Dilations 1, 2, 4');
  expect(await get()).toMatchObject({ sizes: [15, 13, 9, 1], r: [1, 3, 7, 15] });
  await preset(w, 'Pool first');
  expect(await get()).toMatchObject({ sizes: [15, 7, 5, 3], r: [1, 2, 6, 10] });
  // layer 1 stride 3 on the stride-2 preset: layer 3 does not fit
  await preset(w, 'Stride 2 each time');
  await t(w, 'rf-L1-s-plus').click();
  await expect(t(w, 'rf-error')).toContainText('Layer 3');
  expect((await attr(w, 'data-sizes')).length).toBe(3);
  // holes: dilation 2 twice leaves holes in the field (P5.4)
  await preset(w, 'Three 3×3 convs');
  await t(w, 'rf-L1-d-plus').click();
  await t(w, 'rf-L2-d-plus').click();
  await t(w, 'rf-look-2').click();
  await expect(t(w, 'rf-readout')).toContainText('9×9');
  await expect(t(w, 'rf-readout')).toContainText('25 of those 81');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
});

test('P5.6: keyboard, sliders and clicking select a neuron; deeper layers are not selectable from the input', async ({ page }) => {
  const w = await openRf(page);
  const grid3 = t(w, 'rf-level-3').locator('svg');
  await grid3.focus();
  await page.keyboard.press('ArrowRight');
  expect(await attr(w, 'data-sel')).toEqual([3, 1, 2]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await attr(w, 'data-sel')).toEqual([3, 3, 2]);
  await page.keyboard.press('ArrowDown');                    // stays at the last row of the 4x4 map
  expect(await attr(w, 'data-sel')).toEqual([3, 3, 2]);
  await t(w, 'rf-look-1').click();
  expect((await attr(w, 'data-sel'))[0]).toBe(1);
  const rowSlider = w.getByRole('slider', { name: 'Row' });
  await rowSlider.focus();
  await page.keyboard.press('End');
  expect(await attr(w, 'data-sel')).toEqual([1, 12, 2]);
  // clicking a cell of layer 2
  await t(w, 'rf-level-2').locator('rect[data-r="2"][data-c="3"]').click();
  expect(await attr(w, 'data-sel')).toEqual([2, 2, 3]);
  // a click on the input does nothing
  await t(w, 'rf-level-0').locator('rect[data-r="5"][data-c="5"]').click();
  expect(await attr(w, 'data-sel')).toEqual([2, 2, 3]);
  // arrow keys on the input grid do nothing
  await t(w, 'rf-level-0').locator('svg').focus();
  await page.keyboard.press('ArrowRight');
  expect(await attr(w, 'data-sel')).toEqual([2, 2, 3]);
});

test('P5.6: receptive-field widget fits a 360 px screen and updates quickly', async ({ page }) => {
  const w = await openRf(page);
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(fits).toBe(true);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  const ms = await w.evaluate(async (root) => {
    const click = (id: string) => (root.querySelector(`[data-testid="${id}"]`) as HTMLElement).click();
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) { click('rf-L1-k-plus'); await new Promise((r) => setTimeout(r, 0)); click('rf-L1-k-minus'); await new Promise((r) => setTimeout(r, 0)); }
    return (performance.now() - t0) / 20;
  });
  expect(ms).toBeLessThan(300);
});

test('P5.6: pooling widget matches PyTorch outputs, gradients and changed counts on 120 settings', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openPool(page);
  const res: any[] = await w.evaluate(async (root, cases) => {
    const click = (id: string) => (root.querySelector(`[data-testid="${id}"]`) as HTMLElement).click();
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const out: any[] = [];
    for (const c of cases as any[]) {
      click(`pw-img-${c.img}`); click(c.kind === 'max' ? 'pw-max' : 'pw-avg'); click(`pw-k-${c.k}`); click(`pw-s-${c.s}`);
      click('pw-reset'); await tick();
      for (let i = 0; i < Math.abs(c.shift); i++) { click(c.shift > 0 ? 'pw-right' : 'pw-left'); await tick(); }
      await tick();
      const A = (n: string) => JSON.parse(root.getAttribute(n)!);
      out.push({ out: A('data-out'), grad: A('data-grad'), changed: A('data-changed'), shift: A('data-shift') });
    }
    return out;
  }, POOL);
  res.forEach((r, i) => {
    const c = POOL[i];
    const tag = `case ${i} ${c.img} ${c.kind} k${c.k} s${c.s} shift ${c.shift}`;
    expect(r.shift, tag).toBe(c.shift);
    expect(r.changed, tag).toBe(c.changed);
    expect(r.out.length, tag).toBe(c.out.length);
    r.out.forEach((row: number[], a: number) => row.forEach((v, b) => expect(v, tag).toBeCloseTo(c.out[a][b], 5)));
    r.grad.forEach((row: number[], a: number) => row.forEach((v, b) => expect(v, tag).toBeCloseTo(c.grad[a][b], 5)));
  });
  expect(errors).toEqual([]);
});

test('P5.6: the pooling numbers quoted in the lesson', async ({ page }) => {
  const w = await openPool(page);
  const c = async (id: string) => t(w, id).click();
  // stroke, max, 2x2, stride 2: output 4x4; shift 1 changes 8 of 16; shift 2 moves the output
  await expect(t(w, 'pw-readout')).toContainText('4×4');
  await c('pw-right');
  expect(await attr(w, 'data-changed')).toBe(8);
  await expect(t(w, 'pw-readout')).toContainText('8 of 16');
  await c('pw-right');
  expect(await attr(w, 'data-moved')).toBe(true);
  await expect(t(w, 'pw-readout')).toContainText('moved by 1 cell right');
  await c('pw-reset');
  // one bright pixel: +1 changes nothing, -1 and +2 change 2 outputs
  await c('pw-img-dot');
  await c('pw-right');
  expect(await attr(w, 'data-changed')).toBe(0);
  await expect(t(w, 'pw-readout')).toContainText('did not change');
  await c('pw-left'); await c('pw-left');
  expect(await attr(w, 'data-changed')).toBe(2);
  await c('pw-reset');
  // average pooling of the stroke shifted by 1: 11 of 16
  await c('pw-img-stroke'); await c('pw-avg'); await c('pw-right');
  expect(await attr(w, 'data-changed')).toBe(11);
  // 3x3 window, stride 2 on 8: output 3x3, last row and column crossed out (15 cells, 2 lines each)
  await c('pw-reset'); await c('pw-k-3'); await c('pw-s-2');
  expect(await attr(w, 'data-m')).toBe(3);
  expect(await w.locator('svg[data-testid="pw-input"] line.xmark').count()).toBe(30);
  await c('pw-view-grad');
  expect(await w.locator('svg[data-testid="pw-input"] line.xmark').count()).toBe(0);
  // gradient view: average pooling 2x2 stride 2 gives 0.25 on every pixel
  await c('pw-k-2');
  const g = await attr(w, 'data-grad');
  expect(g.flat().every((v: number) => Math.abs(v - 0.25) < 1e-9)).toBe(true);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
});

test('P5.6: pooling widget keyboard selection and phone fit', async ({ page }) => {
  const w = await openPool(page);
  const out = t(w, 'pw-output');
  await out.focus();
  await page.keyboard.press('ArrowDown');
  await expect(out).toHaveAttribute('aria-label', /Selected row 1, column 1 /);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(out).toHaveAttribute('aria-label', /column 3 /);
  await out.locator('rect[data-r="2"][data-c="0"]').click();
  await expect(out).toHaveAttribute('aria-label', /Selected row 2, column 0 /);
  await expect(t(w, 'pw-hint')).toContainText('maximum of its window');
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(fits).toBe(true);
  // switching the window shrinks the output: the selection is clamped
  await t(w, 'pw-k-3').click();
  await t(w, 'pw-s-3').click();
  expect(await attr(w, 'data-m')).toBe(2);
  await expect(out).toHaveAttribute('aria-label', /Selected row 1, column 0 /);
});

test('P5.6: buttons that reach their limit keep focus, and the Row choice survives a change of layer', async ({ page }) => {
  const w = await openRf(page);
  const active = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.getAttribute('data-testid'));
  // the stride of layer 1 is at its minimum: the minus button stays focused and does nothing
  const minus = t(w, 'rf-L1-s-minus');
  await minus.focus();
  await page.keyboard.press('Enter');
  expect(await active()).toBe('rf-L1-s-minus');
  await expect(minus).toHaveAttribute('aria-disabled', 'true');
  expect(await attr(w, 'data-sizes')).toEqual([15, 13, 6, 4]);
  // pushing a plus button to its limit keeps focus on it
  const plus = t(w, 'rf-L1-k-plus');
  await plus.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
  expect(await active()).toBe('rf-L1-k-plus');
  await expect(plus).toHaveAttribute('aria-disabled', 'true');
  await expect(t(w, 'rf-L1-k-val')).toHaveText('5');
  // Row slider: a high row in layer 1, look at layer 3 (fewer rows), come back: the row is still the one chosen
  await t(w, 'rf-look-1').click();
  const rowSlider = w.getByRole('slider', { name: 'Row' });
  await rowSlider.focus();
  await page.keyboard.press('End');
  const high = (await attr(w, 'data-sel'))[1];
  expect(high).toBeGreaterThan(5);
  await t(w, 'rf-look-3').click();
  expect((await attr(w, 'data-sel'))[1]).toBeLessThan(high);
  await t(w, 'rf-look-1').click();
  expect((await attr(w, 'data-sel'))[1]).toBe(high);
  // pooling widget: shift buttons at the limit keep focus
  const pw = await openPool(page);
  const right = t(pw, 'pw-right');
  await right.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
  expect(await active()).toBe('pw-right');
  await expect(right).toHaveAttribute('aria-disabled', 'true');
  expect(await attr(pw, 'data-shift')).toBe(2);
  const reset = t(pw, 'pw-reset');
  await reset.focus();
  await page.keyboard.press('Enter');
  expect(await active()).toBe('pw-reset');
  expect(await attr(pw, 'data-shift')).toBe(0);
  await page.keyboard.press('Enter');
  expect(await active()).toBe('pw-reset');
});

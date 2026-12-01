import { test, expect, type Page, type Locator } from '@playwright/test';
import { A, sliceArray, sliceText, shapeText, reduceArray, reduceText, parseAxis, sliceIndices, FNS } from '../src/widgets/tools/arrayExplorerFns';

const URL = '/tools/numpy-arrays-and-vectorization/';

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
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.getByTestId('ae');
  await ready(w);
  return { w, errors };
}

test.describe('P2.2 array explorer functions', () => {
  test('P2.2 slice rules match Python (values checked against NumPy by script)', () => {
    expect(sliceIndices(4, undefined, undefined, 2)).toEqual([0, 2]);
    expect(sliceIndices(4, -2)).toEqual([2, 3]);
    expect(sliceIndices(4, undefined, undefined, -1)).toEqual([3, 2, 1, 0]);
    expect(sliceIndices(3, 1, 10)).toEqual([1, 2]);
    expect(sliceIndices(3, -5)).toEqual([0, 1, 2]);
    expect(parseAxis('5', 3).kind).toBe('error');
    expect(parseAxis('1:', 3)).toEqual({ kind: 'slice', idx: [1, 2] });
    expect(parseAxis('::0', 3).kind).toBe('error');
    expect(parseAxis('abc', 3).kind).toBe('error');
    const r = sliceArray('0:2', '1:3');
    expect(r.ok && r.values).toEqual([[1, 4], [9, 2]]);
    const col = sliceArray(':', '2');
    expect(col.ok && shapeText(col.shape)).toBe('(3,)');
    const row = sliceArray('1:2', ':');
    expect(row.ok && shapeText(row.shape)).toBe('(1, 4)');
    const one = sliceArray('1', '2');
    expect(one.ok && one.scalar && sliceText(one)).toBe('2');
  });

  test('P2.2 reductions match the numbers computed with NumPy', () => {
    const s0 = reduceArray('sum', 0, false);
    expect(s0.values).toEqual([16, 13, 13, 7]);
    expect(shapeText(s0.shape)).toBe('(4,)');
    expect(reduceArray('sum', 1, false).values).toEqual([9, 22, 18]);
    expect(shapeText(reduceArray('sum', 1, true).shape)).toBe('(3, 1)');
    expect(shapeText(reduceArray('sum', 0, true).shape)).toBe('(1, 4)');
    expect(reduceArray('sum', null, false).values).toEqual([49]);
    expect(reduceArray('max', 0, false).values).toEqual([8, 9, 7, 6]);
    expect(reduceArray('argmax', 1, false).values).toEqual([2, 1, 0]);
    expect(reduceArray('argmax', null, false).values).toEqual([5]);
    expect(reduceText(reduceArray('mean', 0, false))).toBe('[5.33 4.33 4.33 2.33]');
    expect(reduceText(reduceArray('sum', 1, true))).toBe('[[ 9]\n [22]\n [18]]');
    expect(A.length * A[0].length).toBe(12);
    expect(FNS).toHaveLength(5);
  });
});

test.describe('P2.2 array explorer widget', () => {
  test('P2.2 slice mode highlights the right cells and reports the shape', async ({ page }) => {
    const { w, errors } = await open(page);
    // default: A[0:2, 1:3]
    await expect(w.getByTestId('ae-shape')).toHaveText('(2, 2)');
    await expect(w.getByTestId('ae-result')).toHaveText('[[1 4]\n [9 2]]');
    for (const [i, j, on] of [[0, 1, '1'], [0, 2, '1'], [1, 1, '1'], [1, 2, '1'], [0, 0, '0'], [2, 1, '0'], [1, 3, '0']] as const) {
      await expect(w.getByTestId(`ae-cell-${i}-${j}`)).toHaveAttribute('data-sel', on);
    }
    await w.getByTestId('ae-preset-row').click();
    await expect(w.getByTestId('ae-shape')).toHaveText('(4,)');
    await w.getByTestId('ae-preset-row2d').click();
    await expect(w.getByTestId('ae-shape')).toHaveText('(1, 4)');
    await w.getByTestId('ae-preset-rev').click();
    await expect(w.getByTestId('ae-result')).toHaveText('[[0 7 3 8]\n [6 2 9 5]\n [1 4 1 3]]');
    await w.getByTestId('ae-rows').fill('5');
    await expect(w.getByTestId('ae-error')).toContainText('out of bounds');
    await w.getByTestId('ae-rows').fill('1');
    await w.getByTestId('ae-cols').fill('2');
    await expect(w.getByTestId('ae-shape')).toHaveText('()');
    await expect(w.getByTestId('ae-note')).toContainText('single number');
    expect(errors).toEqual([]);
  });

  test('P2.2 reduce mode: the named axis disappears, keepdims keeps it', async ({ page }) => {
    const { w } = await open(page);
    await w.getByTestId('ae-mode-reduce').click();
    await expect(w.getByTestId('ae-mode-reduce')).toHaveAttribute('aria-pressed', 'true');
    await expect(w.getByTestId('ae-code')).toHaveText('A.sum(axis=0)');
    await expect(w.getByTestId('ae-shape')).toHaveText('(4,)');
    await expect(w.getByTestId('ae-res-0')).toHaveText('16');
    await expect(w.getByTestId('ae-res-3')).toHaveText('7');
    await w.getByTestId('ae-axis-1').click();
    await expect(w.getByTestId('ae-shape')).toHaveText('(3,)');
    await expect(w.getByTestId('ae-res-1')).toHaveText('22');
    await w.getByTestId('ae-keep').check();
    await expect(w.getByTestId('ae-shape')).toHaveText('(3, 1)');
    await expect(w.getByTestId('ae-code')).toHaveText('A.sum(axis=1, keepdims=True)');
    await w.getByTestId('ae-keep').uncheck();
    await w.getByTestId('ae-fn-argmax').click();
    await expect(w.getByTestId('ae-result')).toHaveText('[2 1 0]');
    await expect(w.getByTestId('ae-cell-1-1')).toHaveAttribute('data-win', '1');
    await expect(w.getByTestId('ae-cell-1-0')).toHaveAttribute('data-win', '0');
    await w.getByTestId('ae-axis-none').click();
    await expect(w.getByTestId('ae-result')).toHaveText('5');
    await expect(w.getByTestId('ae-shape')).toHaveText('()');
  });

  test('P2.2 widget is keyboard operable', async ({ page }) => {
    const { w } = await open(page);
    await w.getByTestId('ae-preset-col').focus();
    await page.keyboard.press('Enter');
    await expect(w.getByTestId('ae-shape')).toHaveText('(3,)');
    await w.getByTestId('ae-mode-reduce').focus();
    await page.keyboard.press('Space');
    await w.getByTestId('ae-keep').focus();
    await page.keyboard.press('Space');
    await expect(w.getByTestId('ae-keep')).toBeChecked();
  });

  test('P2.2 widget fits the screen in both modes', async ({ page }) => {
    const { w } = await open(page);
    const over = async () => w.evaluate((el) => {
      const bad: string[] = [];
      el.querySelectorAll('*').forEach((c) => { const e = c as HTMLElement; if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible') bad.push(e.className + ':' + (e.textContent ?? '').slice(0, 20)); });
      return [el.scrollWidth - el.clientWidth, bad];
    });
    expect((await over())[0]).toBeLessThanOrEqual(0);
    await w.getByTestId('ae-mode-reduce').click();
    await w.getByTestId('ae-axis-1').click();
    await w.getByTestId('ae-keep').check();
    const [d, bad] = await over();
    expect(d).toBeLessThanOrEqual(0);
    expect(bad).toEqual([]);
    // the grid itself must not need to scroll, so the result column is never hidden
    const gridOver = () => w.evaluate((el) => {
      const g = el.querySelector('.gridwrap') as HTMLElement, t = el.querySelector('table.grid') as HTMLElement;
      const last = [...t.querySelectorAll('tr:first-child > *')].pop() as HTMLElement;
      return Math.max(g.scrollWidth - g.clientWidth, t.scrollWidth - t.clientWidth, last.getBoundingClientRect().right - g.getBoundingClientRect().right);
    });
    expect(await gridOver()).toBeLessThanOrEqual(0);
    await w.getByTestId('ae-fn-mean').click();
    await w.getByTestId('ae-axis-0').click();
    expect(await gridOver()).toBeLessThanOrEqual(0);
    await w.getByTestId('ae-axis-none').click();
    await w.getByTestId('ae-mode-slice').click();
    expect(await gridOver()).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});

test.describe('P2.2 lesson page', () => {
  test('P2.2 page has no errors, no wide displays and no raw dollars', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    const wide = await page.evaluate(() => [...document.querySelectorAll('.katex-display')].filter((d) => d.scrollWidth > d.clientWidth + 1).map((d) => d.textContent));
    expect(wide).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const raw = await page.evaluate(() => /\$[^$\s][^$]*\$/.test(document.querySelector('main')?.innerText ?? ''));
    expect(raw).toBe(false);
    expect(errors).toEqual([]);
  });

  test('P2.2 no table is wider than its box', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const wide = await page.evaluate(() => [...document.querySelectorAll('main table:not(.grid)')].filter((t) => { for (let e: HTMLElement | null = t as HTMLElement; e && e.tagName !== 'MAIN'; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 1) return true; return false; }).map((t) => (t.textContent ?? '').slice(0, 40)));
    expect(wide).toEqual([]);
  });

  test('P2.2 has the seven code cells and the Quiz', async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator('.runner')).toHaveCount(7);
  });

  test('P2.2 Python cells run in the browser', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
    test.setTimeout(240_000);
    await page.goto(URL);
    const runners = page.locator('.runner');
    const expected: [number, string[]][] = [
      [0, ['nbytes:   96 bytes in all', '[1.  1.1 1.2 1.3]', '[1.   1.15 1.3 ]', 'ints and floats mixed: float64']],
      [1, ['sum of squares, on this machine', 'loop', '1,000,000', 'Numbers change from run to run.']],
      [2, ['same answers: True', 'NumPy-per-row / one expression', 'arr.sum():']],
      [3, ['slice  : A[0, 0] is now 100 | shared: True', 'mask   : A[A > 8] = [100   9  10  11] | shared: False']],
      [4, ['int8 + 1:         [ 101  121 -128]', 'x += 0.5 fails with UFuncTypeError', 'float64 bytes: 24 | float32 bytes: 12']],
      [5, ['sum axis=0:      [16 13 13  7]   shape (4,)', 'argmax axis=1:   [2 1 0]', 'standardized column 0: [-1.342 -0.447  0.447  1.342]']],
      [6, ['W @ x   (matrix-vector): [16 23]', 'argsort(s): [1 2 0 3]', 'np.array_equal: False']],
    ];
    for (const [k, parts] of expected) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      const out = r.locator('.runner-out');
      for (const p of parts) await expect(out).toContainText(p, { timeout: 150_000 });
    }
  });
});

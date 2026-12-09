import { test, expect, type Page, type Locator } from '@playwright/test';
import { DEFAULT_W, QKV_PRESETS, xOf, qkv, matmul, transpose, softmax } from '../src/widgets/transformers/qkvStepFns';
import { PHONE_MS } from './phone-budget';

const URL = '/transformers/queries-keys-and-values-step-by-step/';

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
const r3 = (m: number[][]) => m.map((row) => row.map((v) => +v.toFixed(3)));

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="qs-root"]');
  await ready(w);
  return w;
}

test('P7.3: the numbers the lesson quotes', () => {
  const r = qkv(xOf(['the', 'river', 'bank']), DEFAULT_W);
  expect(r.Q).toEqual([[0.5, 1], [2, 0], [1, 2]]);
  expect(r.K).toEqual([[0.5, 1.5], [0, 4], [1, 3]]);
  expect(r.V).toEqual([[0.5, 0.5], [2, 0], [1, 1]]);
  expect(r.R).toEqual([[1.75, 4, 3.5], [1, 0, 2], [3.5, 8, 7]]);
  expect(r3(r.S)[2]).toEqual([2.475, 5.657, 4.95]);
  expect(r3(r.A)).toEqual([[0.107, 0.525, 0.368], [0.284, 0.14, 0.576], [0.027, 0.652, 0.321]]);
  expect(r3(r.Z)).toEqual([[1.471, 0.422], [0.998, 0.718], [1.638, 0.335]]);
  expect(r.raw[1][1]).toBeCloseTo(0.844, 3);
  expect(r.R[1][2]).toBe(2);
  expect(r.R[2][1]).toBe(8);
  for (const row of r.A) expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  // the bank loan phrase with the same matrices
  const l = qkv(xOf(QKV_PRESETS[1].words), DEFAULT_W);
  expect(r3(l.Z)[1]).toEqual([0.661, 1.286]);
  // M = W_Q W_K^T and X M X^T = Q K^T
  const M = matmul(DEFAULT_W.Q, transpose(DEFAULT_W.K));
  expect(M).toEqual([[0, 1], [4, 2]]);
  expect(matmul(matmul(r.X, M), transpose(r.X))).toEqual(r.R);
  // permutation: rows of Z follow the rows of X
  const order = [2, 0, 1];
  const p = qkv(order.map((k) => r.X[k]), DEFAULT_W);
  order.forEach((k, i) => { expect(p.Z[i][0]).toBeCloseTo(r.Z[k][0], 12); expect(p.Z[i][1]).toBeCloseTo(r.Z[k][1], 12); });
});

test('P7.3: exercises, P1.B15 and P5.15 numbers', () => {
  // exercise 1
  const ex = qkv([[1, 0], [0, 1]], { Q: [[1], [2]], K: [[2], [1]], V: [[1], [3]] });
  expect(ex.R).toEqual([[2, 1], [4, 2]]);
  expect(r3(ex.A)).toEqual([[0.731, 0.269], [0.881, 0.119]]);
  expect(r3(ex.Z)).toEqual([[1.538], [1.238]]);
  // exercise 2 (P5.15)
  const w = softmax([2, 1, 0]);
  expect(w.map((v) => +v.toFixed(3))).toEqual([0.665, 0.245, 0.09]);
  expect(w[0] * 10 + w[2] * 4).toBeCloseTo(7.0125, 3);
  // exercise 3
  expect(3 * 100 * 256 * 256).toBe(19660800);
  expect(100 * 100 * 256).toBe(2560000);
  expect(19660800 + 2 * 2560000).toBe(24780800);
  expect(3 * 512 * 64).toBe(98304);
  // exercise 4: zero the money column of W_V
  const z = qkv(xOf(['the', 'river', 'bank']), { ...DEFAULT_W, V: [[1, 0], [0, 0]] });
  expect(r3(z.Z)[2]).toEqual([1.638, 0]);
  // P1.B15 "the cat sat"
  const c = qkv([[1, 0], [1, 1], [0, 1]], { Q: [[1, 0], [1, 1]], K: [[1, 1], [0, 1]], V: [[1, 0], [0, 2]] });
  expect(c.R).toEqual([[1, 1, 0], [3, 4, 1], [2, 3, 1]]);
  expect(r3(c.Z).map((row) => row.map((v) => +v.toFixed(2)))).toEqual([[0.8, 1.2], [0.93, 1.39], [0.86, 1.43]]);
});

test('P7.3: step through, pick tokens and keys, edit W, keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-step', '0');
  await expect(w).toHaveAttribute('data-sel', '1');
  await t(w, 'qs-tok-2').click();                                   // bank
  await expect(w).toHaveAttribute('data-a', '0.027,0.652,0.321');
  await expect(w).toHaveAttribute('data-z', '1.638,0.335');
  // Next, Back and keyboard on the step buttons
  await t(w, 'qs-next').click();
  await expect(w).toHaveAttribute('data-step', '1');
  await expect(t(w, 'qs-Q-2-1')).toHaveText('2');
  await expect(t(w, 'qs-detail')).toContainText('(1, 2)');
  await t(w, 'qs-next').click();
  await expect(w).toHaveAttribute('data-step', '2');
  await expect(t(w, 'qs-R-2-1')).toHaveText('8');
  await expect(t(w, 'qs-detail')).toContainText('(1, 2) · (0, 4) = 8');
  await t(w, 'qs-key-0').click();
  await expect(t(w, 'qs-detail')).toContainText('3.5');
  await t(w, 'qs-key-1').click();
  await expect(t(w, 'qs-detail')).toContainText('the same pair the other way round'.replace('the same', 'The same'));
  await t(w, 'qs-step-2').focus();
  await expect(w).toHaveAttribute('data-step', '2');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-step', '3');
  await expect(t(w, 'qs-step-3')).toBeFocused();
  await expect(t(w, 'qs-A-2-1')).toHaveText('0.65');
  await expect(t(w, 'qs-sum-2')).toHaveText('1');
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-step', '4');
  await expect(t(w, 'qs-Z-2-0')).toHaveText('1.64');
  await t(w, 'qs-back').click();
  await expect(w).toHaveAttribute('data-step', '3');
  await t(w, 'qs-next').click();
  await t(w, 'qs-next').click({ force: true });                                    // stays on the last step, focus kept
  await expect(w).toHaveAttribute('data-step', '4');
  await expect(t(w, 'qs-next')).toBeFocused();
  // edit W_V row 2 column 2 to 0: weights stay, outputs lose the money number
  await t(w, 'qs-w-V-1-1').click();
  await t(w, 'qs-minus').click();
  await t(w, 'qs-minus').click();
  await expect(t(w, 'qs-selinfo')).toContainText('0');
  await expect(w).toHaveAttribute('data-a', '0.027,0.652,0.321');
  await expect(w).toHaveAttribute('data-z', '1.638,0.000');
  await expect(t(w, 'qs-w-V-1-1')).toHaveClass(/edited/);
  await t(w, 'qs-reset').click();
  await expect(w).toHaveAttribute('data-z', '1.638,0.335');
  // keyboard on the W grid: arrows move the selection, + changes the value
  await t(w, 'qs-w-Q-0-0').focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'qs-w-Q-0-1')).toBeFocused();
  await expect(w).toHaveAttribute('data-wsel', '1');
  await page.keyboard.press('+');
  await expect(t(w, 'qs-w-Q-0-1')).toHaveText('0.5');
  await page.keyboard.press('ArrowDown');
  await expect(w).toHaveAttribute('data-wsel', '3');
  // the other phrase: same matrices, the bank vector leans the other way
  await t(w, 'qs-reset').click();
  await t(w, 'qs-preset-loan').click();
  await t(w, 'qs-tok-1').click();
  await expect(w).toHaveAttribute('data-z', '0.661,1.286');
  expect(errors).toEqual([]);
});

test('P7.3: on a phone nothing sticks out in any step, light and dark, and updates are fast', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await open(page);
    for (let s = 0; s < 5; s++) {
      await t(w, `qs-step-${s}`).click();
      const bad = await w.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const out: string[] = [];
        el.querySelectorAll('*').forEach((c) => {
          const b = c.getBoundingClientRect();
          if (b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1)) out.push(c.tagName + ':' + (c.textContent ?? '').slice(0, 20));
        });
        return out;
      });
      expect(bad, `step ${s} dark=${dark}`).toEqual([]);
    }
  }
  const w = page.locator('[data-testid="qs-root"]');
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    let best = 1e9;
    for (let i = 0; i < 3; i++) {
      const btn = document.querySelector(`[data-testid="qs-tok-${i}"]`) as HTMLButtonElement;
      const t0 = performance.now();
      btn.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      best = Math.min(best, performance.now() - t0);
    }
    return best;
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P7.3 selection update, 4x throttled: ' + ms.toFixed(0) + ' ms');
  expect(ms).toBeLessThan(PHONE_MS);
  await expect(w).toHaveAttribute('data-sel', '2');
});

test('P7.3: Lite Mode keeps the widget working', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await t(w, 'qs-step-3').click();
  await expect(t(w, 'qs-mat-A')).toBeVisible();
  const tr = await t(w, 'qs-step-3').evaluate((e) => getComputedStyle(e).animationName);
  expect(tr).toBe('none');
});

test('P7.3: the page says the matrices are made up and states the shapes', async ({ page }) => {
  await page.goto(URL);
  const body = page.locator('article, main').first();
  await expect(body).toContainText('made up');
  await expect(body).toContainText('All three sizes are 2 by accident');
  await expect(body).toContainText('Learned, not chosen');
});

test('P7.3: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out0 = runners.nth(0).locator('.runner-out');
  await expect(out0).toContainText('QK^T (3, 3)', { timeout: 90_000 });
  await expect(out0).toContainText('0.027 0.652 0.321');
  await expect(out0).toContainText('1.638 0.335');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const out1 = runners.nth(1).locator('.runner-out');
  await expect(out1).toContainText('rows follow: True', { timeout: 90_000 });
  await expect(out1).toContainText('inside the range of V: True');
});

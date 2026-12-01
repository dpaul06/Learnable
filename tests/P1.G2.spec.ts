import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/numerical-computing/numerical-stability/';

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
  const w = page.locator('.sss');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const C = (w: Locator) => w.getByRole('slider', { name: /^c: added to every logit/ });

test('P1.G2: c = 0 gives the same probabilities in the naive and stable columns', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const [i, v] of ['0.09003', '0.2447', '0.6652'].entries()) {
    await expect(t(w, `sss-naive-${i}`)).toHaveText(v);
    await expect(t(w, `sss-stable-${i}`)).toHaveText(v);
  }
  await expect(t(w, 'sss-verdict')).toContainText('agrees');
  expect(errors).toEqual([]);
});

test('P1.G2: 64-bit, c = 1000 overflows to NaN while the stable column is unchanged; c = −1000 underflows', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sss-c-1000').click();
  await expect(t(w, 'sss-exp-0')).toHaveText('inf');
  await expect(t(w, 'sss-naive-0')).toHaveText('NaN');
  await expect(t(w, 'sss-stable-2')).toHaveText('0.6652');
  await expect(t(w, 'sss-verdict')).toContainText('Overflow');
  await t(w, 'sss-c--1000').click();
  await expect(t(w, 'sss-exp-0')).toHaveText('0');
  await expect(t(w, 'sss-naive-1')).toHaveText('NaN');
  await expect(t(w, 'sss-verdict')).toContainText('Underflow');
  await expect(t(w, 'sss-stable-0')).toHaveText('0.09003');
});

test('P1.G2: the break points are 707 (64-bit), 86 (32-bit) and 8 and 9 (16-bit)', async ({ page }) => {
  const w = await open(page);
  await C(w).fill('706');
  await expect(t(w, 'sss-verdict')).toContainText('agrees');
  await C(w).fill('707');
  await expect(t(w, 'sss-verdict')).toContainText('Overflow');
  await expect(t(w, 'sss-exp-2')).toHaveText('inf');
  await expect(t(w, 'sss-naive-2')).toHaveText('NaN');
  await t(w, 'sss-prec-fp32').click();
  await C(w).fill('85');
  await expect(t(w, 'sss-verdict')).toContainText('agrees');
  await C(w).fill('86');
  await expect(t(w, 'sss-exp-2')).toHaveText('inf');
  await t(w, 'sss-prec-fp16').click();
  await C(w).fill('8');
  await expect(t(w, 'sss-verdict')).toContainText('sum');
  await expect(t(w, 'sss-naive-0')).toHaveText('0');
  await C(w).fill('9');
  await expect(t(w, 'sss-naive-0')).toHaveText('0');
  await expect(t(w, 'sss-naive-2')).toHaveText('NaN');
  await C(w).fill('-19');
  await expect(t(w, 'sss-verdict')).toContainText('Underflow');
});

test('P1.G2: the slider works by keyboard', async ({ page }) => {
  const w = await open(page);
  await C(w).focus();
  await C(w).press('End');
  await expect(t(w, 'sss-naive-0')).toHaveText('NaN');
  await C(w).press('Home');
  await expect(t(w, 'sss-verdict')).toContainText('Underflow');
});

test('P1.G2: the first code cell shows NaN for the naive softmax and the stable result', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const a = page.locator('.runner').filter({ hasText: 'the naive softmax breaks' });
  await ready(a);
  await a.getByRole('button', { name: /Run/ }).click();
  await expect(a.locator('.runner-out')).toContainText('naive : [nan nan nan]', { timeout: 90_000 });
  await expect(a.locator('.runner-out')).toContainText('stable: [0.09   0.2447 0.6652]');
  await expect(a.locator('.runner-out')).toContainText('stable: [0.6652 0.2447 0.09  ]');
  const b = page.locator('.runner').filter({ hasText: 'log-sum-exp, log-softmax' });
  await ready(b);
  await b.getByRole('button', { name: /Run/ }).click();
  await expect(b.locator('.runner-out')).toContainText('log-sum-exp: 1002.4076', { timeout: 90_000 });
  await expect(b.locator('.runner-out')).toContainText('log-softmax: [-2.4076 -1.4076 -0.4076]');
  await expect(b.locator('.runner-out')).toContainText('-inf');
  const c = page.locator('.runner').filter({ hasText: 'log1p, expm1' });
  await ready(c);
  await c.getByRole('button', { name: /Run/ }).click();
  await expect(c.locator('.runner-out')).toContainText('product of 1100 halves: 0.0', { timeout: 90_000 });
  await expect(c.locator('.runner-out')).toContainText('-762.46');
  expect(errors).toEqual([]);
});

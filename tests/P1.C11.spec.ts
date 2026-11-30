import { test, expect, type Page, type Locator } from '@playwright/test';
import { EXPRS, makeModel, evaluate, numericGrad, maxDiff, type SizeKey } from '../src/widgets/calculus/matcalc';

const URL = '/math/calculus/matrix-calculus-for-ml/';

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
const num = (s: string | null) => parseFloat((s ?? '').replace('−', '-'));
const ex = (k: string) => EXPRS.find((e) => e.key === k)!;
const lessonSizes = (k: string) => {
  const e = ex(k);
  const sz: Record<SizeKey, number> = { n: 3, m: 2, N: 2, d: 2 };
  for (const s of e.sizes) sz[s.key] = e.lesson[s.key] ?? sz[s.key];
  return sz;
};
const lesson = (k: string, extra: Partial<{ sym: boolean; avg: boolean }> = {}) =>
  makeModel(ex(k), lessonSizes(k), 1, { lesson: true, sym: false, avg: false, ...extra });
const near = (a: number[], b: number[]) => {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 4));
};

test('P1.C11 maths: the lesson numbers of every rule', () => {
  near(lesson('wx_x').grad.d, [-2, -1, 0]);
  near(lesson('wx_w').grad.d, [2, 0, -2, -1, 0, 1]);
  near(lesson('bw').grad.d, [2, 0, -2, 1, 1, 1]);
  near(lesson('bx').grad.d, [-2, -1, 0, 4, 5, 6]);
  near(lesson('bb').grad.d, [2, 0]);
  near(lesson('lin').grad.d, [2, -1, 3]);
  near(lesson('sq').grad.d, [6, 8]);
  near(lesson('norm').grad.d, [0.6, 0.8]);
  near(lesson('quad').grad.d, [6, 13]);
  near(lesson('ls').grad.d, [-30, -12]);
  near(lesson('ls', { avg: true }).grad.d, [-10, -4]);
  near(lesson('sm').grad.d, [0.090031, 0.244728, -0.334759]);
  near(lesson('elem').grad.d, [0.196612, -0.235004]);
  // the mistakes quoted in the lesson
  near(lesson('quad').bug.result!.d, [8, 12]);
  expect(lesson('wx_x').bug.result).toBeNull();
  expect(lesson('wx_w').bug.result).toMatchObject({ r: 3, c: 2 });
  expect(lesson('bw').bug.result).toMatchObject({ r: 3, c: 2 });
  expect(lesson('bb').bug.result).toMatchObject({ r: 2, c: 1 });
  // sum of squares of the P0.2 data and the sigmoid layer's backward numbers
  const ls = lesson('ls');
  expect(ls.f(ls.wrt)).toBeCloseTo(18, 9);
  expect(lesson('ls', { avg: true }).f(ls.wrt)).toBeCloseTo(6, 9);
  expect(lesson('quad').f(lesson('quad').wrt)).toBeCloseTo(16, 9);
  expect(lesson('sm').f(lesson('sm').wrt)).toBeCloseTo(0.4076, 4);
});

test('P1.C11 maths: every formula equals its central difference at many sizes and numbers', () => {
  let checked = 0;
  for (const e of EXPRS) {
    const grid = (i: number): Record<SizeKey, number>[] => {
      const specs = e.sizes;
      let out: Record<SizeKey, number>[] = [{ n: 3, m: 2, N: 2, d: 2 }];
      for (const s of specs) {
        const next: Record<SizeKey, number>[] = [];
        for (const base of out) for (let v = s.min; v <= s.max; v++) next.push({ ...base, [s.key]: v });
        out = next;
      }
      void i;
      return out;
    };
    for (const sz of grid(0)) {
      for (let seed = 1; seed <= 3; seed++) {
        for (const sym of [false, true]) for (const avg of [false, true]) {
          const m = makeModel(e, sz, seed, { lesson: false, sym, avg });
          expect(m.grad.r, `${e.key} rows`).toBe(m.wrt.r);
          expect(m.grad.c, `${e.key} cols`).toBe(m.wrt.c);
          expect(maxDiff(m.grad, numericGrad(m.f, m.wrt)), `${e.key} ${JSON.stringify(sz)} seed ${seed}`).toBeLessThan(1e-6);
          const ok = evaluate(m, false);
          expect(ok.state).toBe('ok');
          const bug = evaluate(m, true);
          expect(['bug-shape', 'bug-numbers', 'bug-harmless']).toContain(bug.state);
          if (bug.state === 'bug-shape') expect(bug.maxErr).toBeNull();
          if (bug.state !== 'bug-shape') expect(bug.shown!.r === m.wrt.r && bug.shown!.c === m.wrt.c).toBe(true);
          checked++;
        }
      }
    }
  }
  expect(checked).toBeGreaterThan(1000);
});

test('P1.C11 maths: when a mistake is caught by the shape, by the numbers, or not at all', () => {
  const bugState = (k: string, sz: Partial<Record<SizeKey, number>>, o: Partial<{ sym: boolean; lesson: boolean }> = {}, seed = 1) =>
    evaluate(makeModel(ex(k), { n: 3, m: 2, N: 2, d: 2, ...sz }, seed, { lesson: false, sym: false, avg: false, ...o }), true).state;
  // W g needs a square W
  expect(bugState('wx_x', { n: 3, m: 2 })).toBe('bug-shape');
  expect(bugState('wx_x', { n: 3, m: 3 })).toBe('bug-numbers');
  expect(bugState('wx_x', { n: 1, m: 1 })).toBe('bug-harmless');
  // x g^T needs a square W to keep its shape
  expect(bugState('wx_w', { n: 3, m: 2 })).toBe('bug-shape');
  expect(bugState('wx_w', { n: 2, m: 2 })).toBe('bug-numbers');
  // 2Ax is right for a symmetric A and for n = 1
  expect(bugState('quad', { n: 3 })).toBe('bug-numbers');
  expect(bugState('quad', { n: 3 }, { sym: true })).toBe('bug-harmless');
  expect(bugState('quad', { n: 1 })).toBe('bug-harmless');
  // a row instead of a column
  expect(bugState('lin', { n: 3 })).toBe('bug-shape');
  expect(bugState('lin', { n: 1 })).toBe('bug-harmless');
  // lost factors and signs never fit
  expect(bugState('sq', { n: 3 })).toBe('bug-numbers');
  expect(bugState('norm', { n: 3 })).toBe('bug-numbers');
  expect(bugState('sm', { n: 3 })).toBe('bug-numbers');
  expect(bugState('elem', { n: 3 })).toBe('bug-numbers');
  // the bias sum along the other axis
  expect(bugState('bb', { N: 3, m: 2 })).toBe('bug-shape');
  expect(bugState('bb', { N: 2, m: 2 })).toBe('bug-numbers');
  // least squares without the transpose
  expect(bugState('ls', { N: 3, d: 2 })).toBe('bug-shape');
  expect(bugState('ls', { N: 3, d: 3 })).toBe('bug-numbers');
  // batch weights XtG needs n = m
  expect(bugState('bw', { N: 2, n: 3, m: 2 })).toBe('bug-shape');
  expect(bugState('bx', { N: 2, n: 3, m: 2 })).toBe('bug-shape');
  expect(bugState('bx', { N: 2, n: 2, m: 2 })).toBe('bug-numbers');
});

test('P1.C11 loads without errors and has no horizontal overflow', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.getByTestId('sc-widget');
  await ready(w);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.C11 shape checker: defaults show the lesson numbers and agree with a central difference', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.getByTestId('sc-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  await expect(t('sc-select')).toHaveValue('wx_x');
  await expect(t('sc-loss')).toContainText('gᵀ(Wx)');
  await expect(t('sc-formula')).toHaveText('∂L/∂x = Wᵀ g');
  await expect(t('sc-shapetext')).toContainText('3×2 · 2×1 → 3×1');
  await expect(t('sc-need')).toContainText('3×1');
  const cells = await t('sc-formula-grid').locator('span').allTextContents();
  expect(cells.map(num)).toEqual([-2, -1, 0]);
  const numeric = await t('sc-numeric-grid').locator('span').allTextContents();
  expect(numeric.map(num)).toEqual([-2, -1, 0]);
  await expect(t('sc-status')).toHaveAttribute('data-state', 'ok');
  await expect(t('sc-status')).toContainText('Shape 3×1 matches x');
  await expect(t('sc-shapes')).toContainText('W');
  await expect(t('sc-shapes')).toContainText('2×3');
  // the numbers used, hidden until opened
  await w.locator('summary').click();
  await expect(t('sc-values')).toContainText('W = [[1, 2, 3], [4, 5, 6]]');
  await expect(t('sc-values')).toContainText('g = (2, −1)');
});

test('P1.C11 shape checker: the stories told in the lesson', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.getByTestId('sc-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  const state = () => t('sc-status').getAttribute('data-state');
  // 2. mistake on: W g is not defined; make W square and the shape fits but the numbers are wrong
  await t('sc-bug').click();
  await expect(t('sc-bug')).toHaveAttribute('aria-pressed', 'true');
  expect(await state()).toBe('bug-shape');
  await expect(t('sc-status')).toContainText('Not defined');
  await expect(t('sc-formula-grid')).toContainText('not defined');
  await t('sc-m-plus').click();
  expect(await t('sc-m').textContent()).toBe('3');
  expect(await state()).toBe('bug-numbers');
  await expect(t('sc-status')).toContainText('shape check passes');
  // 3. gradient for W with x gᵀ: wrong shape, then equal sizes
  await t('sc-select').selectOption('wx_w');
  await expect(t('sc-n')).toHaveText('3');
  await expect(t('sc-m')).toHaveText('2');
  expect(await state()).toBe('bug-shape');
  await expect(t('sc-status')).toContainText('3×2, but W is 2×3');
  await t('sc-n-minus').click();
  expect(await state()).toBe('bug-numbers');
  // turn the mistake off again: ok
  await t('sc-bug').click();
  await expect(t('sc-bug')).toHaveAttribute('aria-pressed', 'false');
  expect(await state()).toBe('ok');
  // 4. x^T A x: 2Ax is wrong, harmless when A is symmetric
  await t('sc-select').selectOption('quad');
  await expect(t('sc-n')).toHaveText('2');
  expect((await t('sc-formula-grid').locator('span').allTextContents()).map(num)).toEqual([6, 13]);
  await t('sc-bug').click();
  expect(await state()).toBe('bug-numbers');
  expect((await t('sc-formula-grid').locator('span').allTextContents()).map(num)).toEqual([8, 12]);
  await t('sc-sym').check();
  expect(await state()).toBe('bug-harmless');
  await expect(t('sc-status')).toContainText('Harmless here');
  await expect(t('sc-status')).toContainText('A is symmetric');
  await expect(t('sc-status')).toContainText('Untick');
  await t('sc-sym').uncheck();
  expect(await state()).toBe('bug-numbers');
  // 5. batch bias: right shape only because N = m
  await t('sc-select').selectOption('bb');
  expect(await state()).toBe('bug-numbers');
  await t('sc-N-plus').click();
  expect(await state()).toBe('bug-shape');
  // sizes respect their limits
  while (await t('sc-N-plus').isEnabled()) await t('sc-N-plus').click();
  await expect(t('sc-N')).toHaveText('4');
  await expect(t('sc-N-plus')).toBeDisabled();
  while (await t('sc-N-minus').isEnabled()) await t('sc-N-minus').click();
  await expect(t('sc-N')).toHaveText('1');
  await expect(t('sc-N-minus')).toBeDisabled();
});

test('P1.C11 shape checker: least squares, average, softmax, and the lesson-numbers and random buttons', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.getByTestId('sc-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  await t('sc-select').selectOption('ls');
  await expect(t('sc-formula')).toHaveText('∂L/∂w = 2 Xᵀ (Xw − y)');
  expect((await t('sc-formula-grid').locator('span').allTextContents()).map(num)).toEqual([-30, -12]);
  await t('sc-avg').check();
  await expect(t('sc-formula')).toHaveText('∂L/∂w = (2/N) Xᵀ (Xw − y)');
  expect((await t('sc-formula-grid').locator('span').allTextContents()).map(num)).toEqual([-10, -4]);
  await expect(t('sc-status')).toHaveAttribute('data-state', 'ok');
  await t('sc-select').selectOption('sm');
  expect((await t('sc-formula-grid').locator('span').allTextContents()).map(num)).toEqual([0.09, 0.245, -0.335]);
  // random numbers change the values; the status stays ok; lesson numbers restore them
  await t('sc-new').click();
  const rnd = (await t('sc-formula-grid').locator('span').allTextContents()).map(num);
  expect(rnd).not.toEqual([0.09, 0.245, -0.335]);
  expect(rnd.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 2);
  await expect(t('sc-status')).toHaveAttribute('data-state', 'ok');
  await t('sc-lesson').click();
  expect((await t('sc-formula-grid').locator('span').allTextContents()).map(num)).toEqual([0.09, 0.245, -0.335]);
  // changing a size leaves the lesson numbers
  await t('sc-n-plus').click();
  await expect(t('sc-n')).toHaveText('4');
  await expect(t('sc-formula-grid').locator('span')).toHaveCount(4);
});

test('P1.C11 shape checker: every expression, with and without the mistake, has a consistent display', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.getByTestId('sc-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  const keys = EXPRS.map((e) => e.key);
  for (const k of keys) {
    await t('sc-select').selectOption(k);
    for (const bug of [false, true]) {
      if ((await t('sc-bug').getAttribute('aria-pressed')) !== String(bug)) await t('sc-bug').click();
      const st = await t('sc-status').getAttribute('data-state');
      expect(['ok', 'bug-shape', 'bug-numbers', 'bug-harmless'], `${k} ${bug}`).toContain(st);
      expect(st === 'ok', `${k} ${bug}`).toBe(!bug);
      expect((await t('sc-status').textContent())!.length).toBeGreaterThan(20);
      const m = makeModel(ex(k), lessonSizes(k), 1, { lesson: true, sym: false, avg: false });
      await expect(t('sc-numeric-grid').locator('span')).toHaveCount(m.wrt.d.length);
      await expect(t('sc-need')).toContainText(`${m.wrt.r}×${m.wrt.c}`);
      await expect(w).toHaveAttribute('data-state', st!);
      // nothing wider than the widget at any setting
      expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), `${k} ${bug} overflow`).toBeLessThanOrEqual(0);
    }
    if ((await t('sc-bug').getAttribute('aria-pressed')) === 'true') await t('sc-bug').click();
  }
  // largest sizes: grids wrap instead of overflowing
  await t('sc-select').selectOption('bx');
  for (const id of ['sc-N-plus', 'sc-n-plus', 'sc-m-plus']) while (await t(id).isEnabled()) await t(id).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.C11 shape checker: works by keyboard', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'keyboard focus order is checked on desktop');
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.getByTestId('sc-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  await t('sc-select').focus();
  await page.keyboard.press('ArrowDown');
  await expect(t('sc-select')).toHaveValue('wx_w');
  await t('sc-m-plus').focus();
  await page.keyboard.press('Enter');
  await expect(t('sc-m')).toHaveText('3');
  await page.keyboard.press('Space');
  await expect(t('sc-m')).toHaveText('4');
  await t('sc-bug').focus();
  await page.keyboard.press('Enter');
  await expect(t('sc-bug')).toHaveAttribute('aria-pressed', 'true');
  // every control has a name
  for (const b of await w.getByRole('button').all()) expect(((await b.getAttribute('aria-label')) ?? (await b.textContent()) ?? '').trim().length).toBeGreaterThan(0);
});

test('P1.C11 shape checker: dark mode and Lite Mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.getByTestId('sc-widget');
  await ready(w);
  await w.getByTestId('sc-bug').click();
  await expect(w.getByTestId('sc-status')).toHaveAttribute('data-state', 'bug-shape');
  const bg = await w.getByTestId('sc-formula-box').evaluate((el) => getComputedStyle(el).backgroundColor);
  const m = bg.match(/\d+/g)!.map(Number);
  expect((m[0] + m[1] + m[2]) / 3, 'dark background').toBeLessThan(110);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('P1.C11 lesson text: key numbers and sections are on the page', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const text = await page.locator('main').innerText();
  for (const s of ['Two layout conventions and one habit', 'The cheat sheet', 'Dense layer, from components', 'Verifying a gradient numerically', 'Common shape bugs', 'Exercises']) {
    expect(text).toContain(s);
  }
  expect(await page.locator('.katex-error').count()).toBe(0);
});

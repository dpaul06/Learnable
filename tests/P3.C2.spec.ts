import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/ml/unsupervised-learning/gaussian-mixtures-and-em/';
const expected: { id: string; k: number; seed: number; resp0: number[]; ll: number[]; params: { pi: number[]; mu: number[][]; cov: number[][] }[] }[] =
  JSON.parse(readFileSync('tests/data/P3.C2-expected.json', 'utf8'));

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

async function widget(page: Page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.getByTestId('gm-widget');
  await ready(w);
  return w;
}
const t = (page: Page, id: string) => page.getByTestId(id);
const attr = async (page: Page, name: string) => (await t(page, 'gm-widget').getAttribute(name)) ?? '';
const ll = async (page: Page) => parseFloat(await attr(page, 'data-ll'));

async function setup(page: Page, preset: string, k: number | null, seed: number) {
  await widget(page);
  await t(page, `gm-preset-${preset}`).click();
  if (k !== null) await page.getByLabel('Number of components k').fill(String(k));
  for (let s = 1; s < seed; s++) await t(page, 'gm-new').click();
  await expect(t(page, 'gm-seed')).toHaveText(String(seed));
}

const close = (a: number[], b: number[], tol = 2e-5) => {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(tol));
};

test.describe('P3.C2 Gaussian mixtures and EM', () => {
  test('P3.C2 the lesson page loads with its sections, quiz and no sideways overflow', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Gaussian mixtures and EM');
    for (const h of ['Hard and soft clustering', 'A mixture as a story', 'The likelihood, and why it is hard', 'EM: guess softly, then refit',
      'A tiny example by hand', 'Watch the ellipses fit', 'What EM guarantees', 'When a component collapses', 'k-means is a limit of EM',
      'Covariance types', 'Choosing the number of components', 'Using a fitted mixture', 'Try it', 'Exercises']) {
      await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    expect(await page.locator('.quiz, [data-quiz]').count()).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('P3.C2 the numbers the text quotes are on the page, and earlier promises are kept', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const body = (await page.locator('main').textContent()) ?? '';
    for (const w of ['−14.09', '−7.30', '0.5927', '0.4073', '2.5103', '6.4352', '3.2337', '3.9821', '−11.9528', '−11.6391', '−11.1792', '−10.8829',
      '−11.64', '−10.81', '−8.54', '−6.24', '1990.5', '263', '−282.68', '−335.4', '−322.04', '−11.7873', 'P1.D6', 'P1.D7', 'P1.D10', 'P3.B2', 'P3.C1',
      'P3.C5', 'P3.C3', 'P8.3']) {
      expect(body).toContain(w);
    }
  });

  test('P3.C2 the code cells carry the expected output that the text shows', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const body = (await page.locator('main').textContent()) ?? '';
    for (const w of ['iteration 1: log-likelihood -11.9528', 'r for x=4: [0.5927 0.4073]', 'pi [0.5648 0.4352] mu [2.2304 7.2152] var [1.4721 1.1503]',
      'iterations: 27', 'final log-likelihood: -946.74', 'never decreased: True', 'with a variance floor of 0.01: -10.81',
      'k=3  BIC  1990.5', 'log density of three points: [ -2.05  -5.49 -60.46]']) {
      expect(body).toContain(w);
    }
  });

  test('P3.C2 widget: starts as a guess, then E and M steps follow the NumPy reference exactly', async ({ page }) => {
    test.setTimeout(120000);
    const errors = watchErrors(page);
    const cases: [string, number | null, number][] = [
      ['round', null, 1], ['elongated', null, 1], ['stripes', null, 1], ['stripes', null, 5], ['round', 5, 1], ['round', 1, 1],
    ];
    for (const [preset, k, seed] of cases) {
      const ex = expected.find((e) => e.id === preset && e.seed === seed && (k === null ? true : e.k === k))!;
      expect(ex).toBeTruthy();
      await setup(page, preset, k, seed);
      expect(await attr(page, 'data-k')).toBe(String(ex.k));
      expect(await attr(page, 'data-phase')).toBe('init');
      expect(Math.abs((await ll(page)) - ex.ll[0])).toBeLessThan(2e-5);
      for (let it = 0; it < 12; it++) {
        await t(page, 'gm-e').click();
        expect(await attr(page, 'data-phase')).toBe('e');
        expect(Math.abs((await ll(page)) - ex.ll[it])).toBeLessThan(2e-5);
        if (it === 0) close(JSON.parse(await attr(page, 'data-resp')), ex.resp0, 5e-5);
        await t(page, 'gm-m').click();
        expect(await attr(page, 'data-iter')).toBe(String(it + 1));
        const p = JSON.parse(await attr(page, 'data-params'));
        const q = ex.params[it];
        close(p.pi, q.pi, 5e-5);
        close(p.mu.flat(), q.mu.flat(), 5e-5);
        close(p.cov.flat(), q.cov.flat(), 5e-5);
        expect(Math.abs((await ll(page)) - ex.ll[it + 1])).toBeLessThan(2e-5);
        // converged runs stop changing; the button state may then differ, so stop early
        if (await t(page, 'gm-widget').getAttribute('data-converged') === 'true') break;
      }
    }
    expect(errors).toEqual([]);
  });

  test('P3.C2 widget: the log-likelihood never goes down (up to the variance floor effect) and the plot has no NaN', async ({ page }) => {
    await setup(page, 'stripes', null, 1);
    let prev = await ll(page);
    for (let it = 0; it < 10; it++) {
      await t(page, 'gm-e').click();
      await t(page, 'gm-m').click();
      const cur = await ll(page);
      expect(cur).toBeGreaterThanOrEqual(prev - 1e-4);
      prev = cur;
    }
    await expect(t(page, 'gm-widget')).not.toContainText(/NaN|Infinity|∞/);
  });

  test('P3.C2 widget: jump to convergence reaches the numbers the lesson quotes', async ({ page }) => {
    await setup(page, 'round', null, 1);
    await t(page, 'gm-jump').click();
    await expect(t(page, 'gm-ll')).toHaveText('−302.78');
    expect(await attr(page, 'data-iter')).toBe('5');
    await expect(t(page, 'gm-status')).toContainText('Converged');
    await t(page, 'gm-preset-elongated').click();
    await t(page, 'gm-jump').click();
    await expect(t(page, 'gm-ll')).toHaveText('−284.09');
    expect(await attr(page, 'data-iter')).toBe('25');
    await t(page, 'gm-preset-stripes').click();
    await t(page, 'gm-jump').click();
    await expect(t(page, 'gm-ll')).toHaveText('−282.68');
    expect(await attr(page, 'data-iter')).toBe('11');
    for (let s = 1; s < 5; s++) await t(page, 'gm-new').click();
    await t(page, 'gm-jump').click();
    await expect(t(page, 'gm-ll')).toHaveText('−335.40');
    await expect(t(page, 'gm-status')).toContainText('Stopped at the limit of 300 iterations');
    for (let s = 5; s < 8; s++) await t(page, 'gm-new').click();
    await t(page, 'gm-jump').click();
    await expect(t(page, 'gm-ll')).toHaveText('−322.04');
    await t(page, 'gm-preset-round').click();
    await page.getByLabel('Number of components k').fill('5');
    await t(page, 'gm-jump').click();
    await expect(t(page, 'gm-ll')).toHaveText('−289.23');
  });

  test('P3.C2 widget: a collapsing component shows the warning', async ({ page }) => {
    await setup(page, 'elongated', 4, 5);
    await t(page, 'gm-jump').click();
    await expect(t(page, 'gm-collapse')).toBeVisible();
  });

  test('P3.C2 widget: keyboard, Lite Mode, and a phone-sized fit', async ({ page }) => {
    await widget(page);
    await t(page, 'gm-e').focus();
    await page.keyboard.press('Enter');
    await expect(t(page, 'gm-widget')).toHaveAttribute('data-phase', 'e');
    await page.keyboard.press('Tab');
    await expect(t(page, 'gm-m')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(t(page, 'gm-iter')).toHaveText('1');
    await expect(t(page, 'gm-play')).toBeVisible();
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
    await expect(t(page, 'gm-play')).toHaveCount(0);
    await expect(t(page, 'gm-lite-note')).toBeVisible();
    await t(page, 'gm-jump').click();
    await expect(t(page, 'gm-status')).toContainText('Converged');
    const over = await page.evaluate(() => {
      const w = document.querySelector('[data-testid="gm-widget"]') as HTMLElement;
      return w.scrollWidth - w.clientWidth;
    });
    expect(over).toBeLessThanOrEqual(0);
  });

  test('P3.C2 widget: Play runs the loop step by step', async ({ page }) => {
    await widget(page);
    await t(page, 'gm-play').click();
    await expect(t(page, 'gm-widget')).toHaveAttribute('data-playing', 'true');
    await expect.poll(async () => Number(await attr(page, 'data-iter')), { timeout: 8000 }).toBeGreaterThanOrEqual(2);
    await t(page, 'gm-play').click();
    await expect(t(page, 'gm-widget')).toHaveAttribute('data-playing', 'false');
  });
});

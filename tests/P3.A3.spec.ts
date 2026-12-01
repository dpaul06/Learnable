import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/ml/core-concepts/polynomial-regression-underfitting-and-overfitting/';
// Expected values computed with NumPy (np.vander on t = 2x − 1 and np.linalg.lstsq) from the widget's own data.
const EXPECTED = JSON.parse(readFileSync('tests/data/P3.A3-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="pf-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const SLIDER = (w: Locator) => w.getByRole('slider', { name: 'Polynomial degree' });

/** The widget's error format: 0 below 0.0005, three decimals below 10, one decimal below 1000, then m × 10^e. */
function fmtErr(v: number): string {
  if (v < 0.0005) return '0';
  if (v < 10) return v.toFixed(3);
  if (v < 1000) return v.toFixed(1);
  const e = Math.floor(Math.log10(v));
  const m = v / 10 ** e;
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  return `${m.toFixed(1)} × 10${String(e).split('').map((c) => sup[+c]).join('')}`;
}

async function setDegree(w: Locator, d: number) {
  await SLIDER(w).fill(String(d));
}

test('P3.A3: data points are the made-up sample, 10 training and 30 test points', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const train = JSON.parse((await w.getAttribute('data-train'))!);
  const test_ = JSON.parse((await w.getAttribute('data-test'))!);
  expect(train).toHaveLength(10);
  expect(test_).toHaveLength(30);
  const exp = EXPECTED['6'];
  train.forEach(([x, y]: number[], i: number) => {
    expect(x).toBeCloseTo(exp.train[i][0], 9);
    expect(y).toBeCloseTo(exp.train[i][1], 9);
  });
  test_.forEach(([x, y]: number[], i: number) => {
    expect(x).toBeCloseTo(exp.test[i][0], 9);
    expect(y).toBeCloseTo(exp.test[i][1], 9);
  });
  expect(errors).toEqual([]);
});

test('P3.A3: every degree 0 to 9 matches NumPy lstsq (10 points)', async ({ page }) => {
  const w = await open(page);
  await expect(SLIDER(w)).toHaveAttribute('max', '9');
  const exp = EXPECTED['6'].few;
  for (let d = 0; d <= 9; d++) {
    await setDegree(w, d);
    await expect(t(w, 'pf-params')).toHaveText(String(d + 1));
    await expect(t(w, 'pf-train')).toHaveText(fmtErr(exp[d][0]));
    await expect(t(w, 'pf-test')).toHaveText(fmtErr(exp[d][1]));
  }
  // The lesson text quotes these numbers.
  await expect(t(w, 'pf-best')).toHaveText('3');
  await setDegree(w, 9);
  await expect(t(w, 'pf-train')).toHaveText('0');
  await expect(t(w, 'pf-test')).toHaveText('7.132');
});

test('P3.A3: every degree 0 to 12 matches NumPy lstsq (40 points), and a new sample matches too', async ({ page }) => {
  const w = await open(page);
  await t(w, 'pf-many').click();
  await expect(SLIDER(w)).toHaveAttribute('max', '12');
  const exp = EXPECTED['6'].many;
  for (let d = 0; d <= 12; d++) {
    await setDegree(w, d);
    await expect(t(w, 'pf-train')).toHaveText(fmtErr(exp[d][0]));
    await expect(t(w, 'pf-test')).toHaveText(fmtErr(exp[d][1]));
  }
  await setDegree(w, 9);
  await expect(t(w, 'pf-train')).toHaveText('0.054');
  await expect(t(w, 'pf-test')).toHaveText('0.107');
  // New sample (seed 7): back to 10 points and compare again.
  await t(w, 'pf-few').click();
  await t(w, 'pf-new').click();
  const exp7 = EXPECTED['7'].few;
  for (const d of [0, 3, 9]) {
    await setDegree(w, d);
    await expect(t(w, 'pf-train')).toHaveText(fmtErr(exp7[d][0]));
    await expect(t(w, 'pf-test')).toHaveText(fmtErr(exp7[d][1]));
  }
});

test('P3.A3: the status names underfitting, the best degree and overfitting; text never shows NaN or Infinity', async ({ page }) => {
  const w = await open(page);
  await setDegree(w, 0);
  await expect(t(w, 'pf-status')).toContainText('Underfitting');
  await setDegree(w, 3);
  await expect(t(w, 'pf-status')).toContainText('Lowest test error');
  await setDegree(w, 9);
  await expect(t(w, 'pf-status')).toContainText('Overfitting');
  await expect(t(w, 'pf-status')).toContainText('passes through every training point');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity/);
});

test('P3.A3: the fitted curve is clipped to the plot and the chart says how far it reaches', async ({ page }) => {
  const w = await open(page);
  await setDegree(w, 9);
  await expect(t(w, 'pf-offchart')).toContainText('56');
  const bad = await w.evaluate((root) => {
    const svg = root.querySelector('svg[role="img"]') as SVGSVGElement;
    const clip = svg.querySelector('clipPath rect') as SVGRectElement;
    const top = +clip.getAttribute('y')!;
    const bottom = top + +clip.getAttribute('height')!;
    const out: string[] = [];
    root.querySelectorAll('polyline[data-testid="pf-curve"]').forEach((pl) => {
      (pl.getAttribute('points') ?? '').trim().split(/\s+/).forEach((p) => {
        const y = +p.split(',')[1];
        if (!(y >= top - 0.01 && y <= bottom + 0.01)) out.push(p);
      });
    });
    return out;
  });
  expect(bad).toEqual([]);
  // A calm degree draws one piece and no note.
  await setDegree(w, 3);
  await expect(t(w, 'pf-offchart')).toHaveCount(0);
  await expect(t(w, 'pf-curve')).toHaveCount(1);
});

test('P3.A3: more data calms degree 9; tapping the error chart and the keyboard both pick the degree', async ({ page }) => {
  const w = await open(page);
  await setDegree(w, 9);
  await t(w, 'pf-many').click();
  await expect(t(w, 'pf-test')).toHaveText('0.107');
  await expect(t(w, 'pf-status')).not.toContainText('Overfitting');
  await t(w, 'pf-few').click();
  const hit = w.locator('rect.hit');
  await hit.scrollIntoViewIfNeeded();
  await hit.click({ position: { x: 1, y: 20 } }); // left edge: degree 0
  await expect(t(w, 'pf-params')).toHaveText('1');
  await SLIDER(w).focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'pf-params')).toHaveText('2');
  await t(w, 'pf-true').uncheck();
  await expect(w.locator('polyline.truth')).toHaveCount(0);
});

test('P3.A3: one update takes well under 300 ms', async ({ page }) => {
  const w = await open(page);
  const ms = await page.evaluate(async () => {
    const s = document.querySelector('input[type="range"]') as HTMLInputElement;
    const set = (v: number) => {
      const proto = Object.getPrototypeOf(s);
      Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(s, String(v));
      s.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const t0 = performance.now();
    for (let d = 0; d <= 9; d++) { set(d); await new Promise((r) => requestAnimationFrame(() => r(null))); }
    return (performance.now() - t0) / 10;
  });
  expect(ms).toBeLessThan(300);
  await expect(w).toBeVisible();
});

test('P3.A3: a degree within sampling noise of the best is not called underfitting (40 points: best 5, degrees 3 and 4 are close)', async ({ page }) => {
  const w = await open(page);
  await t(w, 'pf-many').click();
  await expect(t(w, 'pf-best')).toHaveText('5');
  for (const d of [3, 4]) {
    await setDegree(w, d);
    await expect(t(w, 'pf-status')).toContainText('Close to the best degree (5)');
    await expect(t(w, 'pf-status')).not.toContainText('Underfitting');
  }
  await setDegree(w, 1);
  await expect(t(w, 'pf-status')).toContainText('Underfitting');
});

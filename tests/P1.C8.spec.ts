import { test, expect, type Page, type Locator } from '@playwright/test';
import { TFNS, coeffs, poly, zone, factorial } from '../src/widgets/calculus/taylorFns';
import { HMAPS, eig2, curvKind, curvAlong, model, numHess } from '../src/widgets/calculus/hessianFns';
import { numGrad } from '../src/widgets/calculus/gradientFns';

const URL = '/math/calculus/the-hessian-curvature-and-taylor-approximation/';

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

// ------------------------------------------------------------------ maths (no browser)
test('P1.C8 maths: Taylor coefficients, derivatives and radii', () => {
  const near = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol * (1 + Math.abs(b)));
  // every derivative of every function, at several centres, against a finite difference of the derivative below it
  for (const fn of TFNS) {
    for (const a of [fn.ar[0] * 0.3 + fn.ar[1] * 0.7, fn.a0, 0.4]) {
      if (a < fn.ar[0] || a > fn.ar[1]) continue;
      near(fn.deriv(a, 0), fn.f(a), 1e-12);
      const h = 1e-4;
      for (let k = 1; k <= 3; k++) {
        const fd = (fn.deriv(a + h, k - 1) - fn.deriv(a - h, k - 1)) / (2 * h);
        near(fn.deriv(a, k), fd, 2e-5 * Math.max(1, factorial(k)));
      }
    }
  }
  const exp = TFNS.find((f) => f.key === 'exp')!;
  const sig = TFNS.find((f) => f.key === 'sigmoid')!;
  const ln = TFNS.find((f) => f.key === 'ln')!;
  const geo = TFNS.find((f) => f.key === 'geo')!;
  const sin = TFNS.find((f) => f.key === 'sin')!;
  coeffs(exp, 0, 6).forEach((c, k) => near(c, 1 / factorial(k), 1e-12));
  const cs = coeffs(sig, 0, 5);
  [0.5, 0.25, 0, -1 / 48, 0, 1 / 480].forEach((v, k) => near(cs[k], v, 1e-10));
  [0, 1, 0, -1 / 6, 0, 1 / 120].forEach((v, k) => near(coeffs(sin, 0, 5)[k], v, 1e-10));
  // tiny rounding values are snapped to exactly 0 (sin at centre 0 and the sigmoid's even coefficients)
  expect(coeffs(sin, 0, 5)[2]).toBe(0);
  expect(coeffs(sin, 0, 5)[4]).toBe(0);
  expect(coeffs(sig, 0, 5)[2]).toBe(0);
  [0, 1, -1 / 2, 1 / 3].forEach((v, k) => near(coeffs(ln, 0, 3)[k], v, 1e-10));
  [1, 1, 1, 1].forEach((v, k) => near(coeffs(geo, 0, 3)[k], v, 1e-10));
  // numbers quoted in the lesson
  near(poly(coeffs(exp, 0, 4), 0, 0.5), 1.64844, 1e-5);
  near(Math.exp(1) - poly(coeffs(exp, 0, 3), 0, 1), 0.05161, 1e-3);
  near(poly(coeffs(sig, 0, 3), 0, 0.5), 0.6223958, 1e-6);
  near(poly(coeffs(ln, 0, 8), 0, 1.5), -0.9081, 1e-3);
  near(poly(coeffs(geo, 0, 8), 0, 1.5), 74.8867, 1e-4);
  // radii
  expect(ln.radius(0)).toBe(1);
  expect(ln.radius(1)).toBe(2);
  expect(geo.radius(0)).toBe(1);
  expect(geo.radius(-1)).toBe(2);
  near(sig.radius(0), Math.PI, 1e-12);
  expect(exp.radius(1)).toBe(Infinity);
  expect(zone(ln, 0, 0.5)).toBe('inside');
  expect(zone(ln, 0, 1.5)).toBe('outside');
  expect(zone(ln, 0, 1)).toBe('edge');
  expect(zone(ln, 0, 0)).toBe('centre');
  expect(zone(sig, 0, 4)).toBe('outside');
  expect(zone(sin, 0, 3)).toBe('unlimited');
  // the sigmoid coefficients really do shrink like pi^-k (radius pi): |c_k / c_(k+2)| -> pi^2
  const big = coeffs(sig, 0, 8);
  expect(Math.abs(big[5] / big[7])).toBeGreaterThan(8);
  expect(Math.abs(big[5] / big[7])).toBeLessThan(11);
});

test('P1.C8 maths: Hessians, eigenvalues, classification and the quadratic model', () => {
  for (const m of HMAPS) {
    for (const [x, y] of [[m.x0, m.y0], [m.xr[0] * 0.4 + m.xr[1] * 0.6, m.yr[0] * 0.3 + m.yr[1] * 0.7], [0.3, 0.55]]) {
      const g = m.grad(x, y), n = numGrad(m.f, x, y);
      expect(Math.abs(g[0] - n[0]), `${m.key} grad x`).toBeLessThan(1e-4 * (1 + Math.abs(g[0])));
      expect(Math.abs(g[1] - n[1]), `${m.key} grad y`).toBeLessThan(1e-4 * (1 + Math.abs(g[1])));
      const h = m.hess(x, y), nh = numHess(m.f, x, y, 2e-3);
      for (let i = 0; i < 3; i++) expect(Math.abs(h[i] - nh[i]), `${m.key} hess ${i} at ${x},${y}`).toBeLessThan(2e-3 * (1 + Math.abs(h[i])));
      // eigen-decomposition reproduces H, eigenvectors are perpendicular unit vectors
      const e = eig2(h[0], h[1], h[2]);
      const re = [0, 1, 2].map((i) => [e.l1 * e.v1[0] * e.v1[0] + e.l2 * e.v2[0] * e.v2[0], e.l1 * e.v1[0] * e.v1[1] + e.l2 * e.v2[0] * e.v2[1], e.l1 * e.v1[1] * e.v1[1] + e.l2 * e.v2[1] * e.v2[1]][i]);
      for (let i = 0; i < 3; i++) expect(Math.abs(re[i] - h[i])).toBeLessThan(1e-9 * (1 + Math.abs(h[i])));
      expect(Math.abs(e.v1[0] * e.v2[0] + e.v1[1] * e.v2[1])).toBeLessThan(1e-12);
      expect(e.l1).toBeGreaterThanOrEqual(e.l2);
      // curvature along any direction lies between the eigenvalues, and u'Hu is the second derivative of the slice
      for (const ang of [0, 0.7, 1.9, 2.8]) {
        const ux = Math.cos(ang), uy = Math.sin(ang);
        const c = curvAlong(h, ux, uy);
        expect(c).toBeLessThanOrEqual(e.l1 + 1e-9);
        expect(c).toBeGreaterThanOrEqual(e.l2 - 1e-9);
        const t = 1e-3;
        const slice = (s: number) => m.f(x + s * ux, y + s * uy);
        const d2 = (slice(t) - 2 * slice(0) + slice(-t)) / (t * t);
        expect(Math.abs(d2 - c), `${m.key} slice curvature`).toBeLessThan(3e-3 * (1 + Math.abs(c)));
      }
      // the quadratic model is exact for the quadratic presets
      if (m.quadratic) {
        const q = model(m, x, y);
        expect(Math.abs(q(x + 0.7, y - 0.4) - m.f(x + 0.7, y - 0.4))).toBeLessThan(1e-9 * (1 + Math.abs(m.f(x + 0.7, y - 0.4))));
      }
    }
    if (m.quadratic) { const a = m.hess(m.x0, m.y0), b = m.hess(m.xr[0], m.yr[1]); expect(a).toEqual(b); }
    if (m.flat) {
      const g = m.grad(m.flat[0], m.flat[1]);
      expect(Math.hypot(g[0], g[1]), `${m.key} flat spot`).toBeLessThan(1e-12);
    }
  }
  const loss = HMAPS.find((m) => m.key === 'loss')!;
  const H = loss.hess(1, 0);
  expect(H[0]).toBeCloseTo(28 / 3, 12);
  expect(H[1]).toBe(4);
  expect(H[2]).toBe(2);
  expect(curvAlong(H, 0.6, 0.8)).toBeCloseTo(8.48, 10);
  const e = eig2(...H);
  expect(e.l1).toBeCloseTo(11.0929402, 6);
  expect(e.l2).toBeCloseTo(0.2403931, 6);
  expect(2 / e.l1).toBeCloseTo(0.18029485, 6);
  expect(e.l1 / e.l2).toBeCloseTo(46.145, 3);
  // P1.C5's numbers: the curvature term is the error of the tangent plane
  const g = loss.grad(1, 0);
  expect(g).toEqual([-10, -4]);
  const step = (d: number[]) => 0.5 * (H[0] * d[0] * d[0] + 2 * H[1] * d[0] * d[1] + H[2] * d[1] * d[1]);
  expect(step([0.05, 0.02])).toBeCloseTo(0.016067, 5);
  expect(step([0.025, 0.01])).toBeCloseTo(0.004017, 5);
  expect(step([2, 0.8])).toBeCloseTo(25.7067, 4);
  // Newton's step from (1, 0) lands on (2.5, -1)
  const det = H[0] * H[2] - H[1] * H[1];
  const d = [-(H[2] * g[0] - H[1] * g[1]) / det, -(-H[1] * g[0] + H[0] * g[1]) / det];
  expect(d[0]).toBeCloseTo(1.5, 10);
  expect(d[1]).toBeCloseTo(-1, 10);
  // classification
  expect(curvKind(2, 2)).toBe('bowl');
  expect(curvKind(-2, -2)).toBe('hill');
  expect(curvKind(3, -1)).toBe('saddle');
  expect(curvKind(2, 0)).toBe('zero');
  expect(curvKind(0, -2)).toBe('zero');
  // x^4 + y^2 at the origin has a zero eigenvalue; the valley at its bottom has 51.61 and 0.39
  const q = HMAPS.find((m) => m.key === 'quartic')!;
  expect(curvKind(...(() => { const h = q.hess(0, 0); const e2 = eig2(...h); return [e2.l1, e2.l2] as [number, number]; })())).toBe('zero');
  const v = HMAPS.find((m) => m.key === 'valley')!;
  const ev = eig2(...v.hess(1, 1));
  expect(ev.l1).toBeCloseTo(51.6125, 3);
  expect(ev.l2).toBeCloseTo(0.3875, 3);
  expect(v.grad(0, 1)).toEqual([-2, 10]);
  expect(v.hess(0, 1)).toEqual([-18, -0, 10]);
});

// ------------------------------------------------------------------ the page
test('P1.C8 loads without errors, both widgets present, nothing wider than the screen', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await ready(page.locator('.tt-widget'));
  await ready(page.locator('.hm-widget'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  // open every Go-deeper box and every tab, then check again
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => ((d as HTMLDetailsElement).open = true)));
  for (const t of await page.getByRole('tab').all()) await t.click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------ Taylor widget
test('P1.C8 Taylor widget: numbers for e^x, adding and removing terms', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.tt-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  // defaults: e^x, centre 0, x = 1, degree 2
  await expect(t('tt-p')).toHaveText('2.5');
  await expect(t('tt-f')).toHaveText('2.71828');
  await expect(t('tt-err')).toHaveText('0.218');
  await expect(t('tt-coefs')).toHaveText('c₀ = 1,  c₁ = 1,  c₂ = 0.5');
  await expect(t('tt-status')).toContainText('no radius limit');
  await t('tt-more').click();
  await expect(t('tt-p')).toHaveText('2.66667');
  await expect(t('tt-err')).toHaveText('0.0516');
  await expect(t('tt-errprev')).toHaveText('0.218');
  await expect(t('tt-status')).toContainText('the new term helped');
  await expect(t('tt-formula')).toContainText('P₃(x) = 1 + 1·h + 0.5·h² + 0.1667·h³');
  // buttons stop at both ends
  for (let i = 0; i < 10; i++) if (await t('tt-more').isEnabled()) await t('tt-more').click();
  await expect(t('tt-more')).toBeDisabled();
  await expect(t('tt-formula')).toContainText('P₈(x)');
  for (let i = 0; i < 10; i++) if (await t('tt-less').isEnabled()) await t('tt-less').click();
  await expect(t('tt-less')).toBeDisabled();
  await expect(t('tt-p')).toHaveText('1');
  await expect(t('tt-status')).toContainText('Degree 0 is the constant');
  await expect(t('tt-errprev')).toHaveText('—');
});

test('P1.C8 Taylor widget: radius of convergence and status for each function', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.tt-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  const sliders = w.locator('input[type=range]'); // degree, centre, x
  const set = async (i: number, v: number) => { await sliders.nth(i).fill(String(v)); };

  // ln(1+x), centre 0: inside at 0.5, outside at 1.5, on the edge at 1
  await t('tt-ln').click();
  await expect(t('tt-radius')).toHaveText('1');
  await set(2, 0.5);
  await expect(t('tt-status')).toContainText('inside the radius of convergence R = 1');
  await set(2, 1.5);
  await expect(t('tt-status')).toContainText('outside the radius of convergence R = 1');
  await expect(t('tt-status')).toHaveClass(/bad/);
  await set(0, 8);
  await expect(t('tt-p')).toHaveText('−0.908078');
  await expect(t('tt-f')).toHaveText('0.916291');
  await set(2, 1);
  await expect(t('tt-status')).toContainText('exactly R = 1');
  // a new centre moves the radius
  await set(1, 1);
  await expect(t('tt-radius')).toHaveText('2');
  await set(2, 2.5);
  await expect(t('tt-status')).toContainText('inside the radius of convergence R = 2');
  // x at the centre
  await set(1, 1);
  await set(2, 1);
  await expect(t('tt-status')).toContainText('x is the centre');
  await expect(t('tt-err')).toHaveText('0');

  // 1/(1-x): undefined at x = 1, edge at x = -1
  await t('tt-geo').click();
  await set(2, 1);
  await expect(t('tt-undefined')).toBeVisible();
  await expect(t('tt-status')).toContainText('not defined');
  await set(2, -1);
  await expect(t('tt-status')).toContainText('exactly R = 1');
  await set(2, 0.5);
  await set(0, 8);
  await expect(t('tt-p')).toHaveText('1.99609');
  await set(2, 1.5);
  await expect(t('tt-f')).toHaveText('−2');
  await expect(t('tt-status')).toHaveClass(/bad/);

  // sigmoid: radius pi at centre 0
  await t('tt-sigmoid').click();
  await expect(t('tt-radius')).toHaveText('3.142');
  await set(2, 2);
  await expect(t('tt-status')).toContainText('inside the radius of convergence R = 3.14');
  await set(2, 4);
  await expect(t('tt-status')).toContainText('outside the radius of convergence R = 3.14');

  // sin x: the degree-2 coefficient is 0
  await t('tt-sin').click();
  await set(0, 2);
  await expect(t('tt-status')).toContainText('coefficient is 0');
  await set(0, 3);
  await expect(t('tt-status')).not.toContainText('coefficient is 0');
  await expect(t('tt-status')).toContainText('no radius limit');
});

test('P1.C8 Taylor widget: no NaN or broken text for any function, degree, centre and x', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.tt-widget');
  await ready(w);
  const sliders = w.locator('input[type=range]');
  for (const fn of TFNS) {
    await w.getByTestId(`tt-${fn.key}`).click();
    for (const a of [fn.ar[0], fn.a0, fn.ar[1]]) {
      await sliders.nth(1).fill(String(a));
      for (const x of [fn.xs[0], fn.x0, fn.xs[1], 1]) {
        await sliders.nth(2).fill(String(Math.min(fn.xs[1], Math.max(fn.xs[0], x))));
        for (const n of [0, 1, 4, 8]) {
          await sliders.nth(0).fill(String(n));
          const text = (await w.innerText());
          expect(text, `${fn.key} a=${a} x=${x} n=${n}`).not.toMatch(/NaN|undefined|Infinity|\[object/);
          expect((await w.getByTestId('tt-status').innerText()).length).toBeGreaterThan(20);
        }
      }
    }
    // the curve and the polynomial are drawn
    expect((await w.getByTestId('tt-curve').getAttribute('d'))!.length).toBeGreaterThan(20);
    expect((await w.getByTestId('tt-poly').getAttribute('d'))!.length).toBeGreaterThan(20);
  }
});

test('P1.C8 Taylor widget: tapping the plot moves x; fits a 360 px screen', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.tt-widget');
  await ready(w);
  const tap = w.getByTestId('tt-tap');
  await tap.scrollIntoViewIfNeeded();
  const box = (await tap.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height * 0.5);
  const x = num(await w.locator('input[type=range]').nth(2).inputValue());
  expect(x).toBeGreaterThan(1.5);
  const wb = (await w.boundingBox())!;
  expect(wb.x + wb.width).toBeLessThanOrEqual((page.viewportSize()!.width) + 0.5);
});

// ------------------------------------------------------------------ Hessian widget
test('P1.C8 Hessian map: default numbers on the P0.2 loss', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.hm-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  await expect(t('hm-point')).toHaveText('(1, 0)');
  await expect(t('hm-f')).toHaveText('6');
  await expect(t('hm-grad')).toHaveText('(−10, −4)');
  await expect(t('hm-h00')).toHaveText('9.333');
  await expect(t('hm-h01')).toHaveText('4');
  await expect(t('hm-h10')).toHaveText('4');
  await expect(t('hm-h11')).toHaveText('2');
  await expect(t('hm-l1')).toHaveText('11.093');
  await expect(t('hm-l2')).toHaveText('0.24');
  await expect(t('hm-type')).toHaveText('bowl');
  await expect(t('hm-cond')).toHaveText('46.14');
  await expect(t('hm-curv')).toHaveText('8.48');
  await expect(t('hm-status')).toContainText('not zero');
  // the Hessian is the same everywhere on this map
  await t('hm-handle').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowUp');
  await expect(t('hm-point')).toHaveText('(1.5, 0.5)');
  await expect(t('hm-h00')).toHaveText('9.333');
  await expect(t('hm-curv')).toHaveText('8.48');
  // direction buttons
  await t('hm-u-v1').click();
  await expect(t('hm-curv')).toHaveText('11.093');
  await t('hm-u-v2').click();
  await expect(t('hm-curv')).toHaveText('0.24');
  await w.locator('input[type=range]').fill('0');
  await expect(t('hm-curv')).toHaveText('9.333');
  await w.locator('input[type=range]').fill('90');
  await expect(t('hm-curv')).toHaveText('2');
  await t('hm-u-06').click();
  await expect(t('hm-curv')).toHaveText('8.48');
});

test('P1.C8 Hessian map: classification at the flat point of every preset', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.hm-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  const expected: Record<string, { l: [string, string]; type: string; status: RegExp }> = {
    bowl: { l: ['2', '2'], type: 'bowl', status: /bowl, a local minimum/ },
    hill: { l: ['−2', '−2'], type: 'hill', status: /hill, a local maximum/ },
    saddle: { l: ['2', '−2'], type: 'saddle', status: /this flat point is a saddle/ },
    stretched: { l: ['20', '2'], type: 'bowl', status: /bowl, a local minimum/ },
    loss: { l: ['11.093', '0.24'], type: 'bowl', status: /bowl, a local minimum/ },
    quartic: { l: ['2', '0'], type: 'an eigenvalue is 0', status: /cannot decide here/ },
    valley: { l: ['51.612', '0.388'], type: 'bowl', status: /bowl, a local minimum/ },
  };
  for (const m of HMAPS) {
    await t(`hm-${m.key}`).click();
    await expect(t('hm-label')).toContainText(m.label);
    await t('hm-flat').click();
    const e = expected[m.key];
    await expect(t('hm-l1'), m.key).toHaveText(e.l[0]);
    await expect(t('hm-l2'), m.key).toHaveText(e.l[1]);
    await expect(t('hm-type'), m.key).toHaveText(e.type);
    await expect(t('hm-status'), m.key).toContainText(e.status);
    await expect(t('hm-gnorm'), m.key).toHaveText('0');
    // away from the flat spot the status does not name a minimum, maximum or saddle
    await t('hm-reset').click();
    await expect(t('hm-status'), m.key).toContainText('not a flat point');
  }
});

test('P1.C8 Hessian map: the curved valley is saddle-shaped at (0, 1), which is not a flat point', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.hm-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  await t('hm-valley').click();
  await expect(t('hm-point')).toHaveText('(−1, 1)');
  await expect(t('hm-h00')).toHaveText('42');
  await expect(t('hm-h01')).toHaveText('20');
  await t('hm-handle').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(t('hm-point')).toHaveText('(0, 1)');
  await expect(t('hm-h00')).toHaveText('−18');
  await expect(t('hm-l1')).toHaveText('10');
  await expect(t('hm-l2')).toHaveText('−18');
  await expect(t('hm-type')).toHaveText('saddle');
  await expect(t('hm-grad')).toHaveText('(−2, 10)');
  await expect(t('hm-status')).toContainText('not a flat point');
  await expect(t('hm-status')).toContainText('saddle-shaped');
  await expect(t('hm-cond')).toHaveCount(0);
});

test('P1.C8 Hessian map: round bowl draws no axes; the model overlay and its status', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.hm-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  await t('hm-bowl').click();
  await expect(t('hm-ax1')).toHaveCount(0);
  await expect(t('hm-status')).toContainText('no special axes are drawn');
  await t('hm-stretched').click();
  await expect(t('hm-ax1')).toHaveCount(1);
  await expect(t('hm-ax2')).toHaveCount(1);
  await expect(t('hm-cond')).toHaveText('10');
  await t('hm-showaxes').uncheck();
  await expect(t('hm-ax1')).toHaveCount(0);
  await t('hm-showaxes').check();
  // the quadratic model is exact for a quadratic and only local for the valley
  await expect(t('hm-model')).toHaveCount(0);
  await t('hm-showmodel').check();
  expect((await t('hm-model').getAttribute('d'))!.length).toBeGreaterThan(50);
  await expect(t('hm-status')).toContainText('exactly on the true contour lines');
  await t('hm-valley').click();
  await expect(t('hm-status')).toContainText('drift away');
  await t('hm-quartic').click();
  await t('hm-flat').click();
  await expect(t('hm-status')).toContainText('model is flat along the axis of the zero eigenvalue');
});

test('P1.C8 Hessian map: labels stay inside the map and never overlap, at every preset and several points', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.hm-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  const check = async (where: string) => {
    const frame = (await t('hm-frame').boundingBox())!;
    const boxes: { id: string; x: number; y: number; w: number; h: number }[] = [];
    for (const l of await w.locator('text.lbl').all()) {
      const b = (await l.boundingBox())!;
      const id = (await l.getAttribute('class')) ?? '';
      boxes.push({ id, ...b });
      expect(b.x, `${where} ${id} left`).toBeGreaterThanOrEqual(frame.x - 0.5);
      expect(b.y, `${where} ${id} top`).toBeGreaterThanOrEqual(frame.y - 0.5);
      expect(b.x + b.width, `${where} ${id} right`).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
      expect(b.y + b.height, `${where} ${id} bottom`).toBeLessThanOrEqual(frame.y + frame.height + 0.5);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      expect(overlap, `${where}: ${a.id} overlaps ${b.id}`).toBe(false);
    }
  };
  await t('hm-handle').focus();
  for (const m of HMAPS) {
    await t(`hm-${m.key}`).click();
    await check(`${m.key} default`);
    for (const ang of [0, 45, 90, 135, 180]) { await w.locator('input[type=range]').fill(String(ang)); await check(`${m.key} angle ${ang}`); }
    await t('hm-flat').click();
    await check(`${m.key} flat`);
    // corners of the map
    await t('hm-handle').focus();
    for (const key of ['Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowRight']) await page.keyboard.press(key);
    await check(`${m.key} right edge`);
    for (const key of ['Shift+ArrowUp', 'Shift+ArrowUp', 'Shift+ArrowUp', 'Shift+ArrowUp', 'Shift+ArrowUp', 'Shift+ArrowUp', 'Shift+ArrowUp', 'Shift+ArrowUp']) await page.keyboard.press(key);
    await check(`${m.key} top right corner`);
  }
});

test('P1.C8 Hessian map: dragging and tapping move the point; the map fits the screen', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.hm-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  await t('hm-handle').scrollIntoViewIfNeeded();
  const handle = (await t('hm-handle').boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 40, handle.y + handle.height / 2 - 30, { steps: 5 });
  await page.mouse.up();
  const p1 = await t('hm-point').innerText();
  expect(p1).not.toBe('(1, 0)');
  await t('hm-frame').scrollIntoViewIfNeeded();
  const frame = (await t('hm-frame').boundingBox())!;
  await page.mouse.click(frame.x + frame.width * 0.5, frame.y + frame.height * 0.5);
  await expect(t('hm-point')).not.toHaveText(p1);
  const wb = (await w.boundingBox())!;
  expect(wb.x + wb.width).toBeLessThanOrEqual(page.viewportSize()!.width + 0.5);
});

test('P1.C8 widgets work with Lite Mode on and in dark mode', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  await page.emulateMedia({ colorScheme: 'dark' });
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const tt = page.locator('.tt-widget');
  const hm = page.locator('.hm-widget');
  await ready(tt);
  await ready(hm);
  await tt.getByTestId('tt-more').click();
  await expect(tt.getByTestId('tt-formula')).toContainText('P₃');
  await hm.getByTestId('hm-saddle').click();
  await expect(hm.getByTestId('hm-type')).toHaveText('saddle');
  expect(errors).toEqual([]);
});

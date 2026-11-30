import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/probability/covariance-and-the-multivariate-gaussian/';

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

const num = async (l: Locator) => Number((await l.textContent())!.replace('−', '-'));
const preset = (w: Locator, name: string) => w.getByRole('button', { name, exact: true }).click();

async function open(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.ce-widget');
  await ready(w);
  return { w, errors };
}

/** The exact covariance matrix the widget holds (full precision, from data attributes). */
async function sigma(w: Locator) {
  const m = w.getByTestId('ce-matrix');
  return { a: Number(await m.getAttribute('data-sxx')), b: Number(await m.getAttribute('data-sxy')), d: Number(await m.getAttribute('data-syy')) };
}
async function ellipsePts(w: Locator, id: 'ce-e1' | 'ce-e2'): Promise<[number, number][]> {
  return JSON.parse((await w.getByTestId(id).getAttribute('data-pts'))!);
}
const eig = (S: { a: number; b: number; d: number }) => {
  const disc = Math.hypot((S.a - S.d) / 2, S.b);
  return { l1: (S.a + S.d) / 2 + disc, l2: Math.max(0, (S.a + S.d) / 2 - disc) };
};

/** The ellipse on screen must be exactly the level set of the Mahalanobis distance, with axes along the eigenvectors. */
async function checkGeometry(w: Locator) {
  const S = await sigma(w);
  const det = S.a * S.d - S.b * S.b;
  const { l1, l2 } = eig(S);
  for (const [id, k] of [['ce-e1', 1], ['ce-e2', 2]] as const) {
    const pts = await ellipsePts(w, id);
    expect(pts.length).toBeGreaterThan(50);
    if (det > 1e-9) {
      for (const [x, y] of pts) {
        // d^2 = [x y] Sigma^-1 [x y]^T with Sigma^-1 = [[d, -b], [-b, a]] / det
        const d2 = (S.d * x * x - 2 * S.b * x * y + S.a * y * y) / det;
        expect(d2).toBeCloseTo(k * k, 4);
      }
    }
    const r = pts.map(([x, y]) => Math.hypot(x, y));
    expect(Math.max(...r)).toBeCloseTo(k * Math.sqrt(l1), 3);
    expect(Math.min(...r)).toBeCloseTo(k * Math.sqrt(l2), 3);
  }
  // the drawn axis is an eigenvector: Sigma u = lambda u, and its length is 2 sqrt(lambda)
  const ax = w.getByTestId('ce-axis1');
  const ux = Number(await ax.getAttribute('data-ux')), uy = Number(await ax.getAttribute('data-uy'));
  expect(Math.hypot(ux, uy)).toBeCloseTo(1, 6);
  expect(S.a * ux + S.b * uy).toBeCloseTo(l1 * ux, 6);
  expect(S.b * ux + S.d * uy).toBeCloseTo(l1 * uy, 6);
  expect(Number(await ax.getAttribute('data-half'))).toBeCloseTo(2 * Math.sqrt(l1), 6);
  return { S, l1, l2 };
}

/** No label leaves the plot, no two labels overlap, and no label covers a handle. */
async function checkLabels(w: Locator) {
  const bad = await w.evaluate((root) => {
    const svg = root.querySelector('svg[role="img"]')!.getBoundingClientRect();
    const labels = [...root.querySelectorAll('text.lbl')].map((t) => ({ t: t.textContent ?? '', r: t.getBoundingClientRect() }));
    const rings = [...root.querySelectorAll('.ring')].map((t) => t.getBoundingClientRect());
    const out: string[] = [];
    for (const l of labels) if (l.r.left < svg.left - 1 || l.r.right > svg.right + 1 || l.r.top < svg.top - 1 || l.r.bottom > svg.bottom + 1) out.push(`outside: ${l.t}`);
    for (let i = 0; i < labels.length; i++) {
      for (let j = i + 1; j < labels.length; j++) {
        const a = labels[i].r, b = labels[j].r;
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`overlap: ${labels[i].t} / ${labels[j].t}`);
      }
      for (const g of rings) {
        const a = labels[i].r;
        if (a.left < g.right - 2 && g.left < a.right - 2 && a.top < g.bottom - 2 && g.top < a.bottom - 2) out.push(`on handle: ${labels[i].t}`);
      }
    }
    return out;
  });
  expect(bad).toEqual([]);
}

async function checkFits(w: Locator) {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), 'widget wider than its box').toBeLessThanOrEqual(0);
}

/** Pixel position of a data point in the plot (the plot shows -6..6 with 10 px padding on every side). */
async function toPixel(w: Locator, x: number, y: number) {
  const r = (await w.locator('svg[role="img"]').boundingBox())!;
  const pad = 10;
  const sx = (r.width - 2 * pad) / 12, sy = (r.height - 2 * pad) / 12;
  return { x: r.x + pad + (x + 6) * sx, y: r.y + pad + (6 - y) * sy };
}

test('P1.D7 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Covariance and the multivariate Gaussian');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.ce-widget'));
  expect(errors).toEqual([]);
});

test('P1.D7 widget: the example matrix has the verified numbers and the ellipse matches Sigma exactly', async ({ page }) => {
  const { w, errors } = await open(page);
  expect(await num(w.getByTestId('ce-sxx'))).toBeCloseTo(2, 6);
  expect(await num(w.getByTestId('ce-sxy'))).toBeCloseTo(1, 6);
  expect(await num(w.getByTestId('ce-syy'))).toBeCloseTo(2, 6);
  await expect(w.getByTestId('ce-rho')).toContainText('ρ = 0.5');
  await expect(w.getByTestId('ce-eig')).toHaveText('λ₁ = 3, λ₂ = 1');
  await expect(w.getByTestId('ce-det')).toContainText('det Σ = 3');
  await expect(w.getByTestId('ce-u1')).toContainText('u₁ = (0.707, 0.707)');
  await expect(w.getByTestId('ce-u1')).toContainText('√λ₁ = 1.732');
  await expect(w.getByTestId('ce-u2')).toContainText('(−0.707, 0.707)');
  await expect(w.getByTestId('ce-u2')).toContainText('√λ₂ = 1');
  await expect(w.getByTestId('ce-status')).toHaveAttribute('data-state', 'pos');
  const { l1, l2 } = await checkGeometry(w);
  expect(l1).toBeCloseTo(3, 9);
  expect(l2).toBeCloseTo(1, 9);
  // the sample matrix of the drawn points is close to Sigma (400 points) but is a separate number
  expect(Math.abs((await num(w.getByTestId('ce-hxx'))) - 2)).toBeLessThan(0.5);
  expect(Math.abs((await num(w.getByTestId('ce-hxy'))) - 1)).toBeLessThan(0.5);
  expect(Math.abs((await num(w.getByTestId('ce-hyy'))) - 2)).toBeLessThan(0.5);
  await checkLabels(w);
  await checkFits(w);
  expect(await w.getByTestId('ce-cloud').locator('circle').count()).toBe(400);
  expect(errors).toEqual([]);
});

test('P1.D7 widget: every preset gives the right matrix, ellipse, labels and status', async ({ page }) => {
  const { w, errors } = await open(page);
  const cases: [string, string, number][] = [
    ['ρ = 0.9', 'pos', 0.9],
    ['ρ = 0', 'aligned', 0],
    ['ρ = −0.7', 'neg', -0.7],
    ['Circle', 'round', 0],
    ['ρ = 1', 'singular', 1],
    ['Example (ρ = 0.5)', 'pos', 0.5],
  ];
  for (const [name, state, rho] of cases) {
    await preset(w, name);
    await expect(w.getByTestId('ce-status')).toHaveAttribute('data-state', state);
    await checkGeometry(w);
    await checkLabels(w);
    await checkFits(w);
    const S = await sigma(w);
    expect(S.b / Math.sqrt(S.a * S.d)).toBeCloseTo(rho, 6);
  }
  expect(errors).toEqual([]);
});

test('P1.D7 widget: rho = 1 is singular, the ellipse collapses to a segment and the density is undefined', async ({ page }) => {
  const { w, errors } = await open(page);
  await preset(w, 'ρ = 1');
  await expect(w.getByTestId('ce-status')).toContainText('singular');
  await expect(w.getByTestId('ce-status')).toContainText('undefined');
  await expect(w.getByTestId('ce-det')).toContainText('det Σ = 0');
  await expect(w.getByTestId('ce-eig')).toContainText('λ₂ = 0');
  await expect(w.getByTestId('ce-axis2')).toHaveCount(0);
  const pts = await ellipsePts(w, 'ce-e1');
  const [ux, uy] = [pts[0][0], pts[0][1]];
  // every point lies on one line through the origin
  for (const [x, y] of pts) expect(Math.abs(x * uy - y * ux)).toBeLessThan(1e-4);
  // moving rho back makes it an ordinary ellipse; the slider reaches exactly -1
  await w.getByRole('slider', { name: /ρ/ }).fill('0.99');
  await expect(w.getByTestId('ce-status')).toHaveAttribute('data-state', 'near');
  await checkGeometry(w);
  await w.getByRole('slider', { name: /ρ/ }).fill('-1');
  await expect(w.getByTestId('ce-status')).toHaveAttribute('data-state', 'singular');
  await expect(w.getByTestId('ce-status')).toContainText('ρ = −1');
  // the cloud has sample correlation -1 (all points on a line)
  await expect(w.getByTestId('ce-hrho')).toContainText('sample ρ = −1');
  await checkLabels(w);
  expect(errors).toEqual([]);
});

test('P1.D7 widget: sliders edit the matrix and keep the other numbers fixed', async ({ page }) => {
  const { w, errors } = await open(page);
  await w.getByRole('slider', { name: /σx/ }).fill('2');
  let S = await sigma(w);
  expect(S.a).toBeCloseTo(4, 6);
  expect(S.d).toBeCloseTo(2, 6); // σy unchanged
  expect(S.b / Math.sqrt(S.a * S.d)).toBeCloseTo(0.5, 6); // ρ unchanged
  await w.getByRole('slider', { name: /σy/ }).fill('1');
  S = await sigma(w);
  expect(S.d).toBeCloseTo(1, 6);
  expect(S.b / Math.sqrt(S.a * S.d)).toBeCloseTo(0.5, 6);
  await w.getByRole('slider', { name: /ρ/ }).fill('0');
  S = await sigma(w);
  expect(S.b).toBeCloseTo(0, 9);
  await expect(w.getByTestId('ce-eig')).toHaveText('λ₁ = 4, λ₂ = 1');
  await expect(w.getByTestId('ce-status')).toHaveAttribute('data-state', 'aligned');
  await checkGeometry(w);
  expect(errors).toEqual([]);
});

test('P1.D7 widget: dragging the long-axis handle rotates and stretches the ellipse', async ({ page }) => {
  const { w, errors } = await open(page);
  await w.getByTestId('ce-handle-major').scrollIntoViewIfNeeded();
  const from = await toPixel(w, Math.sqrt(1.5), Math.sqrt(1.5));
  const to = await toPixel(w, 2, 0);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  // the long axis is now horizontal with half-length 2, the short axis keeps half-length 1: Sigma = diag(4, 1)
  const S = await sigma(w);
  expect(S.a).toBeCloseTo(4, 1);
  expect(Math.abs(S.b)).toBeLessThan(0.1);
  expect(S.d).toBeCloseTo(1, 1);
  await checkGeometry(w);
  await checkLabels(w);
  // drag the short-axis handle to make the ellipse thinner: its tip is at (0, 1) now
  const m0 = await toPixel(w, 0, 1);
  const m1 = await toPixel(w, 0, 0.5);
  await page.mouse.move(m0.x, m0.y);
  await page.mouse.down();
  await page.mouse.move(m1.x, m1.y, { steps: 5 });
  await page.mouse.up();
  const T = await sigma(w);
  expect(eig(T).l2).toBeCloseTo(0.25, 1);
  await checkGeometry(w);
  expect(errors).toEqual([]);
});

test('P1.D7 widget: both handles work from the keyboard', async ({ page }) => {
  const { w, errors } = await open(page);
  const major = w.getByTestId('ce-handle-major');
  await major.focus();
  const before = await sigma(w);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const after = await sigma(w);
  expect(after.b).not.toBeCloseTo(before.b, 3);
  // the tip moved down by 0.2, so the long axis turned toward the x axis: the correlation fell
  expect(after.b / Math.sqrt(after.a * after.d)).toBeLessThan(0.5);
  await checkGeometry(w);
  const minor = w.getByTestId('ce-handle-minor');
  await minor.focus();
  const l2a = eig(await sigma(w)).l2;
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  const l2b = eig(await sigma(w)).l2;
  expect(l2b).not.toBeCloseTo(l2a, 3);
  await checkGeometry(w);
  await expect(major).toHaveAttribute('aria-label', /Drag it, or use the arrow keys/);
  expect(errors).toEqual([]);
});

test('P1.D7 widget: the ring and uniform square clouds keep the covariance, and New sample changes only the sample', async ({ page }) => {
  const { w, errors } = await open(page);
  const h0 = await num(w.getByTestId('ce-hxy'));
  await w.getByTestId('ce-new').click();
  const h1 = await num(w.getByTestId('ce-hxy'));
  expect(h1).not.toBeCloseTo(h0, 4);
  expect((await sigma(w)).b).toBeCloseTo(1, 9);
  for (const shape of ['ring', 'square', 'gauss']) {
    await w.getByTestId(`ce-shape-${shape}`).check();
    expect(Math.abs((await num(w.getByTestId('ce-hxx'))) - 2)).toBeLessThan(0.5);
    expect(Math.abs((await num(w.getByTestId('ce-hxy'))) - 1)).toBeLessThan(0.5);
    expect(Math.abs((await num(w.getByTestId('ce-hyy'))) - 2)).toBeLessThan(0.5);
    await checkGeometry(w);
    if (shape === 'gauss') await expect(w.getByTestId('ce-status')).not.toContainText('not Gaussian');
    else await expect(w.getByTestId('ce-status')).toContainText('not Gaussian');
  }
  expect(errors).toEqual([]);
});

test('P1.D7 widget: conditioning on x shows the regression line, the conditional mean and the spread', async ({ page }) => {
  const { w, errors } = await open(page);
  await w.getByTestId('ce-slice').check();
  await expect(w.getByTestId('ce-cond')).toContainText('At x = 2');
  await expect(w.getByTestId('ce-cond')).toContainText('= 1 and sd(y | x)');
  await expect(w.getByTestId('ce-cond')).toContainText('= 1.22.');
  await expect(w.getByTestId('ce-condpt')).toHaveCount(1);
  const bs = (await w.getByTestId('ce-bandstat').textContent())!;
  const n = Number(/of 2: (\d+)/.exec(bs)![1]);
  expect(n).toBeGreaterThan(10);
  await w.getByRole('slider', { name: /Slice at x/ }).fill('-3');
  await expect(w.getByTestId('ce-cond')).toContainText('At x = −3');
  await expect(w.getByTestId('ce-cond')).toContainText('= −1.5');
  await preset(w, 'ρ = 1');
  await expect(w.getByTestId('ce-cond')).toContainText('sd(y | x) = σy√(1 − ρ²) = 0.');
  await w.getByTestId('ce-showreg').uncheck();
  await expect(w.getByTestId('ce-regline')).toHaveCount(0);
  await checkFits(w);
  expect(errors).toEqual([]);
});

test('P1.D7 widget: dark mode keeps everything inside the box', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const { w, errors } = await open(page);
  await w.getByTestId('ce-slice').check();
  await checkFits(w);
  await checkLabels(w);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.D7 Go-deeper boxes and tabs fit the screen when opened', async ({ page }) => {
  await page.goto(URL);
  for (const d of await page.locator('details').all()) await d.evaluate((el) => ((el as HTMLDetailsElement).open = true));
  for (const t of await page.locator('[role="tab"]').all()) { await t.scrollIntoViewIfNeeded(); await t.click(); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('P1.D7 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const o0 = runners.nth(0).locator('.runner-out');
  await expect(o0).toContainText('sum of products : 8.0', { timeout: 90_000 });
  await expect(o0).toContainText('cov, divide by n-1: 2.0');
  await expect(o0).toContainText('correlation rho  : 0.8');
  await expect(o0).toContainText('with the point (20, 0): -0.5207');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const o1 = runners.nth(1).locator('.runner-out');
  await expect(o1).toContainText('Sigma = [[2.0, 1.0], [1.0, 2.0]]', { timeout: 90_000 });
  await expect(o1).toContainText('w^T Sigma w = 6.0');
  await expect(o1).toContainText('Mahalanobis 0.816');
  await expect(o1).toContainText('Mahalanobis 1.414');
  await expect(o1).toContainText('E[y | x=2] = 1.0  Var(y | x) = 1.5');
});

test('P1.D7 widget: the short-axis handle can leave rho = 1 from the keyboard', async ({ page }) => {
  const { w, errors } = await open(page);
  await preset(w, 'ρ = 1');
  await expect(w.getByTestId('ce-status')).toHaveAttribute('data-state', 'singular');
  await w.getByTestId('ce-handle-minor').focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(w.getByTestId('ce-status')).not.toHaveAttribute('data-state', 'singular');
  expect(eig(await sigma(w)).l2).toBeGreaterThan(0); // (the geometry check is skipped: 6-decimal ellipse points are too coarse this close to singular)
  expect(errors).toEqual([]);
});
